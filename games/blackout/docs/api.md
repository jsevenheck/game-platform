# Blackout Socket.IO API

Namespace: `/g/blackout`

Blackout is platform-only. Players do not create or join rooms directly; the platform launches a
match and each client enters through `autoJoinRoom`.

## Client -> Server Events

All callback responses follow:

- success: `{ ok: true, ... }`
- error: `{ ok: false, error: string }`

### Session and Room Lifecycle

#### `autoJoinRoom`

> **Authorization:** The server validates `joinToken` against the active platform party member via `authorizePartyJoin` from `apps/platform/server/party/gameAuth.ts`. Host identity is derived from `party.hostPlayerId`, not from the client-supplied `isHost` flag.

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

Response:

```ts
{
  ok: true;
  roomCode: string;
  playerId: string;
  resumeToken: string;
}
```

Notes:

- `sessionId` is the platform match key.
- `isHost` is an optional UI hint only; the server derives host status from the platform party.
- `resumeToken` is optional and not checked here; the platform `joinToken` authenticates every join, including a rejoin.
- `sessionId -> roomCode` mappings are in-memory and are cleaned up when a room is deleted.

#### `resumePlayer`

```ts
resumePlayer(data: { roomCode: string; playerId: string; resumeToken: string }, cb)
```

Response:

```ts
{
  ok: true;
}
```

#### `leaveRoom`

```ts
leaveRoom(data: { roomCode: string; playerId: string })
```

No callback.

### Host Config (Lobby)

#### `updateMaxRounds`

```ts
updateMaxRounds(data: { roomCode: string; playerId: string; delta: -1 | 1 })
```

No callback. Host only, lobby phase only. The server adds the step to its current value
(default 10, limited to 5–30), so quick clicks do not overwrite each other.

#### `updateRoomSettings`

```ts
updateRoomSettings(data: {
  roomCode: string;
  playerId: string;
  language: 'de' | 'en';
  excludedLetters: string[];
})
```

No callback. Host only, lobby phase only.

#### `startGame`

```ts
startGame(data: { roomCode: string; playerId: string }, cb)
```

Response:

```ts
{
  ok: true;
}
```

### Gameplay

#### `revealCategory`

```ts
revealCategory(data: { roomCode: string; playerId: string })
```

Host only. Reveals prompt to all players.

#### `rerollPrompt`

```ts
rerollPrompt(data: { roomCode: string; playerId: string })
```

Host only. Draws a new category/task (and letter if required by task). Can be used before or after
reveal; the new prompt is hidden from the players until the host reveals it again.

#### `selectWinner`

```ts
selectWinner(data: { roomCode: string; playerId: string; winnerId: string })
```

Host only. After reveal only. `winnerId` must be a connected, non-host player in the current room.

#### `skipRound`

```ts
skipRound(data: { roomCode: string; playerId: string })
```

Host or owner only. Finalizes round without winner.

### Meta

#### `restartGame`

```ts
restartGame(data: { roomCode: string; playerId: string })
```

Host only. Resets scores and returns room to lobby.

#### `requestState`

```ts
requestState(data: { roomCode: string; playerId: string })
```

Sends a `roomUpdate` to that specific player if valid.

## Server -> Client Events

### `roomUpdate`

```ts
roomUpdate(room: RoomView)
```

Per-player sanitized room state.

Important fields in current `RoomView`:

- `language: 'de' | 'en'`
- `excludedLetters: string[]`
- `currentRound.task`
- `currentRound.letter` (`string | null`)
- `usedCategoryIds: number[]` - IDs of categories used in completed rounds

Before reveal, non-host players receive:

- `currentRound.category = null`
- `currentRound.task = null`
- `currentRound.letter = null`

## Room Lifecycle

1. The platform launches a match and passes `matchKey` as `sessionId`.
2. Each player emits `autoJoinRoom` and is placed into the room mapped to that session.
3. Host can set rounds and room settings (`updateMaxRounds`, `updateRoomSettings`).
4. Host starts game (`startGame`).
5. Reload/reconnect uses `autoJoinRoom` with the platform `joinToken`.
6. Leave/disconnect updates player connectivity and host assignment.

## Gameplay Lifecycle

1. `startGame` creates the round and assigns the host as reader.
2. Host initially sees prompt: category + task + optional letter.
3. Host can optionally emit `rerollPrompt` before or after reveal.
4. Host emits `revealCategory`.
5. Players answer out loud.
6. Host emits `selectWinner`, or host/owner emits `skipRound`.
7. On `selectWinner`, winner gets a point and becomes the next host/reader.
8. Server finalizes round, updates scores, and transitions phase.
9. After `maxRounds`, phase transitions to `ended`.

## Error Handling

- Callback-based events return `{ ok: false, error }` on validation, permission, or state errors.
- Common error types:
  - room/player not found
  - invalid input
  - invalid resume token (`resumePlayer` only)
  - host-only or owner-or-host violations
  - wrong game phase for requested action

Example:

```ts
{ ok: false, error: 'Room not found' }
```
