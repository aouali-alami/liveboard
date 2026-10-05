# LiveBoard — Real-Time Collaborative Kanban

> A Kanban board where every change appears instantly for everyone in the room. Drag a card, and your teammates see it move — with live presence, cursors and conflict-safe updates over WebSockets.

![CI](https://github.com/alamiouali/liveboard/actions/workflows/ci.yml/badge.svg)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io)
![Redis](https://img.shields.io/badge/Redis-pub%2Fsub-DC382D?logo=redis&logoColor=white)

[![LiveBoard demo: a card is dragged across the board while a teammate edits another](docs/media/liveboard-promo.gif)](docs/media/liveboard-promo.mp4)

<sub>Click the preview for the full-resolution video.</sub>

---

## Features

- **Real-time sync** — create, edit, move and delete cards; every client updates instantly
- **Presence** — see who's on the board, with avatars and live cursors
- **Typing indicators** — "Anna is editing this card…"
- **Optimistic UI** — changes apply immediately and roll back if the server rejects them
- **Conflict handling** — version numbers per card; stale updates are rejected and re-synced
- **Rooms** — each board is its own WebSocket room, open to its members only
- **Reconnect & catch-up** — after a lost connection, the client resyncs the board and fetches the events it missed
- **Horizontal scaling** — Redis adapter lets multiple API instances share events
- **Activity log** — every change stored and shown in a timeline

## Architecture

```mermaid
flowchart LR
    subgraph Clients
      A[Browser A]
      B[Browser B]
    end
    A <-->|Socket.IO| API1[NestJS Gateway<br/>instance 1]
    B <-->|Socket.IO| API2[NestJS Gateway<br/>instance 2]
    API1 <--> R[(Redis<br/>pub/sub)]
    API2 <--> R
    API1 --> DB[(PostgreSQL)]
    API2 --> DB
```

### Event flow for moving a card

1. Client moves card → UI updates optimistically → emits `card:move { cardId, toColumn, position, version }`
2. Gateway checks the payload and that the sender has joined the board (the JWT was verified on the socket handshake, membership on `board:join`)
3. The move is saved in PostgreSQL in one transaction together with its activity entry, guarded by `WHERE version = ?`; `version` is incremented
4. The sender gets the updated card in the acknowledgement; everyone else in the board room gets `card:moved` (across instances via Redis)
5. If the version was stale, nothing is written and the sender receives `card:rejected` with the current card, replacing its optimistic state

### Design decisions

- **Per-card versions, fractional ranks.** A card's position is a fractional rank, so a move rewrites exactly one row and never conflicts with its neighbours. If two neighbours ever run out of room between them, the column is re-ranked and a fresh snapshot is broadcast.
- **Acknowledge the sender, broadcast to the rest.** The sender learns the outcome of its own request from the Socket.IO acknowledgement; other clients learn of the change from the broadcast. No client has to recognise its own echo.
- **Versions only move forward on the client.** A server copy of a card is applied unless local state is already newer, which keeps two quick local moves from flickering when the first acknowledgement arrives.
- **Presence is derived, not stored.** The list of people on a board is the set of sockets in its room (`fetchSockets()`, which spans instances through the Redis adapter), so it cannot drift after a crash.
- **Join, then snapshot.** A socket joins the room before the snapshot is read and the client buffers broadcasts until the snapshot arrives, so no change can fall between the two.
- **WebSocket transport only.** Without HTTP long-polling there is no need for sticky sessions when the API is scaled out.
- **One shared protocol package.** Event names and payload types live in `packages/shared` and type both the gateway and the client's socket.

## WebSocket events

Requests that change state are acknowledged with `{ ok: true, … }` or `{ ok: false, reason, message }`.

| Direction       | Event             | Payload                                                        |
| --------------- | ----------------- | -------------------------------------------------------------- |
| client → server | `board:join`      | `{ boardId }`                                                  |
| client → server | `card:create`     | `{ columnId, title }`                                          |
| client → server | `card:move`       | `{ cardId, toColumn, position, version }` (`position` = index) |
| client → server | `card:update`     | `{ cardId, changes, version }`                                 |
| client → server | `card:delete`     | `{ cardId, version }`                                          |
| client → server | `card:typing`     | `{ cardId, typing }`                                           |
| client → server | `cursor:move`     | `{ x, y }` (throttled, volatile)                               |
| server → client | `board:state`     | full board snapshot on join                                    |
| server → client | `card:created`    | `{ card, activity }`                                           |
| server → client | `card:updated`    | `{ card, activity }`                                           |
| server → client | `card:moved`      | `{ card, activity }`                                           |
| server → client | `card:deleted`    | `{ cardId, activity }`                                         |
| server → client | `card:rejected`   | `{ cardId, reason, current }`                                  |
| server → client | `card:typing`     | `{ cardId, userId, typing }`                                   |
| server → client | `cursor:moved`    | `{ userId, x, y }`                                             |
| server → client | `presence:update` | `{ users }` — everyone on the board                            |

The full typed contract is in [`packages/shared/src/events.ts`](./packages/shared/src/events.ts). The REST endpoints (auth, boards, members, activity) are documented in Swagger at `/docs`.

## Tech stack

| Layer    | Tools                                                   |
| -------- | ------------------------------------------------------- |
| Backend  | NestJS WebSocket Gateway, Socket.IO, Prisma, PostgreSQL |
| Scaling  | Redis + `@socket.io/redis-adapter`                      |
| Frontend | React, Vite, TypeScript, Zustand, dnd-kit, Tailwind     |
| Auth     | JWT (REST login, token verified on socket handshake)    |
| DevOps   | Docker Compose, GitHub Actions                          |

## Project structure

```
apps/
  api/                NestJS API
    prisma/           schema and migrations
    src/auth/         register, login, JWT guard
    src/boards/       boards, membership, snapshots, activity (REST)
    src/cards/        versioned card writes — the conflict logic lives here
    src/realtime/     Socket.IO gateway, Redis adapter, error filter
    test/             socket e2e tests
  web/                React client
    src/features/board/   store, pure state transitions, socket session
    src/components/       board, cards, cursors, presence, activity
packages/
  shared/             event protocol, domain types, ranking — used by both apps
```

## Getting started

```bash
git clone https://github.com/aouali-alami/liveboard.git
cd liveboard
cp .env.example .env
docker compose up --build
```

- App: `http://localhost:5173`
- API + Swagger: `http://localhost:3000/docs`
- Demo users: `anna@liveboard.dev` and `ben@liveboard.dev` (password `demo1234`) — log in with each in a separate window (use a private window for the second one, since the session is stored per browser profile)

### Try horizontal scaling

```bash
docker compose up --build --scale api=2
```

Clients connected to different instances still see each other's changes via Redis.

### Local development

Requires Node.js 20+ and a PostgreSQL database. Redis is optional: leave `REDIS_URL` empty in `.env` to run a single instance without it.

```bash
docker compose up -d postgres redis   # or point DATABASE_URL at your own PostgreSQL
npm install
npm run db:deploy                     # apply migrations
npm run db:seed                       # demo users and board
npm run dev                           # API on :3000, web on :5173
```

## Testing

```bash
npm run test         # unit tests (services, version conflict logic, client state)
npm run test:e2e     # socket e2e tests with two simulated clients (needs DATABASE_URL)
npm run lint
npm run typecheck
```

## What I learned

- Designing an event protocol that stays consistent under concurrent edits
- Optimistic updates with rollback in React without flicker
- Authenticating WebSocket connections and scoping them to rooms
- Scaling stateful connections across instances with Redis pub/sub

## Roadmap

- [ ] Offline mode with queued changes
- [ ] Card comments with @mentions
- [ ] CRDT-based rich text in card descriptions (Yjs)

## License

[MIT](./LICENSE)

---

Built by [Alami](https://ouali-alami.tech) · [LinkedIn](https://www.linkedin.com/in/abdessamad-ouali-alami-5b30a9382)
