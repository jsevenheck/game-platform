# Imposter - Socket.IO API

Namespace: `/g/imposter`

Imposter is platform-only. Players enter through the platform match flow and the server uses
`autoJoinRoom` plus `resumePlayer` for create/join/reconnect behavior.

## Authentication

The server maintains a `socketId -> { roomCode, playerId }` index.

All authenticated game actions verify that:

- the socket is registered for `data.roomCode`
- the socket is registered for `data.playerId`

If that mapping does not match, the event is rejected with:

```ts
{ ok: false, error: 'Unauthorized' }
```

The unauthenticated entry points are:

- `autoJoinRoom`
- `resumePlayer`

## Client -> Server Events

All callback responses follow one of these shapes:

- success: `{ ok: true, ... }`
- error: `{ ok: false, error: string }`

### Session

#### `autoJoinRoom`

> **Authorization:** The server validates `joinToken` against the active platform party member via `authorizePartyJoin` from `apps/platform/server/party/gameAuth.ts`. Host identity is derived from `party.hostPlayerId`, not from the client-supplied `isHost` flag.

Platform-driven join flow. The server maps `sessionId -> roomCode` and reuses the stable platform
`playerId` when reconnecting the same player.

```ts
autoJoinRoom(
  data: {
    sessionId: string;
    playerId: string;
    name: string;
    isHost?: boolean;
    joinToken?: string;
    resumeToken?: string;
  },
  cb
)
```

Success:

```ts
{
  ok: true;
  roomCode: string;
  playerId: string;
  resumeToken: string;
}
```

Notes:

- The name comes from the platform party (at most 20 characters); the `name` in the payload is ignored.
- `isHost` is an optional UI hint only; the server derives host status from the platform party.
- `resumeToken` is optional and not checked here; the platform `joinToken` authenticates every join, including a rejoin.

#### `resumePlayer`

Reconnects a stored session after reload or brief disconnect.

```ts
resumePlayer(data: { roomCode: string; playerId: string; resumeToken: string }, cb)
```

Success:

```ts
{
  ok: true;
}
```

#### `leaveRoom`

Leaves the current room.

```ts
leaveRoom(data: { roomCode: string; playerId: string }, cb)
```

Behavior:

- In `lobby` and `ended`, the player is removed from the room entirely.
- In an active round, the player becomes disconnected so they can reclaim the same slot later.

#### `requestState`

```ts
requestState(data: { roomCode: string; playerId: string })
```

Sends a fresh `roomState` to the requesting player only.

### Lobby

#### `configureLobby`

Host-only.

```ts
configureLobby(
  data: {
    roomCode: string;
    playerId: string;
    infiltratorCount: number;
    discussionDurationMs: number;
    targetScore: number;
    mode?: 'classic' | 'undercover'; // omitted = unchanged
  },
  cb
)
```

Notes:

- `undercover`: the imposter gets the similar word of a bundled pair as `yourWord`. Nothing in
  `roomState` tells them apart from the others before the reveal; `decoyWord` follows with the
  secret word. Words from the shared library are not used in this mode.
- `infiltratorCount` may be `0` for paranoia mode, otherwise capped at
  `MAX_INFILTRATOR_COUNT` (currently `1`). Vote resolution can only ever
  mark one player per round as "caught," with no mechanism to accumulate
  catches across rounds — configuring more than one infiltrator would make
  a civilian win permanently unreachable, so the server rejects it.
- `discussionDurationMs`: 30,000–180,000 in steps of 15,000.
- `targetScore`: 3–15; the match ends when a player reaches it.

#### `submitWord`

Any player can add a word to the shared global library.

```ts
submitWord(data: { roomCode: string; playerId: string; word: string }, cb)
```

Lobby only, 1–40 characters, no control characters or duplicates, at most 5 requests per 10 seconds
and socket. New words are appended to `words.<en|de>.txt` in `IMPOSTER_WORDS_DIR` (default:
`server/data/`); with `IMPOSTER_PERSIST_WORDS=false` they stay in memory only.

#### `kickPlayer`

Host-only and lobby-only.

```ts
kickPlayer(
  data: { roomCode: string; playerId: string; targetId: string },
  cb
)
```

Notes:

- The host cannot kick themselves.
- The kicked player receives a `kicked` event and is removed from the active game session.

#### `startGame`

Host-only.

```ts
startGame(data: { roomCode: string; playerId: string }, cb)
```

Requirements:

- at least 3 connected players
- `infiltratorCount < connectedPlayerCount`
- `infiltratorCount <= MAX_INFILTRATOR_COUNT` (currently `1`; see `configureLobby` notes above)

### Description Phase

#### `submitDescription`

Players enter clues one at a time in the shared `descriptionOrder`.

```ts
submitDescription(
  data: { roomCode: string; playerId: string; description: string },
  cb
)
```

Rules:

- only the current `currentDescriberId` may submit
- max clue length is 30 characters
- once all connected turns are completed or skipped, the server transitions to `discussion`
- rate-limited to 20 requests/second per socket; a call beyond that returns `{ ok: false, error: 'Too many requests — slow down' }` (shared with `submitVote`)

#### `skipDescriptionTurn`

Host-only.

```ts
skipDescriptionTurn(data: { roomCode: string; playerId: string }, cb)
```

Behavior:

- marks the active clue as skipped
- advances to the next turn
- if it was the last turn, starts `discussion`

### Discussion Phase

The discussion timer is server-owned.

- default: 90 seconds
- E2E mode: 2 seconds
- actual duration is configurable in lobby via `discussionDurationMs`

When the timer expires, the server transitions to `voting`.

### Voting Phase

#### `submitVote`

```ts
submitVote(
  data: { roomCode: string; playerId: string; targetId: string },
  cb
)
```

Rules:

- self-votes are rejected
- one vote per player; every round participant can be voted for, including disconnected ones
- votes are resolved automatically once everyone has voted; a voter who has been disconnected for
  ten seconds is no longer waited for
- rate-limited to 20 requests/second per socket (shared with `submitDescription`)

#### `skipVoting`

Host-only: `skipVoting(data: { roomCode; playerId; round }, cb)`. Closes the vote without players who
have not voted yet. Needs at least one vote; `round` must be the current round.

### Reveal Phase

#### `guessWord`

Only caught infiltrators may guess.

```ts
guessWord(data: { roomCode: string; playerId: string; guess: string }, cb)
```

If all infiltrators were caught, a correct guess still gives the round to the infiltrators.
Case, articles, umlaut spelling and one typo in longer words are forgiven.

#### `skipGuess`

Host-only.

```ts
skipGuess(data: { roomCode: string; playerId: string }, cb)
```

Also fires automatically after the server timeout:

- normal runtime: 30 seconds
- E2E mode: 3 seconds

#### `nextRound`

Host-only.

```ts
nextRound(data: { roomCode: string; playerId: string }, cb)
```

Starts a fresh round without resetting scores.

#### `endGame`

Host-only.

```ts
endGame(data: { roomCode: string; playerId: string }, cb)
```

Moves directly to the final scoreboard (`ended`).

#### `restartGame`

Host-only.

```ts
restartGame(data: { roomCode: string; playerId: string }, cb)
```

Resets scores and returns to `lobby`.

## Server -> Client Events

### `roomState`

```ts
roomState(room: RoomView)
```

Per-player sanitized room view broadcast after every state change.

Important fields:

- `mode`
- `discussionDurationMs`
- `targetScore`
- `descriptionOrder`
- `currentDescriberId`
- `submittedDescriptionIds`
- `submittedVoteIds`
- `waitingForGuess`

Sanitization rules:

- `resumeToken` and `socketId` are never sent to clients
- `yourWord` is `null` for infiltrators in classic mode until the final reveal/ended state; in
  undercover mode it is their similar word
- `secretWord` and `decoyWord` are hidden while the game is still waiting for the infiltrator guess
- `infiltratorIds` are hidden until `reveal` or `ended`
- `descriptions` are visible from the description phase onward
- `votes` stay hidden until `reveal` or `ended`

### `kicked`

```ts
kicked(reason: string)
```

Sent only to a player removed from the lobby by the host.

## Error Handling

Common error strings include:

- `'Unauthorized'`
- `'Room not found'`
- `'Player not found'`
- `'Invalid resume token'` (`resumePlayer` only)
- `'Name already taken'`
- `'Game already started'`
- `'Only host can configure'`
- `'Only host can skip clue turns'`
- `'Only host can skip waiting'`
- `'The game has already moved on'`
- `'At least 1 player must have voted first'`
- `'Only host can kick players'`
- `'Can only kick players in the lobby'`
- `'Host cannot kick themselves'`
- `'Waiting for <name> to enter a clue'`
- `'Already submitted a description'`
- `'Already voted'`
- `'Cannot vote for yourself'`
- `'Only caught infiltrators can guess'`
