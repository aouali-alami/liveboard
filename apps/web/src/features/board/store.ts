import type {
  Activity,
  BoardSnapshot,
  BoardSummary,
  Card,
  Column,
  UserSummary,
} from '@liveboard/shared';
import { create } from 'zustand';
import {
  applyServerCard,
  keepPresent,
  mergeActivity,
  withoutCard,
  withTyping,
  type CardMap,
} from './board-state';

export type ConnectionStatus = 'connecting' | 'live' | 'offline';

export interface Cursor {
  x: number;
  y: number;
}

interface BoardData {
  status: ConnectionStatus;
  /** Set when the board cannot be opened at all (no access, or it does not exist). */
  error: string | null;
  board: BoardSummary | null;
  columns: Column[];
  cards: CardMap;
  presence: UserSummary[];
  cursors: Record<string, Cursor>;
  /** Card id → ids of the users editing it. */
  typing: Record<string, string[]>;
  activity: Activity[];
  /** Highest activity id seen; what to ask for after a reconnect. */
  lastActivityId: number;
}

interface BoardActions {
  reset: () => void;
  setStatus: (status: ConnectionStatus) => void;
  fail: (message: string) => void;
  applySnapshot: (snapshot: BoardSnapshot) => void;
  /** Replaces a card unconditionally: optimistic changes and server rejections. */
  putCard: (card: Card) => void;
  /** Applies a card from the server, unless local state is already newer. */
  applyServerCard: (card: Card) => void;
  setCards: (update: (cards: CardMap) => CardMap) => void;
  removeCard: (cardId: string) => void;
  addActivity: (entries: Activity[]) => void;
  setPresence: (users: UserSummary[]) => void;
  setCursor: (userId: string, cursor: Cursor) => void;
  setTyping: (cardId: string, userId: string, typing: boolean) => void;
}

const initial: BoardData = {
  status: 'connecting',
  error: null,
  board: null,
  columns: [],
  cards: {},
  presence: [],
  cursors: {},
  typing: {},
  activity: [],
  lastActivityId: 0,
};

export const useBoardStore = create<BoardData & BoardActions>((set) => ({
  ...initial,

  reset: () => set(initial),
  setStatus: (status) => set({ status }),
  fail: (error) => set({ error }),

  applySnapshot: (snapshot) =>
    set((state) => ({
      status: 'live',
      error: null,
      board: snapshot.board,
      columns: snapshot.columns,
      cards: Object.fromEntries(snapshot.cards.map((card) => [card.id, card])),
      lastActivityId: Math.max(state.lastActivityId, snapshot.lastActivityId),
    })),

  putCard: (card) => set((state) => ({ cards: { ...state.cards, [card.id]: card } })),
  applyServerCard: (card) => set((state) => ({ cards: applyServerCard(state.cards, card) })),
  setCards: (update) => set((state) => ({ cards: update(state.cards) })),

  removeCard: (cardId) =>
    set((state) => {
      const { [cardId]: _typing, ...typing } = state.typing;
      return { cards: withoutCard(state.cards, cardId), typing };
    }),

  addActivity: (entries) =>
    set((state) => ({
      activity: mergeActivity(state.activity, entries),
      lastActivityId: Math.max(state.lastActivityId, ...entries.map((entry) => entry.id)),
    })),

  setPresence: (users) =>
    set((state) => {
      const present = new Set(users.map((user) => user.id));
      const typing = Object.fromEntries(
        Object.entries(state.typing)
          .map(([cardId, userIds]) => [cardId, userIds.filter((id) => present.has(id))] as const)
          .filter(([, userIds]) => userIds.length > 0),
      );
      return { presence: users, cursors: keepPresent(state.cursors, present), typing };
    }),

  setCursor: (userId, cursor) =>
    set((state) => ({ cursors: { ...state.cursors, [userId]: cursor } })),

  setTyping: (cardId, userId, typing) =>
    set((state) => ({ typing: withTyping(state.typing, cardId, userId, typing) })),
}));
