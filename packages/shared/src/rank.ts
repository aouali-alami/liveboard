/**
 * Cards are ordered by a fractional rank, so moving a card only ever rewrites
 * that one card. That keeps per-card version checks meaningful: a move never
 * touches (or conflicts with) its neighbours.
 */

/** Gap left between ranks when appending or rebalancing. */
export const RANK_STEP = 1024;

/** Below this gap, midpoints get too close to trust; the column is rebalanced. */
export const MIN_RANK_GAP = 1e-6;

/** Rank for an item placed between two neighbours; either may be absent. */
export function rankBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return RANK_STEP;
  if (before === null) return (after as number) - RANK_STEP;
  if (after === null) return before + RANK_STEP;
  return (before + after) / 2;
}

/** The neighbours an item would have if inserted at `index` of an ascending rank list. */
export function neighboursAt(
  sortedRanks: readonly number[],
  index: number,
): { before: number | null; after: number | null } {
  const i = Math.min(Math.max(index, 0), sortedRanks.length);
  return { before: sortedRanks[i - 1] ?? null, after: sortedRanks[i] ?? null };
}

/** Rank for inserting at `index` of an ascending rank list. */
export function rankAtIndex(sortedRanks: readonly number[], index: number): number {
  const { before, after } = neighboursAt(sortedRanks, index);
  return rankBetween(before, after);
}

export function needsRebalance(before: number | null, after: number | null): boolean {
  return before !== null && after !== null && after - before < MIN_RANK_GAP;
}

/** Evenly spaced ranks for `count` items. */
export function evenRanks(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * RANK_STEP);
}

/** Stable ordering for anything ranked; ties are broken by id so every client agrees. */
export function compareRanked(
  a: { position: number; id: string },
  b: { position: number; id: string },
): number {
  return a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
