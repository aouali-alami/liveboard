import type { Activity, BoardSnapshot, Card, UserSummary } from './types';

export const ClientEvent = {
  BoardJoin: 'board:join',
  CardCreate: 'card:create',
  CardUpdate: 'card:update',
  CardMove: 'card:move',
  CardDelete: 'card:delete',
  CardTyping: 'card:typing',
  CursorMove: 'cursor:move',
} as const;

export const ServerEvent = {
  BoardState: 'board:state',
  CardCreated: 'card:created',
  CardUpdated: 'card:updated',
  CardMoved: 'card:moved',
  CardDeleted: 'card:deleted',
  CardRejected: 'card:rejected',
  CardTyping: 'card:typing',
  PresenceUpdate: 'presence:update',
  CursorMoved: 'cursor:moved',
} as const;

// ---------------------------------------------------------------------------
// Acknowledgements
// ---------------------------------------------------------------------------

export type ErrorReason = 'stale_version' | 'not_found' | 'forbidden' | 'invalid' | 'internal';

export interface AckError {
  ok: false;
  reason: ErrorReason;
  message: string;
}

/** Every request that changes state is acknowledged with its outcome. */
export type Ack<T extends object = Record<never, never>> = ({ ok: true } & T) | AckError;

// ---------------------------------------------------------------------------
// Client → server payloads
// ---------------------------------------------------------------------------

export interface BoardJoinPayload {
  boardId: string;
}

export interface CardCreatePayload {
  columnId: string;
  title: string;
}

export interface CardChanges {
  title?: string;
  description?: string;
}

export interface CardUpdatePayload {
  cardId: string;
  changes: CardChanges;
  version: number;
}

export interface CardMovePayload {
  cardId: string;
  toColumn: string;
  /** Zero-based index in the target column, not counting the moved card itself. */
  position: number;
  version: number;
}

export interface CardDeletePayload {
  cardId: string;
  version: number;
}

export interface CardTypingPayload {
  cardId: string;
  typing: boolean;
}

export interface CursorMovePayload {
  x: number;
  y: number;
}

// ---------------------------------------------------------------------------
// Server → client payloads
// ---------------------------------------------------------------------------

export interface CardMutation {
  card: Card;
  activity: Activity;
}

export interface CardDeletion {
  cardId: string;
  activity: Activity;
}

export interface CardRejection {
  cardId: string;
  reason: ErrorReason;
  /** The server's current version of the card, or null if it no longer exists. */
  current: Card | null;
}

export interface CardTyping {
  cardId: string;
  userId: string;
  typing: boolean;
}

export interface PresenceUpdate {
  users: UserSummary[];
}

export interface CursorMoved {
  userId: string;
  x: number;
  y: number;
}

// ---------------------------------------------------------------------------
// Typed Socket.IO event maps
// ---------------------------------------------------------------------------

export interface ClientToServerEvents {
  [ClientEvent.BoardJoin]: (payload: BoardJoinPayload, ack: (res: Ack) => void) => void;
  [ClientEvent.CardCreate]: (
    payload: CardCreatePayload,
    ack: (res: Ack<CardMutation>) => void,
  ) => void;
  [ClientEvent.CardUpdate]: (
    payload: CardUpdatePayload,
    ack: (res: Ack<CardMutation>) => void,
  ) => void;
  [ClientEvent.CardMove]: (payload: CardMovePayload, ack: (res: Ack<CardMutation>) => void) => void;
  [ClientEvent.CardDelete]: (
    payload: CardDeletePayload,
    ack: (res: Ack<CardDeletion>) => void,
  ) => void;
  [ClientEvent.CardTyping]: (payload: CardTypingPayload) => void;
  [ClientEvent.CursorMove]: (payload: CursorMovePayload) => void;
}

export interface ServerToClientEvents {
  [ServerEvent.BoardState]: (snapshot: BoardSnapshot) => void;
  [ServerEvent.CardCreated]: (mutation: CardMutation) => void;
  [ServerEvent.CardUpdated]: (mutation: CardMutation) => void;
  [ServerEvent.CardMoved]: (mutation: CardMutation) => void;
  [ServerEvent.CardDeleted]: (deletion: CardDeletion) => void;
  [ServerEvent.CardRejected]: (rejection: CardRejection) => void;
  [ServerEvent.CardTyping]: (typing: CardTyping) => void;
  [ServerEvent.PresenceUpdate]: (presence: PresenceUpdate) => void;
  [ServerEvent.CursorMoved]: (cursor: CursorMoved) => void;
}
