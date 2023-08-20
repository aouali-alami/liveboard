import { compareRanked, rankAtIndex, type Activity, type Card } from '@liveboard/shared';

/**
 * Pure state transitions for the board. Kept free of React and the socket so
 * the rules that keep clients consistent can be tested on their own.
 */

export type CardMap = Readonly<Record<string, Card>>;

const TEMP_PREFIX = 'temp-';
const ACTIVITY_LIMIT = 200;

/** A card created locally that the server has not confirmed yet. */
export const isPendingCard = (cardId: string): boolean => cardId.startsWith(TEMP_PREFIX);

export function columnCards(cards: CardMap, columnId: string): Card[] {
  return Object.values(cards)
    .filter((card) => card.columnId === columnId)
    .sort(compareRanked);
}

/**
 * Applies a card the server sent. Versions only move forward: an older copy
 * (say, the echo of the first of two quick local moves) never overwrites
 * newer local state. An equal version is applied, because the server's copy
 * of a version is always the authoritative one.
 */
export function applyServerCard(cards: CardMap, card: Card): CardMap {
  const local = cards[card.id];
  if (local && local.version > card.version) return cards;
  return { ...cards, [card.id]: card };
}

export function withoutCard(cards: CardMap, cardId: string): CardMap {
  if (!(cardId in cards)) return cards;
  const { [cardId]: _removed, ...rest } = cards;
  return rest;
}

/**
 * Optimistic edit. The local version is bumped the same way the server will
 * bump it, so a follow-up change made before the acknowledgement arrives is
 * already based on the right version.
 */
export function editLocally(cards: CardMap, cardId: string, changes: Partial<Card>): CardMap {
  const card = cards[cardId];
  if (!card) return cards;
  return { ...cards, [cardId]: { ...card, ...changes, version: card.version + 1 } };
}

/** Optimistic move to `index` of a column, ranked exactly as the server will rank it. */
export function moveLocally(
  cards: CardMap,
  cardId: string,
  toColumn: string,
  index: number,
): CardMap {
  const siblingRanks = columnCards(cards, toColumn)
    .filter((card) => card.id !== cardId)
    .map((card) => card.position);
  return editLocally(cards, cardId, {
    columnId: toColumn,
    position: rankAtIndex(siblingRanks, index),
  });
}

/** A placeholder shown at the end of a column until the server confirms the new card. */
export function pendingCard(
  cards: CardMap,
  boardId: string,
  columnId: string,
  title: string,
): Card {
  const ranks = columnCards(cards, columnId).map((card) => card.position);
  const now = new Date().toISOString();
  return {
    id: `${TEMP_PREFIX}${crypto.randomUUID()}`,
    boardId,
    columnId,
    title,
    description: '',
    position: rankAtIndex(ranks, ranks.length),
    version: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** Newest first, without duplicates: live events and catch-up fetches can overlap. */
export function mergeActivity(
  existing: readonly Activity[],
  incoming: readonly Activity[],
): Activity[] {
  const byId = new Map<number, Activity>();
  for (const entry of [...existing, ...incoming]) byId.set(entry.id, entry);
  return [...byId.values()].sort((a, b) => b.id - a.id).slice(0, ACTIVITY_LIMIT);
}

/** Marks or clears a user as editing a card. */
export function withTyping(
  typing: Readonly<Record<string, string[]>>,
  cardId: string,
  userId: string,
  isTyping: boolean,
): Record<string, string[]> {
  const others = (typing[cardId] ?? []).filter((id) => id !== userId);
  const next = isTyping ? [...others, userId] : others;
  const { [cardId]: _previous, ...rest } = typing;
  return next.length > 0 ? { ...rest, [cardId]: next } : rest;
}

/** Drops per-user state (cursors, typing) for anyone who is no longer on the board. */
export function keepPresent<T>(byUser: Readonly<Record<string, T>>, presentIds: Set<string>) {
  return Object.fromEntries(Object.entries(byUser).filter(([userId]) => presentIds.has(userId)));
}
