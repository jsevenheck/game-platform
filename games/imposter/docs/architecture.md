# Imposter - Architecture

## High-level Overview

The project is split into shared contracts, an authoritative Socket.IO game server, and a
platform-launched Vue 3 client.

```text
core
  -> shared types, events, constants

server
  -> authoritative room state, timers, transitions, sanitization

ui-vue
  -> rendering, local session storage, socket event emission
```

The UI and the rules say "imposter"; the code and this document call the same role "infiltrator".

Design goals:

- one authoritative room state on the server
- shared contracts between client and server
- explicit phase transitions
- per-player sanitized room views
- platform-owned room entry and reconnect flow

## Shared Core (`core/src`)

- `types.ts`
  Room, Player, RoomView, RoundResult, phase types
- `events.ts`
  typed Socket.IO event contracts
- `constants.ts`
  gameplay limits and default values

## Server Architecture (`server/src`)

### Models

- `models/room.ts`
  in-memory room registry, room cleanup timers, `sessionId -> roomCode` map for platform joins
- `models/player.ts`
  player factory and `socketId -> { roomCode, playerId }` auth index

### Managers

- `managers/gameManager.ts`
  round setup, clue turn order, voting, reveal, scoring, resets
- `managers/broadcastManager.ts`
  converts internal `Room` state into per-player `RoomView`

### Utilities

- `utils/helpers.ts`
  shared helpers, including crypto-backed random shuffling
- `utils/wordLibrary.ts`
  lazy-loads `words.<en|de>.txt` and appends custom words
- `utils/pairLibrary.ts`
  loads the similar word pairs of the undercover mode

### Socket Handlers

`handlers/socketHandlers.ts` binds the `/g/imposter` namespace.

Responsibilities:

- validate `autoJoinRoom` / `resumePlayer`
- verify socket ownership for authenticated events
- validate inputs and permissions
- call manager functions for state transitions
- manage discussion / guess timers
- handle owner-host transfer, leave, reconnect, and lobby kick flows
- broadcast sanitized state through `broadcastRoom`

## Room Identity Model

Each room keeps both:

- `ownerId`
  the player who first created the match room for the platform session
- `hostId`
  the player currently holding host controls

Behavior:

- owner starts as host
- if host disconnects, host transfers to another connected player
- `autoJoinRoom` (including a rejoin) takes the host from the platform party
- `resumePlayer` by the owner, or another player dropping while the owner is connected, returns host
  control to the owner

## Reconnect / Leave Behavior

The client stores:

- `playerId`
- `roomCode`
- `resumeToken`
- `name`

in local storage for reconnect support.

The platform provides `sessionId`, `playerId`, and `playerName`.
The client emits `autoJoinRoom`, and the server resolves the room through the in-memory
`sessionId -> roomCode` map. The platform `joinToken` authenticates every
join, including a rejoin; the game's own `resumeToken` is only checked by `resumePlayer`.

Reconnect paths:

- `autoJoinRoom`
  joins the platform match room for the current `sessionId`
- `resumePlayer`
  resumes the exact session using the stored `resumeToken`

Leave behavior:

- in `lobby` or `ended`, the player is removed from the room
- in an active round, the player becomes disconnected so they can reclaim the same slot later

## Vue Client

`App.vue` is platform-only. Before room state exists it renders a connection state; after that it
switches between lobby, description, discussion, voting, reveal, and ended views.

## Phase State Machine

```mermaid
stateDiagram-v2
  [*] --> lobby
  lobby --> description : startGame

  description --> discussion : all clue turns completed
  discussion --> voting : timer expires
  voting --> reveal : all votes submitted or skipVoting
  voting --> ended : target score reached

  reveal --> description : nextRound
  reveal --> ended : endGame or target score reached
  reveal --> lobby : restartGame

  ended --> lobby : restartGame
```

## Round Flow

### Round Start

When a round starts:

1. a secret word is selected: from the room's word library in classic mode, or a pair in undercover
   mode, where one half becomes `secretWord` and the other `decoyWord`. Words the party has already
   played come last (`createPartyMemory()`)
2. infiltrators are selected randomly from connected players
3. a shared random `descriptionOrder` is generated
4. `currentDescriberId` is set to the first player in that order

### Description Phase

- clues are entered sequentially, not simultaneously
- every player sees the same shared clue order
- host can skip the active clue turn
- players who stay disconnected for 10 seconds are auto-skipped; a quick reload keeps the turn

### Discussion Phase

- server-owned timer
- default 90 seconds
- configurable in lobby
- transitions automatically to voting

### Voting Phase

- one vote per player; a voter who stays disconnected for 10 seconds is no longer waited for
- the host can close the vote from one vote on (`skipVoting`)
- every round participant can be voted for, including disconnected ones
- self-votes rejected
- votes remain hidden until reveal starts; before that only who has voted is visible

### Reveal Phase

- if infiltrators were caught, they get one final word guess
- while waiting for that guess, the secret word stays hidden
- host may skip the guess; it is skipped automatically once the caught player has been gone for 10 seconds
- after resolution, reveal shows the round result

### Match End

Scores persist across rounds until a player reaches `targetScore`.
At that point the game moves to `ended`.

## Server-owned Timers

| Timer         | Runtime                    | E2E    | Trigger                       | Result          |
| ------------- | -------------------------- | ------ | ----------------------------- | --------------- |
| Discussion    | configurable, default 90 s | 2 s    | all clues done                | enters `voting` |
| Guess timeout | 30 s                       | 3 s    | waiting for infiltrator guess | auto-skip guess |
| Room cleanup  | 30 min                     | 30 min | no connected players          | deletes room    |

`E2E_TESTS=1` only shortens timing-related constants. It does not disable randomness.

## Word Library

The global word list is stored at:

- `words.<en|de>.txt` in `IMPOSTER_WORDS_DIR`, or `server/data/` without that variable

Behavior:

- loaded lazily on first use
- copied into each room as `room.wordLibrary`
- `server/data/pairs.<en|de>.csv` holds the similar word pairs of the Undercover mode, one pair per line
- the stored list is merged with the bundled words on load, so words added in an update also reach existing volumes
- custom lobby words are appended to the global file when writable, unless `IMPOSTER_PERSIST_WORDS=false`
- an empty `IMPOSTER_WORDS_DIR` starts with the bundled list; if no file can be read, the built-in
  `DEFAULT_WORD_LIBRARY` (German) or `DEFAULT_WORD_LIBRARY_EN` is used
- capped at `WORD_LIBRARY_MAX_SIZE` (2000) player-submitted entries (bundled words don't count) — once at capacity, new submissions are dropped rather than appended, so the library (and the file behind it) can't grow unbounded
- `submitWord` is rate-limited per socket (5 / 10 s) and words containing control characters are rejected, so one line in the words file is always one word

## Per-player Sanitization

All client-visible room state is produced by `broadcastManager`.

Rules:

- never expose `resumeToken` or `socketId`
- civilians see the current word. Infiltrators see none in classic mode and the similar word in
  undercover mode; before the reveal nothing in the view tells them apart there
- `decoyWord` is sent only together with `secretWord`, after the guess
- `infiltratorIds` stay hidden until `reveal` or `ended`
- `secretWord` stays hidden while `waitingForGuess` is true
- descriptions are shared live once the round is in progress
- votes remain hidden until `reveal` or `ended`

## Lobby Controls

Host-only lobby controls currently include:

- configure infiltrator count (`0`–`MAX_INFILTRATOR_COUNT`, currently `0` or `1` —
  see the `configureLobby` notes in `docs/api.md` for why more than one
  infiltrator isn't currently winnable for the civilian team)
- choose the mode (`classic` or `undercover`)
- configure discussion timer
- configure target score
- start game
- kick another player from the lobby

Any player may submit a custom word to the library.
