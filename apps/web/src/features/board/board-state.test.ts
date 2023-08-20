import type { Activity, Card } from '@liveboard/shared';
import { describe, expect, it } from 'vitest';
import {
  applyServerCard,
  columnCards,
  editLocally,
  isPendingCard,
  mergeActivity,
  moveLocally,
  pendingCard,
  withoutCard,
  withTyping,
  type CardMap,
} from './board-state';

const card = (id: string, columnId: string, position: number, version = 1): Card => ({
  id,
  boardId: 'board',
  columnId,
  title: id,
  description: '',
  position,
  version,
  createdAt: '2023-01-01T00:00:00.000Z',
  updatedAt: '2023-01-01T00:00:00.000Z',
});

const board = (...cards: Card[]): CardMap => Object.fromEntries(cards.map((c) => [c.id, c]));
const order = (cards: CardMap, columnId: string) => columnCards(cards, columnId).map((c) => c.id);

describe('applyServerCard', () => {
  it('adds cards it has not seen', () => {
    expect(applyServerCard({}, card('a', 'todo', 1024))).toHaveProperty('a');
  });

  it('applies a newer version', () => {
    const cards = applyServerCard(board(card('a', 'todo', 1024, 1)), card('a', 'done', 1024, 2));
    expect(cards.a.columnId).toBe('done');
  });

  it('ignores an older version, such as the echo of an earlier local change', () => {
    const local = board(card('a', 'done', 1024, 3));
    expect(applyServerCard(local, card('a', 'todo', 1024, 2))).toBe(local);
  });

  it('lets the server win when versions are equal', () => {
    // Locally bumped to 2 by an optimistic edit, while someone else's change became the real 2.
    const local = board({ ...card('a', 'todo', 1024, 2), title: 'mine' });
    const cards = applyServerCard(local, { ...card('a', 'todo', 1024, 2), title: 'theirs' });
    expect(cards.a.title).toBe('theirs');
  });
});

describe('moveLocally', () => {
  const cards = board(
    card('a', 'todo', 1024),
    card('b', 'todo', 2048),
    card('c', 'todo', 3072),
    card('x', 'done', 1024),
  );

  it('reorders within a column', () => {
    expect(order(moveLocally(cards, 'c', 'todo', 0), 'todo')).toEqual(['c', 'a', 'b']);
    expect(order(moveLocally(cards, 'a', 'todo', 2), 'todo')).toEqual(['b', 'c', 'a']);
    expect(order(moveLocally(cards, 'a', 'todo', 1), 'todo')).toEqual(['b', 'a', 'c']);
  });

  it('moves across columns at the requested index', () => {
    const moved = moveLocally(cards, 'b', 'done', 0);
    expect(order(moved, 'todo')).toEqual(['a', 'c']);
    expect(order(moved, 'done')).toEqual(['b', 'x']);
  });

  it('only rewrites the moved card, and bumps its version like the server will', () => {
    const moved = moveLocally(cards, 'b', 'done', 1);
    expect(moved.b.version).toBe(2);
    expect(moved.a).toBe(cards.a);
    expect(moved.x).toBe(cards.x);
  });

  it('keeps two quick moves in sequence, so the second is based on the first', () => {
    const twice = moveLocally(moveLocally(cards, 'a', 'done', 0), 'a', 'todo', 2);
    expect(twice.a.version).toBe(3);
    expect(order(twice, 'todo')).toEqual(['b', 'c', 'a']);
  });
});

describe('editLocally', () => {
  it('ignores a card that has already gone', () => {
    const cards = board(card('a', 'todo', 1024));
    expect(editLocally(cards, 'missing', { title: 'x' })).toBe(cards);
  });
});

describe('pending cards', () => {
  it('are placed at the end of the column and recognisable until confirmed', () => {
    const cards = board(card('a', 'todo', 1024));
    const pending = pendingCard(cards, 'board', 'todo', 'New');

    expect(isPendingCard(pending.id)).toBe(true);
    expect(isPendingCard('a')).toBe(false);
    expect(order({ ...cards, [pending.id]: pending }, 'todo')).toEqual(['a', pending.id]);
  });
});

describe('withoutCard', () => {
  it('removes a card and tolerates one that is already gone', () => {
    const cards = board(card('a', 'todo', 1024));
    expect(withoutCard(cards, 'a')).toEqual({});
    expect(withoutCard(cards, 'missing')).toBe(cards);
  });
});

describe('mergeActivity', () => {
  const entry = (id: number) => ({ id }) as Activity;

  it('keeps entries newest first without duplicates', () => {
    const merged = mergeActivity([entry(3), entry(1)], [entry(2), entry(3), entry(4)]);
    expect(merged.map((e) => e.id)).toEqual([4, 3, 2, 1]);
  });
});

describe('withTyping', () => {
  it('tracks who is editing each card', () => {
    let typing = withTyping({}, 'card', 'anna', true);
    typing = withTyping(typing, 'card', 'ben', true);
    typing = withTyping(typing, 'card', 'anna', true);
    expect(typing).toEqual({ card: ['ben', 'anna'] });

    typing = withTyping(typing, 'card', 'ben', false);
    typing = withTyping(typing, 'card', 'anna', false);
    expect(typing).toEqual({});
  });
});
