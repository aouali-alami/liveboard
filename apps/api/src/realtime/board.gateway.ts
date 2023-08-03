import {
  ClientEvent,
  ServerEvent,
  type Ack,
  type CardDeletion,
  type CardMutation,
  type UserSummary,
} from '@liveboard/shared';
import { ForbiddenException, Logger, UseFilters, UsePipes, ValidationPipe } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { AuthService } from '../auth/auth.service';
import { BoardsService } from '../boards/boards.service';
import { CardsService } from '../cards/cards.service';
import {
  BoardJoinDto,
  CardCreateDto,
  CardDeleteDto,
  CardMoveDto,
  CardTypingDto,
  CardUpdateDto,
  CursorMoveDto,
} from './dto/board-events.dto';
import { boardRoom, type BoardServer, type BoardSocket } from './socket.types';
import { WsExceptionFilter } from './ws-exception.filter';

/**
 * The real-time protocol. The sender of a change gets its outcome in the
 * acknowledgement; everyone else in the board's room gets the broadcast.
 * Failures are shaped by `WsExceptionFilter`.
 */
@WebSocketGateway()
@UseFilters(WsExceptionFilter)
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class BoardGateway implements OnGatewayInit, OnGatewayDisconnect {
  private readonly logger = new Logger(BoardGateway.name);

  @WebSocketServer()
  private readonly server!: BoardServer;

  constructor(
    private readonly auth: AuthService,
    private readonly boards: BoardsService,
    private readonly cards: CardsService,
  ) {}

  /** Connections are authenticated once, during the handshake, before any event is accepted. */
  afterInit(server: BoardServer): void {
    server.use(async (socket, next) => {
      try {
        const token: unknown = socket.handshake.auth.token;
        if (typeof token !== 'string') throw new Error('Missing token');
        socket.data.user = await this.auth.verifyToken(token);
        next();
      } catch {
        next(new Error('unauthorized'));
      }
    });
  }

  async handleDisconnect(socket: BoardSocket): Promise<void> {
    const { boardId, typingCardId, user } = socket.data;
    if (!boardId) return;

    try {
      if (typingCardId) {
        this.server
          .to(boardRoom(boardId))
          .emit(ServerEvent.CardTyping, { cardId: typingCardId, userId: user.id, typing: false });
      }
      await this.broadcastPresence(boardId);
    } catch (error) {
      this.logger.warn(`Could not publish presence after a disconnect: ${String(error)}`);
    }
  }

  @SubscribeMessage(ClientEvent.BoardJoin)
  async join(
    @ConnectedSocket() socket: BoardSocket,
    @MessageBody() dto: BoardJoinDto,
  ): Promise<Ack> {
    await this.boards.assertMember(dto.boardId, socket.data.user.id);

    const previous = socket.data.boardId;
    if (previous && previous !== dto.boardId) {
      await socket.leave(boardRoom(previous));
      await this.broadcastPresence(previous);
    }

    // Join before reading the snapshot, so no change can fall between the two.
    // The client buffers broadcasts until the snapshot arrives.
    await socket.join(boardRoom(dto.boardId));
    socket.data.boardId = dto.boardId;
    socket.emit(ServerEvent.BoardState, await this.boards.getSnapshot(dto.boardId));
    await this.broadcastPresence(dto.boardId);

    return { ok: true };
  }

  @SubscribeMessage(ClientEvent.CardCreate)
  async createCard(
    @ConnectedSocket() socket: BoardSocket,
    @MessageBody() dto: CardCreateDto,
  ): Promise<Ack<CardMutation>> {
    const boardId = this.joinedBoard(socket);
    const mutation = await this.cards.create(socket.data.user, boardId, dto);

    socket.to(boardRoom(boardId)).emit(ServerEvent.CardCreated, mutation);
    return { ok: true, ...mutation };
  }

  @SubscribeMessage(ClientEvent.CardUpdate)
  async updateCard(
    @ConnectedSocket() socket: BoardSocket,
    @MessageBody() dto: CardUpdateDto,
  ): Promise<Ack<CardMutation>> {
    const boardId = this.joinedBoard(socket);
    const mutation = await this.cards.update(socket.data.user, boardId, dto);

    socket.to(boardRoom(boardId)).emit(ServerEvent.CardUpdated, mutation);
    return { ok: true, ...mutation };
  }

  @SubscribeMessage(ClientEvent.CardMove)
  async moveCard(
    @ConnectedSocket() socket: BoardSocket,
    @MessageBody() dto: CardMoveDto,
  ): Promise<Ack<CardMutation>> {
    const boardId = this.joinedBoard(socket);
    const { rebalanced, ...mutation } = await this.cards.move(socket.data.user, boardId, dto);

    socket.to(boardRoom(boardId)).emit(ServerEvent.CardMoved, mutation);
    if (rebalanced) {
      // Neighbouring cards were re-ranked too; a fresh snapshot is the simplest way to say so.
      const snapshot = await this.boards.getSnapshot(boardId);
      this.server.to(boardRoom(boardId)).emit(ServerEvent.BoardState, snapshot);
    }
    return { ok: true, ...mutation };
  }

  @SubscribeMessage(ClientEvent.CardDelete)
  async deleteCard(
    @ConnectedSocket() socket: BoardSocket,
    @MessageBody() dto: CardDeleteDto,
  ): Promise<Ack<CardDeletion>> {
    const boardId = this.joinedBoard(socket);
    const deletion = await this.cards.delete(socket.data.user, boardId, dto);

    socket.to(boardRoom(boardId)).emit(ServerEvent.CardDeleted, deletion);
    return { ok: true, ...deletion };
  }

  @SubscribeMessage(ClientEvent.CardTyping)
  typing(@ConnectedSocket() socket: BoardSocket, @MessageBody() dto: CardTypingDto): void {
    const { boardId, user } = socket.data;
    if (!boardId) return;

    socket.data.typingCardId = dto.typing ? dto.cardId : undefined;
    socket
      .to(boardRoom(boardId))
      .emit(ServerEvent.CardTyping, { cardId: dto.cardId, userId: user.id, typing: dto.typing });
  }

  @SubscribeMessage(ClientEvent.CursorMove)
  moveCursor(@ConnectedSocket() socket: BoardSocket, @MessageBody() dto: CursorMoveDto): void {
    const { boardId, user } = socket.data;
    if (!boardId) return;

    // Volatile: a cursor position that can't be delivered right now is worthless a moment later.
    socket
      .to(boardRoom(boardId))
      .volatile.emit(ServerEvent.CursorMoved, { userId: user.id, x: dto.x, y: dto.y });
  }

  private joinedBoard(socket: BoardSocket): string {
    const { boardId } = socket.data;
    if (!boardId) throw new ForbiddenException('Join a board before changing it');
    return boardId;
  }

  /**
   * Presence is derived from the sockets in the room rather than stored, so it
   * cannot drift. With the Redis adapter `fetchSockets` spans every instance.
   */
  private async broadcastPresence(boardId: string): Promise<void> {
    const sockets = await this.server.in(boardRoom(boardId)).fetchSockets();

    const users = new Map<string, UserSummary>();
    for (const { data } of sockets) {
      users.set(data.user.id, { id: data.user.id, name: data.user.name });
    }
    this.server
      .to(boardRoom(boardId))
      .emit(ServerEvent.PresenceUpdate, { users: [...users.values()] });
  }
}
