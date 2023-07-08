import { describe, expect, it } from 'vitest';
import {
  RANK_STEP,
  compareRanked,
  evenRanks,
  needsRebalance,
  neighboursAt,
  rankAtIndex,
  rankBetween,
} from './rank';

describe('rankBetween', () => {
  it('starts an empty column at one step', () => {
    expect(rankBetween(null, null)).toBe(RANK_STEP);
  });

  it('places before the first and after the last item', () => {
    expect(rankBetween(null, 1024)).toBe(0);
    expect(rankBetween(2048, null)).toBe(3072);
  });

  it('takes the midpoint between two neighbours', () => {
    expect(rankBetween(1024, 2048)).toBe(1536);
  });
});

describe('rankAtIndex', () => {
  const ranks = [1024, 2048, 3072];

  it('produces a rank that sorts at the requested index', () => {
    for (let index = 0; index <= ranks.length; index++) {
      const rank = rankAtIndex(ranks, index);
      const sorted = [...ranks, rank].sort((a, b) => a - b);
      expect(sorted.indexOf(rank)).toBe(index);
    }
  });

  it('clamps out-of-range indexes', () => {
    expect(neighboursAt(ranks, -5)).toEqual({ before: null, after: 1024 });
    expect(neighboursAt(ranks, 99)).toEqual({ before: 3072, after: null });
  });
});

describe('needsRebalance', () => {
  it('is only true when two neighbours have run out of room', () => {
    expect(needsRebalance(1, 1 + 1e-9)).toBe(true);
    expect(needsRebalance(1024, 2048)).toBe(false);
    expect(needsRebalance(null, 0)).toBe(false);
  });
});

describe('evenRanks', () => {
  it('spaces ranks one step apart', () => {
    expect(evenRanks(3)).toEqual([1024, 2048, 3072]);
  });
});

describe('compareRanked', () => {
  it('orders by position, then id', () => {
    const items = [
      { id: 'b', position: 2 },
      { id: 'c', position: 1 },
      { id: 'a', position: 2 },
    ];
    expect(items.sort(compareRanked).map((item) => item.id)).toEqual(['c', 'a', 'b']);
  });
});
