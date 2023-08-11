import {
  ClientEvent,
  ServerEvent,
  type Ack,
  type Activity,
  type CardChanges,
  type CardMutation,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@liveboard/shared';
import { io, type Socket } from 'socket.io-client';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/auth';
import { toast } from '../../stores/toasts';
import { editLocally, isPendingCard, moveLocally, pendingCard } from './board-state';
import { useBoardStore } from './store';

/**
 * The live connection to one board: wires server events into the store and
 * exposes the actions the UI can take. Actions apply optimistically; the
 * server's acknowledgement confirms them, and `card:rejected` rolls them back.
 */

type BoardSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const CURSOR_INTERVAL_MS = 50;

let socket: BoardSocket | null = null;
let boardId: string | null = null;

/**
 * Between asking to join and receiving the snapshot, broadcasts may already
 * arrive. Applying them to the old state would lose them when the snapshot
 * replaces it, so they wait here and are replayed on top of the snapshot.
 */
let syncing = false;
let buffered: Array<() => void> = [];

const store = () => useBoardStore.getState();

function whenSynced(apply: () => void): void {
  if (syncing) buffered.push(apply);
  else apply();
}

function applyMutation({ card, activity }: CardMutation): void {
  store().applyServerCard(card);
  store().addActivity([activity]);
}

/** Opens the connection for a board. Returns the function that closes it. */
export function connectBoard(id: string): () => void {
  const connection: BoardSocket = io({
    auth: { token: useAuthStore.getState().token },
    // WebSocket only: no long-polling means no need for sticky sessions when the API is scaled out.
    transports: ['websocket'],
  });
  socket = connection;
  boardId = id;
  store().reset();

  connection.on('connect', join);
  connection.on('disconnect', () => {
    store().setStatus('offline');
    store().setPresence([]);
  });
  connection.on('connect_error', (error) => {
    if (error.message === 'unauthorized') useAuthStore.getState().signOut();
    else store().setStatus('offline');
  });

  connection.on(ServerEvent.BoardState, (snapshot) => {
    const { board, lastActivityId } = store();
    const resumed = board !== null;

    store().applySnapshot(snapshot);
    syncing = false;
    for (const apply of buffered.splice(0)) apply();

    void loadActivity(id, resumed ? lastActivityId : undefined);
  });

  connection.on(ServerEvent.CardCreated, (mutation) => whenSynced(() => applyMutation(mutation)));
  connection.on(ServerEvent.CardUpdated, (mutation) => whenSynced(() => applyMutation(mutation)));
  connection.on(ServerEvent.CardMoved, (mutation) => whenSynced(() => applyMutation(mutation)));
  connection.on(ServerEvent.CardDeleted, ({ cardId, activity }) =>
    whenSynced(() => {
      store().removeCard(cardId);
      store().addActivity([activity]);
    }),
  );
  connection.on(ServerEvent.CardRejected, ({ cardId, current }) =>
    whenSynced(() => {
      // The server refused our change: drop the optimistic state for its version.
      if (current) store().putCard(current);
      else store().removeCard(cardId);
    }),
  );

  connection.on(ServerEvent.PresenceUpdate, ({ users }) => store().setPresence(users));
  connection.on(ServerEvent.CursorMoved, ({ userId, x, y }) => store().setCursor(userId, { x, y }));
  connection.on(ServerEvent.CardTyping, ({ cardId, userId, typing }) =>
    store().setTyping(cardId, userId, typing),
  );

  return () => {
    connection.removeAllListeners();
    connection.disconnect();
    if (socket === connection) {
      socket = null;
      boardId = null;
    }
  };
}

/** Joins (or re-joins) the board; the server answers with a fresh snapshot. */
function join(): void {
  if (!socket || !boardId) return;
  syncing = true;
  buffered = [];
  store().setStatus('connecting');

  socket.emit(ClientEvent.BoardJoin, { boardId }, (ack) => {
    if (ack.ok) return;
    syncing = false;
    store().fail(
      ack.reason === 'forbidden'
        ? 'You are not a member of this board. Ask someone on it to add you.'
        : 'This board could not be opened.',
    );
  });
}

/** After the first snapshot, loads the timeline; after a reconnect, only what was missed. */
async function loadActivity(id: string, after?: number): Promise<void> {
  try {
    const query = after === undefined ? '' : `?after=${after}`;
    const entries = await api<Activity[]>(`/boards/${id}/activity${query}`);
    if (boardId !== id) return;

    store().addActivity(entries);
    if (after !== undefined && entries.length > 0) {
      const changes = entries.length === 1 ? '1 change' : `${entries.length} changes`;
      toast.info(`Back online. Caught up on ${changes} made while you were away.`);
    }
  } catch {
    toast.error('The activity timeline could not be loaded.');
  }
}

/** The socket, if changes can be sent right now. */
function ready(): BoardSocket | null {
  if (socket?.connected && !syncing) return socket;
  toast.error('You are offline. Changes can be made again once the board reconnects.');
  return null;
}

/** Handles the acknowledgement of a card change. */
function confirm<T extends object>(onSuccess: (result: { ok: true } & T) => void) {
  return (ack: Ack<T>): void => {
    if (ack.ok) return onSuccess(ack);
    toast.error(ack.message);
    // A rejected change is rolled back by `card:rejected`. Anything else left
    // local state unconfirmed, so fetch the truth again.
    if (ack.reason === 'internal' || ack.reason === 'forbidden') join();
  };
}

// --- actions ---------------------------------------------------------------

export function createCard(columnId: string, title: string): void {
  const connection = ready();
  if (!connection || !boardId) return;

  const placeholder = pendingCard(store().cards, boardId, columnId, title);
  store().putCard(placeholder);

  connection.emit(ClientEvent.CardCreate, { columnId, title }, (ack) => {
    store().removeCard(placeholder.id);
    confirm<CardMutation>(applyMutation)(ack);
  });
}

export function updateCard(cardId: string, changes: CardChanges, version: number): void {
  const connection = ready();
  if (!connection) return;

  store().setCards((cards) => editLocally(cards, cardId, changes));
  connection.emit(ClientEvent.CardUpdate, { cardId, changes, version }, confirm(applyMutation));
}

export function moveCard(cardId: string, toColumn: string, index: number): void {
  const card = store().cards[cardId];
  if (!card || isPendingCard(cardId)) return;
  const connection = ready();
  if (!connection) return;

  store().setCards((cards) => moveLocally(cards, cardId, toColumn, index));
  connection.emit(
    ClientEvent.CardMove,
    { cardId, toColumn, position: index, version: card.version },
    confirm(applyMutation),
  );
}

export function deleteCard(cardId: string, version: number): void {
  const connection = ready();
  if (!connection) return;

  store().removeCard(cardId);
  connection.emit(
    ClientEvent.CardDelete,
    { cardId, version },
    confirm(({ activity }) => store().addActivity([activity])),
  );
}

export function sendTyping(cardId: string, typing: boolean): void {
  if (socket?.connected) socket.emit(ClientEvent.CardTyping, { cardId, typing });
}

let lastCursorAt = 0;

/** Shares the pointer position, in board coordinates, at most every 50 ms. */
export function sendCursor(x: number, y: number): void {
  const now = performance.now();
  if (!socket?.connected || now - lastCursorAt < CURSOR_INTERVAL_MS) return;
  lastCursorAt = now;
  socket.volatile.emit(ClientEvent.CursorMove, { x: Math.round(x), y: Math.round(y) });
}
