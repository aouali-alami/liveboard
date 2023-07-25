import {
  evenRanks,
  needsRebalance,
  neighboursAt,
  rankBetween,
  type Activity,
  type ActivityMeta,
  type ActivityType,
  type CardCreatePayload,
  type CardDeletePayload,
  type CardDeletion,
  type CardMovePayload,
  type CardMutation,
  type CardUpdatePayload,
} from '@liveboard/shared';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Card as CardRow, Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { activityUserSelect, toActivity, toCard } from '../common/mappers';
import { PrismaService } from '../prisma/prisma.service';
import { CardRejectedError } from './card-rejected.error';

type Tx = Prisma.TransactionClient;

export interface CardMoveResult extends CardMutation {
  /** True when the target column ran out of rank space and every card in it was re-ranked. */
  rebalanced: boolean;
}

/**
 * Card writes. Every change to an existing card is guarded by its `version`:
 * the write only applies if the client saw the latest version, otherwise it is
 * rejected with the current state. The change and its activity entry commit
 * in one transaction.
 */
@Injectable()
export class CardsService {
  constructor(private readonly prisma: PrismaService) {}

  create(user: AuthUser, boardId: string, dto: CardCreatePayload): Promise<CardMutation> {
    return this.prisma.$transaction(async (tx) => {
      const column = await tx.column.findFirst({ where: { id: dto.columnId, boardId } });
      if (!column) throw new NotFoundException('That column does not exist on this board');

      const last = await tx.card.findFirst({
        where: { columnId: column.id },
        orderBy: { position: 'desc' },
        select: { position: true },
      });
      const card = await tx.card.create({
        data: {
          boardId,
          columnId: column.id,
          title: dto.title,
          position: rankBetween(last?.position ?? null, null),
        },
      });

      const activity = await this.record(tx, user, card, 'card.created', {
        toColumn: column.title,
      });
      return { card: toCard(card), activity };
    });
  }

  update(user: AuthUser, boardId: string, dto: CardUpdatePayload): Promise<CardMutation> {
    return this.prisma.$transaction(async (tx) => {
      const card = await this.findCurrent(tx, boardId, dto.cardId, dto.version);

      const changes: Prisma.CardUpdateManyMutationInput = {};
      if (dto.changes.title !== undefined) changes.title = dto.changes.title;
      if (dto.changes.description !== undefined) changes.description = dto.changes.description;
      const fields = Object.keys(changes);
      if (fields.length === 0) {
        throw new CardRejectedError(card.id, 'invalid', 'No changes were provided', toCard(card));
      }

      const updated = await this.writeIfCurrent(tx, card, changes);
      const activity = await this.record(tx, user, updated, 'card.updated', { fields });
      return { card: toCard(updated), activity };
    });
  }

  move(user: AuthUser, boardId: string, dto: CardMovePayload): Promise<CardMoveResult> {
    return this.prisma.$transaction(async (tx) => {
      const card = await this.findCurrent(tx, boardId, dto.cardId, dto.version);

      const target = await tx.column.findFirst({ where: { id: dto.toColumn, boardId } });
      if (!target) {
        throw new CardRejectedError(
          card.id,
          'invalid',
          'That column does not exist on this board',
          toCard(card),
        );
      }

      const siblings = await tx.card.findMany({
        where: { columnId: target.id, id: { not: card.id } },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true, position: true },
      });
      const index = Math.min(dto.position, siblings.length);
      const { before, after } = neighboursAt(
        siblings.map((sibling) => sibling.position),
        index,
      );

      let position = rankBetween(before, after);
      const rebalanced = needsRebalance(before, after);
      if (rebalanced) {
        // Re-rank the whole column with the moved card in its slot. Neighbours
        // keep their version: their content did not change, only their rank.
        const ranks = evenRanks(siblings.length + 1);
        position = ranks[index];
        const siblingRanks = ranks.filter((_, i) => i !== index);
        for (const [i, sibling] of siblings.entries()) {
          await tx.card.update({ where: { id: sibling.id }, data: { position: siblingRanks[i] } });
        }
      }

      const moved = await this.writeIfCurrent(tx, card, { columnId: target.id, position });
      const activity = await this.record(tx, user, moved, 'card.moved', {
        fromColumn: card.column.title,
        toColumn: target.title,
      });
      return { card: toCard(moved), activity, rebalanced };
    });
  }

  delete(user: AuthUser, boardId: string, dto: CardDeletePayload): Promise<CardDeletion> {
    return this.prisma.$transaction(async (tx) => {
      const card = await this.findCurrent(tx, boardId, dto.cardId, dto.version);

      const { count } = await tx.card.deleteMany({
        where: { id: card.id, version: card.version },
      });
      if (count === 0) throw await this.rejection(tx, card.id);

      const activity = await this.record(tx, user, card, 'card.deleted', {});
      return { cardId: card.id, activity };
    });
  }

  /** Loads a card and rejects the request unless the client saw its latest version. */
  private async findCurrent(tx: Tx, boardId: string, cardId: string, version: number) {
    const card = await tx.card.findFirst({
      where: { id: cardId, boardId },
      include: { column: { select: { title: true } } },
    });
    if (!card) throw notFound(cardId);
    if (card.version !== version) throw stale(card);
    return card;
  }

  /**
   * Compare-and-set on `version`. `findCurrent` alone is not enough: two
   * transactions can both read the same version, and only the conditional
   * write decides which of them wins.
   */
  private async writeIfCurrent(
    tx: Tx,
    card: CardRow,
    data: Prisma.CardUncheckedUpdateManyInput,
  ): Promise<CardRow> {
    const { count } = await tx.card.updateMany({
      where: { id: card.id, version: card.version },
      data: { ...data, version: { increment: 1 } },
    });
    if (count === 0) throw await this.rejection(tx, card.id);
    return tx.card.findUniqueOrThrow({ where: { id: card.id } });
  }

  private async rejection(tx: Tx, cardId: string): Promise<CardRejectedError> {
    const current = await tx.card.findUnique({ where: { id: cardId } });
    return current ? stale(current) : notFound(cardId);
  }

  private async record(
    tx: Tx,
    user: AuthUser,
    card: Pick<CardRow, 'id' | 'boardId' | 'title'>,
    type: ActivityType,
    meta: ActivityMeta,
  ): Promise<Activity> {
    const row = await tx.activity.create({
      data: {
        boardId: card.boardId,
        userId: user.id,
        type,
        cardId: card.id,
        cardTitle: card.title,
        meta,
      },
      include: { user: activityUserSelect },
    });
    return toActivity(row);
  }
}

function stale(current: CardRow): CardRejectedError {
  return new CardRejectedError(
    current.id,
    'stale_version',
    'Someone else changed this card first. It now shows their version.',
    toCard(current),
  );
}

function notFound(cardId: string): CardRejectedError {
  return new CardRejectedError(cardId, 'not_found', 'This card no longer exists.', null);
}
