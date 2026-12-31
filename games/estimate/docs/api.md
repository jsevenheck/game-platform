# Estimate Socket API

Namespace: `/g/estimate`

All client events use Socket.IO acknowledgements. Successful acknowledgement payloads always
include `ok: true`; rejected actions return `{ ok: false, error: string }`.

## Client → server events

### `autoJoinRoom`

> **Authorization:** The server validates `joinToken` against the active platform party
> member via `authorizePartyJoin` from `apps/platform/server/party/gameAuth.ts`. Host
> identity is derived from `party.hostPlayerId`, not from the client-supplied `isHost` flag.

Creates, joins, or resumes the room associated with the platform `sessionId`.
`playerId` and `joinToken` may be supplied in the event payload or the Socket.IO handshake;
the server always validates them against the active party.

Payload:

```ts
{
  sessionId: string;
  playerId?: string;
  joinToken?: string;
  resumeToken?: string;
}
```

Success response:

```ts
{
  ok: true;
  roomCode: string;
  playerId: string;
  resumeToken: string;
}
```

Error response (`{ ok: false, error: string }`) on:

- `'Not authorized for this match'` — missing / wrong `joinToken`, or `playerId` is not a
  party member of the active match
- `'Name already taken'` — another player already uses this name in the room
- `'Game already started'` — new joiner tries to enter after the game has begun
- `'Room is full'` — `room.players.length >= MAX_PLAYERS`

### `startGame`

Host-only. Starts the first round. The room must be in `lobby` and have at least
`MIN_PLAYERS` (2) connected players.

Payload:

```ts
{
  roomCode: string;
}
```

Response: `{ ok: true } | { ok: false, error: string }`. Errors:

- `'Only host can start'`
- `'Game already started'` (room is not in lobby)
- `'Need at least 2 connected players to start, have …'`

### `setTotalRounds`

Host-only, lobby only. Sets how many rounds the match lasts (default 5). The upper bound is
`min(MAX_TOTAL_ROUNDS, questions in the library for the match language)`.

Payload:

```ts
{
  roomCode: string;
  totalRounds: number;
}
```

Response: `{ ok: true } | { ok: false, error: string }`. Errors:

- `'Invalid request'` (missing / non-numeric `totalRounds`)
- `'Only host can change rounds'`
- `'Cannot change rounds in phase …'`
- `'Rounds must be a whole number between 1 and …'`

### `setScoring`

Host-only, lobby only. `closest` (default) gives the closest guess 1 point, `podium` gives the
three closest guesses 3, 2 and 1 point. Tied players share the better place and use up the next.

Payload:

```ts
{
  roomCode: string;
  scoring: 'closest' | 'podium';
}
```

Errors: `'Invalid scoring'`, `'Only host can change scoring'`, `'Cannot change settings in phase …'`

### `syncAuthority`

Refreshes the game-room host state from the active platform party. The client
uses this after a platform host transfer; the server re-authorizes the bound
player and broadcasts the resulting authoritative `RoomView`.

Payload:

```ts
{
  roomCode: string;
}
```

Response: `{ ok: true } | { ok: false, error: string }`.

### `submitGuess`

Records or replaces the player's guess for the current round.

Payload:

```ts
{
  roomCode: string;
  playerId?: string; // optional; the server uses the socket binding when omitted
  guess: number;     // finite, |guess| <= GUESS_VALUE_LIMIT (1e9)
}
```

Response: `{ ok: true } | { ok: false, error: string }`. Errors:

- `'Invalid guess'` — NaN, Infinity, or out-of-range
- `'Not in room'` — socket is not bound to any player in the room
- `'Cannot submit guess in phase …'` — room is not in `guessing`

### `skipWaiting`

Host-only, in `guessing`. Closes the round without the players who have not guessed yet, so a
connected but idle player cannot block it. `round` must be the current round (a late click after
the game moved on is rejected), and at least one guess must be in. A player who returns after the
skip does not reopen the round.

Payload:

```ts
{
  roomCode: string;
  round: number;
}
```

Errors: `'Only host can skip waiting'`, `'The game has already moved on'`,
`'At least 1 player must have guessed first'`

### `revealSolution`

Host-only. Reveals the solution for the current round. The room must be in
`allSubmitted`; a second reveal is rejected because the room is already in
`reveal`.

Payload:

```ts
{
  roomCode: string;
}
```

Response: `{ ok: true } | { ok: false, error: string }`. Errors:

- `'Only host can reveal'`
- `'Cannot reveal in phase …'`

### `nextRound`

Host-only. Advances to the next round. Finishes the game (`ended`) once
`currentRound >= totalRounds`. The room must be in `reveal`.

Payload:

```ts
{
  roomCode: string;
}
```

Response: `{ ok: true } | { ok: false, error: string }`. Errors:

- `'Only host can advance'`
- `'Cannot advance in phase …'`

### `restartGame`

Host-only. Resets the room back to lobby (scores cleared, new questions drawn). Allowed in
`reveal` (early restart) or `ended`.

Payload:

```ts
{
  roomCode: string;
}
```

Response: `{ ok: true } | { ok: false, error: string }`. Errors:

- `'Only host can restart'`
- `'Cannot restart in phase …'`

## Server → client events

### `roomUpdate`

Sent after every state transition. The payload is a sanitized public view. During `guessing`,
`guesses` is empty and `displayRange` is `null`; only `PlayerView.hasSubmitted` is public.
All guesses and their derived range become public in `allSubmitted`. The solution remains
`null` until `reveal`.

```ts
interface DisplayRange {
  lo: number;
  hi: number;
}

interface Question {
  id: string;
  text: string; // answer is never included in RoomView
}

interface GuessEntry {
  playerId: string;
  guess: number;
}

interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  hasSubmitted: boolean;
}

interface ScoreEntry {
  playerId: string;
  name: string;
  points: number;
}

interface WinnerEntry {
  playerId: string;
  name: string;
}

interface RoomView {
  roomCode: string;
  phase: 'lobby' | 'guessing' | 'allSubmitted' | 'reveal' | 'ended';
  currentRound: number;
  totalRounds: number;
  players: PlayerView[];
  guesses: GuessEntry[];
  scores: ScoreEntry[];
  winners: WinnerEntry[];
  scoring: 'closest' | 'podium';
  roundPoints: Record<string, number>; // empty until the solution is out
  question: Question | null;
  solution: number | null;
  displayRange: DisplayRange | null;
}
```

### `phaseChange`

Sent alongside `roomUpdate` on every transition. The platform adapter subscribes to this
and shows its replay overlay once `phase === 'ended'`.

```ts
{
  phase: 'lobby' | 'guessing' | 'allSubmitted' | 'reveal' | 'ended';
}
```

### `error`

Reserved for errors outside an acknowledgement. The server currently never sends it; all
errors flow back via the ack callback.

```ts
{
  message: string;
}
```

## Operational notes

- Lifecycle logs cover room creation, join/resume, settings, start, submit, reveal, next, restart,
  and cleanup. Logs must never include resume tokens, `joinToken` values, or names paired
  with playerIds beyond the platform-party identification.
- The server emits `phaseChange` alongside every `roomUpdate`; the platform adapter uses
  the `ended` phase to show its replay / return-to-party overlay.
- The CSV question library is read on first use and then cached. Restart the server to
  pick up changes to `games/estimate/server/data/questions.<locale>.csv`.
- If every game socket disconnects, the room remains resumable for 30 minutes and is then
  removed automatically unless a player reconnects first.
