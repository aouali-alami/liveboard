import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import {
  ClientEvent,
  ServerEvent,
  type Activity,
  type BoardSnapshot,
  type CardMutation,
  type CardRejection,
  type ClientToServerEvents,
  type PresenceUpdate,
  type ServerToClientEvents,
} from '@liveboard/shared';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AuthService } from '../src/auth/auth.service';
import { BoardsService } from '../src/boards/boards.service';
import { PrismaService } from '../src/prisma/prisma.service';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Drives the real gateway with simulated clients over real WebSockets, against
 * the database in DATABASE_URL. Everything it creates is removed afterwards.
 */
describe('Board gateway (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let url: string;

  const run = randomUUID().slice(0, 8);
  const sockets: ClientSocket[] = [];
  const userIds: string[] = [];
  let annaToken: string;
  let benToken: string;
  let outsiderToken: string;
  let boardId: string;
  let todoId: string;
  let doneId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0);
    url = `http://localhost:${(app.getHttpServer().address() as AddressInfo).port}`;

    prisma = app.get(PrismaService);
    const auth = app.get(AuthService);
    const boards = app.get(BoardsService);

    const register = async (name: string) => {
      const email = `${name.toLowerCase()}-${run}@e2e.liveboard.dev`;
      const session = await auth.register({ email, name, password: 'password-1234' });
      userIds.push(session.user.id);
      return session;
    };
    const anna = await register('Anna');
    const ben = await register('Ben');
    const outsider = await register('Olga');
    annaToken = anna.accessToken;
    benToken = ben.accessToken;
    outsiderToken = outsider.accessToken;

    boardId = (await boards.create(anna.user.id, `E2E ${run}`)).id;
    await boards.addMember(boardId, ben.user.email);
    const { columns } = await boards.getSnapshot(boardId);
    todoId = columns[0].id;
    doneId = columns[2].id;
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await prisma.board.deleteMany({ where: { id: boardId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  // --- helpers -------------------------------------------------------------

  function connect(token?: string): Promise<ClientSocket> {
    const socket: ClientSocket = io(url, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    return new Promise((resolve, reject) => {
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  function next<T>(socket: ClientSocket, event: string): Promise<T> {
    return new Promise((resolve) => (socket as Socket).once(event, resolve));
  }

  /** Resolves once the socket sees a presence update listing exactly `count` users. */
  function presenceOf(socket: ClientSocket, count: number): Promise<PresenceUpdate> {
    return new Promise((resolve) => {
      const listener = (presence: PresenceUpdate) => {
        if (presence.users.length !== count) return;
        socket.off(ServerEvent.PresenceUpdate, listener);
        resolve(presence);
      };
      socket.on(ServerEvent.PresenceUpdate, listener);
    });
  }

  async function joinBoard(
    token: string,
  ): Promise<{ socket: ClientSocket; snapshot: BoardSnapshot }> {
    const socket = await connect(token);
    const snapshot = next<BoardSnapshot>(socket, ServerEvent.BoardState);
    const ack = await socket.emitWithAck(ClientEvent.BoardJoin, { boardId });
    expect(ack).toEqual({ ok: true });
    return { socket, snapshot: await snapshot };
  }

  /** Two members on the board, both aware of each other. */
  async function annaAndBen(): Promise<{ anna: ClientSocket; ben: ClientSocket }> {
    const { socket: anna } = await joinBoard(annaToken);
    const bothPresent = presenceOf(anna, 2);
    const { socket: ben } = await joinBoard(benToken);
    await bothPresent;
    return { anna, ben };
  }

  async function createCard(socket: ClientSocket, title: string, columnId = todoId) {
    const ack = await socket.emitWithAck(ClientEvent.CardCreate, { columnId, title });
    if (!ack.ok) throw new Error(ack.message);
    return ack.card;
  }

  // --- tests ---------------------------------------------------------------

  describe('connecting', () => {
    it('refuses a connection without a token', async () => {
      await expect(connect()).rejects.toThrow('unauthorized');
    });

    it('refuses a connection with an invalid token', async () => {
      await expect(connect('not-a-real-token')).rejects.toThrow('unauthorized');
    });
  });

  describe('joining a board', () => {
    it('sends the board snapshot to a member', async () => {
      const { snapshot } = await joinBoard(annaToken);

      expect(snapshot.board.id).toBe(boardId);
      expect(snapshot.columns.map((column) => column.title)).toEqual([
        'To do',
        'In progress',
        'Done',
      ]);
    });

    it('refuses a user who is not a member', async () => {
      const outsider = await connect(outsiderToken);

      const ack = await outsider.emitWithAck(ClientEvent.BoardJoin, { boardId });

      expect(ack).toMatchObject({ ok: false, reason: 'forbidden' });
    });

    it('refuses changes from a connection that has not joined a board', async () => {
      const outsider = await connect(outsiderToken);

      const ack = await outsider.emitWithAck(ClientEvent.CardCreate, {
        columnId: todoId,
        title: 'Sneaky',
      });

      expect(ack).toMatchObject({ ok: false, reason: 'forbidden' });
    });

    it('rejects a malformed payload', async () => {
      const socket = await connect(annaToken);

      const ack = await socket.emitWithAck(ClientEvent.BoardJoin, { boardId: 'nope' });

      expect(ack).toMatchObject({ ok: false, reason: 'invalid' });
    });
  });

  describe('presence', () => {
    it('lists everyone on the board and updates when someone leaves', async () => {
      const { anna, ben } = await annaAndBen();

      const afterLeave = presenceOf(anna, 1);
      ben.disconnect();

      expect((await afterLeave).users.map((user) => user.name)).toEqual(['Anna']);
    });

    it('relays cursors and typing to the other people on the board', async () => {
      const { anna, ben } = await annaAndBen();
      const card = await createCard(anna, 'Typing target');

      const cursor = next(ben, ServerEvent.CursorMoved);
      anna.emit(ClientEvent.CursorMove, { x: 120, y: 48 });
      expect(await cursor).toMatchObject({ x: 120, y: 48 });

      const typing = next(ben, ServerEvent.CardTyping);
      anna.emit(ClientEvent.CardTyping, { cardId: card.id, typing: true });
      expect(await typing).toMatchObject({ cardId: card.id, typing: true });
    });
  });

  describe('card changes', () => {
    it('acknowledges the sender and broadcasts a created card to the other client', async () => {
      const { anna, ben } = await annaAndBen();

      const broadcast = next<CardMutation>(ben, ServerEvent.CardCreated);
      const card = await createCard(anna, '  Write the README  ');

      expect(card).toMatchObject({ title: 'Write the README', columnId: todoId, version: 1 });
      expect((await broadcast).card).toEqual(card);
      expect((await broadcast).activity).toMatchObject({
        type: 'card.created',
        user: { name: 'Anna' },
      });
    });

    it('moves a card between columns and bumps its version', async () => {
      const { anna, ben } = await annaAndBen();
      const first = await createCard(anna, 'Already done', doneId);
      const card = await createCard(anna, 'Moving card');

      const broadcast = next<CardMutation>(ben, ServerEvent.CardMoved);
      const ack = await anna.emitWithAck(ClientEvent.CardMove, {
        cardId: card.id,
        toColumn: doneId,
        position: 0,
        version: card.version,
      });

      expect(ack).toMatchObject({ ok: true, card: { columnId: doneId, version: 2 } });
      const moved = (await broadcast).card;
      expect(moved.position).toBeLessThan(first.position);
      expect((await broadcast).activity.meta).toEqual({ fromColumn: 'To do', toColumn: 'Done' });
    });

    it('rejects a stale update and sends the sender the current card', async () => {
      const { anna, ben } = await annaAndBen();
      const seenByBen = next<CardMutation>(ben, ServerEvent.CardCreated);
      const card = await createCard(anna, 'Contested card');
      await seenByBen;

      // Both clients hold version 1. Anna's edit wins...
      const annaAck = await anna.emitWithAck(ClientEvent.CardUpdate, {
        cardId: card.id,
        changes: { title: "Anna's title" },
        version: card.version,
      });
      expect(annaAck).toMatchObject({ ok: true, card: { version: 2 } });

      // ...so Ben's edit, still based on version 1, must not overwrite it.
      const rejection = next<CardRejection>(ben, ServerEvent.CardRejected);
      const benAck = await ben.emitWithAck(ClientEvent.CardUpdate, {
        cardId: card.id,
        changes: { title: "Ben's title" },
        version: card.version,
      });

      expect(benAck).toMatchObject({ ok: false, reason: 'stale_version' });
      expect(await rejection).toMatchObject({
        cardId: card.id,
        reason: 'stale_version',
        current: { title: "Anna's title", version: 2 },
      });
      const stored = await prisma.card.findUniqueOrThrow({ where: { id: card.id } });
      expect(stored).toMatchObject({ title: "Anna's title", version: 2 });
    });

    it('lets exactly one of two simultaneous edits win', async () => {
      const { anna, ben } = await annaAndBen();
      const seenByBen = next<CardMutation>(ben, ServerEvent.CardCreated);
      const card = await createCard(anna, 'Raced card');
      await seenByBen;

      const edit = (socket: ClientSocket, title: string) =>
        socket.emitWithAck(ClientEvent.CardUpdate, {
          cardId: card.id,
          changes: { title },
          version: card.version,
        });
      const acks = await Promise.all([edit(anna, 'From Anna'), edit(ben, 'From Ben')]);

      expect(acks.filter((ack) => ack.ok)).toHaveLength(1);
      expect(acks.find((ack) => !ack.ok)).toMatchObject({ reason: 'stale_version' });
      const stored = await prisma.card.findUniqueOrThrow({ where: { id: card.id } });
      expect(stored.version).toBe(2);
    });

    it('deletes a card for everyone and rejects later changes to it', async () => {
      const { anna, ben } = await annaAndBen();
      const seenByBen = next<CardMutation>(ben, ServerEvent.CardCreated);
      const card = await createCard(anna, 'Short-lived card');
      await seenByBen;

      const deleted = next(ben, ServerEvent.CardDeleted);
      const ack = await anna.emitWithAck(ClientEvent.CardDelete, {
        cardId: card.id,
        version: card.version,
      });
      expect(ack).toMatchObject({ ok: true, cardId: card.id });
      expect(await deleted).toMatchObject({ cardId: card.id });

      const rejection = next<CardRejection>(ben, ServerEvent.CardRejected);
      const benAck = await ben.emitWithAck(ClientEvent.CardUpdate, {
        cardId: card.id,
        changes: { title: 'Too late' },
        version: card.version,
      });
      expect(benAck).toMatchObject({ ok: false, reason: 'not_found' });
      expect(await rejection).toMatchObject({ cardId: card.id, current: null });
    });
  });

  describe('catching up', () => {
    it('serves the activity a client missed while it was away', async () => {
      const { socket: anna, snapshot } = await joinBoard(annaToken);
      await createCard(anna, 'Missed change 1');
      await createCard(anna, 'Missed change 2');

      const response = await fetch(
        `${url}/api/boards/${boardId}/activity?after=${snapshot.lastActivityId}`,
        { headers: { Authorization: `Bearer ${benToken}` } },
      );
      const missed = (await response.json()) as Activity[];

      expect(response.status).toBe(200);
      expect(missed.map((entry) => entry.cardTitle)).toEqual([
        'Missed change 2',
        'Missed change 1',
      ]);
      expect(missed.every((entry) => entry.id > snapshot.lastActivityId)).toBe(true);
    });

    it('keeps the activity of a board private to its members', async () => {
      const response = await fetch(`${url}/api/boards/${boardId}/activity`, {
        headers: { Authorization: `Bearer ${outsiderToken}` },
      });

      expect(response.status).toBe(403);
    });
  });
});
