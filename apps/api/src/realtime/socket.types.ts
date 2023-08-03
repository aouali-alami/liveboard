import type { ClientToServerEvents, ServerToClientEvents } from '@liveboard/shared';
import type { Server, Socket } from 'socket.io';
import type { AuthUser } from '../auth/auth.types';

/** Per-connection state. Lives on `socket.data`, which the Redis adapter shares across instances. */
export interface SocketData {
  user: AuthUser;
  /** The board this connection has joined. A connection is on one board at a time. */
  boardId?: string;
  /** The card this connection is currently editing, so it can be cleared on disconnect. */
  typingCardId?: string;
}

type ServerSideEvents = Record<string, never>;

export type BoardServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  ServerSideEvents,
  SocketData
>;
export type BoardSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  ServerSideEvents,
  SocketData
>;

export const boardRoom = (boardId: string): string => `board:${boardId}`;
