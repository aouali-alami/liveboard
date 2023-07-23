import { RANK_STEP } from '@liveboard/shared';
import { NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import type { PrismaService } from '../prisma/prisma.service';
import { CardRejectedError } from './card-rejected.error';
import { CardsService } from './cards.service';

const user: AuthUser = { id: 'user-1', name: 'Anna', email: 'anna@liveboard.dev' };
const BOARD = 'board-1';
const now = new Date('2023-01-01T00:00:00Z');

const cardRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'card-1',
  boardId: BOARD,
  columnId: 'col-todo',
  title: 'Write docs',
  description: '',
  position: RANK_STEP,
  version: 3,
  createdAt: now,
  updatedAt: now,
  column: { title: 'To do' },
  ...overrides,
});

describe('CardsService', () => {
  const tx = {
    column: { findFirst: jest.fn() },
    card: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    activity: { create: jest.fn() },
  };
  const prisma = {
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  const service = new CardsService(prisma);

  beforeEach(() => {
    jest.resetAllMocks();
    tx.activity.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: 1, createdAt: now, user: { id: user.id, name: user.name }, ...data }),
    );
  });

  describe('create', () => {
    it('appends the card to the end of the column and logs it', async () => {
      tx.column.findFirst.mockResolvedValue({ id: 'col-todo', title: 'To do' });
      tx.card.findFirst.mockResolvedValue({ position: 2048 });
      tx.card.create.mockImplementation(({ data }) =>
        Promise.resolve(cardRow({ ...data, version: 1 })),
      );

      const { card, activity } = await service.create(user, BOARD, {
        columnId: 'col-todo',
        title: 'Write docs',
      });

      expect(card.position).toBe(2048 + RANK_STEP);
      expect(activity).toMatchObject({ type: 'card.created', meta: { toColumn: 'To do' } });
    });

    it('refuses a column from another board', async () => {
      tx.column.findFirst.mockResolvedValue(null);

      await expect(
        service.create(user, BOARD, { columnId: 'elsewhere', title: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(tx.card.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('writes only if the version still matches, and bumps it', async () => {
      tx.card.findFirst.mockResolvedValue(cardRow());
      tx.card.updateMany.mockResolvedValue({ count: 1 });
      tx.card.findUniqueOrThrow.mockResolvedValue(cardRow({ title: 'Ship docs', version: 4 }));

      const { card, activity } = await service.update(user, BOARD, {
        cardId: 'card-1',
        changes: { title: 'Ship docs' },
        version: 3,
      });

      expect(tx.card.updateMany).toHaveBeenCalledWith({
        where: { id: 'card-1', version: 3 },
        data: { title: 'Ship docs', version: { increment: 1 } },
      });
      expect(card).toMatchObject({ title: 'Ship docs', version: 4 });
      expect(activity.meta).toEqual({ fields: ['title'] });
    });

    it('rejects a stale version with the current card and writes nothing', async () => {
      tx.card.findFirst.mockResolvedValue(cardRow({ version: 5, title: 'Newer title' }));

      const error = await service
        .update(user, BOARD, { cardId: 'card-1', changes: { title: 'Mine' }, version: 3 })
        .catch((e) => e);

      expect(error).toBeInstanceOf(CardRejectedError);
      expect(error.reason).toBe('stale_version');
      expect(error.current).toMatchObject({ version: 5, title: 'Newer title' });
      expect(tx.card.updateMany).not.toHaveBeenCalled();
      expect(tx.activity.create).not.toHaveBeenCalled();
    });

    it('rejects when a concurrent write wins between the read and the write', async () => {
      tx.card.findFirst.mockResolvedValue(cardRow());
      tx.card.updateMany.mockResolvedValue({ count: 0 });
      tx.card.findUnique.mockResolvedValue(cardRow({ version: 4, title: 'Theirs' }));

      const error = await service
        .update(user, BOARD, { cardId: 'card-1', changes: { title: 'Mine' }, version: 3 })
        .catch((e) => e);

      expect(error).toBeInstanceOf(CardRejectedError);
      expect(error.reason).toBe('stale_version');
      expect(error.current).toMatchObject({ version: 4, title: 'Theirs' });
      expect(tx.activity.create).not.toHaveBeenCalled();
    });

    it('rejects a card that no longer exists', async () => {
      tx.card.findFirst.mockResolvedValue(null);

      const error = await service
        .update(user, BOARD, { cardId: 'gone', changes: { title: 'x' }, version: 1 })
        .catch((e) => e);

      expect(error).toMatchObject({ reason: 'not_found', cardId: 'gone', current: null });
    });

    it('rejects an empty change set', async () => {
      tx.card.findFirst.mockResolvedValue(cardRow());

      const error = await service
        .update(user, BOARD, { cardId: 'card-1', changes: {}, version: 3 })
        .catch((e) => e);

      expect(error).toMatchObject({ reason: 'invalid' });
      expect(tx.card.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('move', () => {
    const siblings = [
      { id: 'a', position: 1024 },
      { id: 'b', position: 2048 },
    ];

    beforeEach(() => {
      tx.card.findFirst.mockResolvedValue(cardRow());
      tx.column.findFirst.mockResolvedValue({ id: 'col-done', title: 'Done' });
      tx.card.updateMany.mockResolvedValue({ count: 1 });
      tx.card.findUniqueOrThrow.mockImplementation(() =>
        Promise.resolve(
          cardRow({ ...tx.card.updateMany.mock.calls[0][0].data, version: 4, column: undefined }),
        ),
      );
    });

    const move = (position: number) =>
      service.move(user, BOARD, { cardId: 'card-1', toColumn: 'col-done', position, version: 3 });

    it('ranks the card between its new neighbours without touching them', async () => {
      tx.card.findMany.mockResolvedValue(siblings);

      const result = await move(1);

      expect(result.card).toMatchObject({ columnId: 'col-done', position: 1536, version: 4 });
      expect(result.rebalanced).toBe(false);
      expect(tx.card.update).not.toHaveBeenCalled();
      expect(result.activity.meta).toEqual({ fromColumn: 'To do', toColumn: 'Done' });
    });

    it('clamps an index past the end of the column', async () => {
      tx.card.findMany.mockResolvedValue(siblings);

      const result = await move(99);

      expect(result.card.position).toBe(2048 + RANK_STEP);
    });

    it('re-ranks the column when two neighbours have no room left between them', async () => {
      tx.card.findMany.mockResolvedValue([
        { id: 'a', position: 1 },
        { id: 'b', position: 1 + 1e-9 },
      ]);

      const result = await move(1);

      expect(result.rebalanced).toBe(true);
      expect(result.card.position).toBe(2 * RANK_STEP);
      expect(
        tx.card.update.mock.calls.map(([args]) => [args.where.id, args.data.position]),
      ).toEqual([
        ['a', RANK_STEP],
        ['b', 3 * RANK_STEP],
      ]);
    });

    it('rejects a move to a column on another board', async () => {
      tx.column.findFirst.mockResolvedValue(null);

      const error = await move(0).catch((e) => e);

      expect(error).toMatchObject({ reason: 'invalid' });
      expect(tx.card.updateMany).not.toHaveBeenCalled();
    });

    it('rejects a stale version', async () => {
      tx.card.findFirst.mockResolvedValue(cardRow({ version: 9 }));

      await expect(move(0)).rejects.toMatchObject({ reason: 'stale_version' });
    });
  });

  describe('delete', () => {
    it('deletes only the version the client saw', async () => {
      tx.card.findFirst.mockResolvedValue(cardRow());
      tx.card.deleteMany.mockResolvedValue({ count: 1 });

      const result = await service.delete(user, BOARD, { cardId: 'card-1', version: 3 });

      expect(tx.card.deleteMany).toHaveBeenCalledWith({ where: { id: 'card-1', version: 3 } });
      expect(result).toMatchObject({ cardId: 'card-1', activity: { type: 'card.deleted' } });
    });

    it('rejects when the card changed since the client last saw it', async () => {
      tx.card.findFirst.mockResolvedValue(cardRow({ version: 4 }));

      await expect(
        service.delete(user, BOARD, { cardId: 'card-1', version: 3 }),
      ).rejects.toMatchObject({ reason: 'stale_version' });
      expect(tx.card.deleteMany).not.toHaveBeenCalled();
    });
  });
});
