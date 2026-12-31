# Flip 7 — Socket.IO API

Namespace: `/g/flip7`

## Client → Server events

### `autoJoinRoom(data, cb)`

Creates or rejoins a Flip 7 room for the given session.

> **Authorization:** The server validates `joinToken` against the active platform party member via `authorizePartyJoin` from `apps/platform/server/party/gameAuth.ts`. Host identity is derived from `party.hostPlayerId`, not from the client-supplied `isHost` flag.

**Request:**

```ts
{
  sessionId: string;       // Platform matchKey — unique per match
  name: string;            // Player display name
  playerId?: string;       // Stable platform player ID (omit on first join)
  isHost?: boolean;        // UI hint only; server derives host from party state
  joinToken?: string;      // Platform resume token — validated against the active party member
  resumeToken?: string;    // Optional, not checked; joinToken authenticates rejoins too
}
```

**Response (`cb`):**

```ts
{ ok: true;  roomCode: string; playerId: string; resumeToken: string }
| { ok: false; error: string }
```

Error strings:

- `'Missing session info'` — sessionId or name is blank
- `'Name already taken'` — another player in the lobby has the same name
- `'Game already started'` — trying to join a room mid-game

---

### `startGame(data, cb)`

Host only. Requires ≥ 3 connected players.

```ts
// request
{ roomCode: string }

// response
{ ok: true } | { ok: false; error: string }
```

---

### `setTargetScore(data, cb)`

Host only, lobby only. Sets the score a player must reach to end the game (default 200).

```ts
// request
{ roomCode: string; targetScore: number } // multiple of 50, 100–500

// response
{ ok: true } | { ok: false; error: string }
```

Errors: `'Invalid request'`, `'Room not found'`, `'Only host can change the target score'`, `'Cannot change target score in phase …'`, `'Target score must be a multiple of 50 between 100 and 500'`.

---

### `hit(data)`

Current-turn player draws a card. Ignored unless it is your turn, no `pendingAction` is open, and you are `active`.

```ts
{
  roomCode: string;
}
```

Also used to draw a forced card during a Flip Three (when `flipThreeRemaining > 0` and it is your turn).

---

### `stay(data)`

Current-turn player banks their cards and passes. Ignored if `flipThreeRemaining > 0`.

```ts
{
  roomCode: string;
}
```

---

### `chooseActionTarget(data)`

Resolves a pending action card. Must be the drawer (`pendingAction.drawerId === you`).
Freeze and Flip Three may target any active player, including the drawer. Second Chance only asks for a target when the drawer already holds one; then every other active player without one is eligible.

```ts
{
  roomCode: string;
  targetPlayerId: string;
}
```

`targetPlayerId` must be in `pendingAction.eligibleTargets`.

---

`hit`, `stay`, and `chooseActionTarget` share a per-socket rate limit (20 requests/second) — a call beyond that is silently ignored, the same as any other rejected call for these events (no acknowledgement either way).

---

### `skipWaiting(data, cb)`

Host only. Acts for a connected but idle player. The player on turn stays; with an empty hand they
draw one card. An open Freeze or Flip Three hits the drawer, a passed-on Second Chance goes to the
first eligible player, and all forced draws are taken.

```ts
// request
{ roomCode: string; turnKey: string } // turnKey from currentRound

// response
{ ok: true } | { ok: false; error: string }
```

Errors: `'Invalid request'`, `'Room not found'`, `'Only host can skip waiting'`, `'The game has already moved on'` (the step named by `turnKey` is over).

---

### `playAgain(data)`

Host only. Phase `ended` only. Resets the room to `lobby` with zeroed scores.

```ts
{
  roomCode: string;
}
```

---

### `requestState(data)`

Resync: re-emits `roomUpdate` to the requesting socket only.

```ts
{
  roomCode: string;
}
```

---

## Server → Client events

### `roomUpdate(view: RoomView)`

Broadcast to all connected players after every state change. Shape:

```ts
interface RoomView {
  code: string;
  ownerId: string | null;
  phase: 'lobby' | 'playing' | 'roundEnd' | 'ended';
  players: PlayerView[]; // all players, ordered by join time
  targetScore: number; // 200 by default; host can change it in the lobby (100–500, step 50)
  currentRound: RoundView | null;
  roundHistory: RoundHistoryEntry[];
  winnerIds: string[];
}

interface PlayerView {
  id: string;
  name: string;
  totalScore: number;
  connected: boolean;
  isHost: boolean;
}

interface RoundView {
  roundNumber: number;
  phase: 'initialDeal' | 'playing';
  currentTurnPlayerId: string | null;
  turnKey: string; // names the current step, for skipWaiting
  deckSize: number; // draw pile card count (order NOT revealed)
  discardSize: number; // discard pile count
  players: RoundPlayerView[];
  pendingAction: PendingActionView | null;
  roundEndReason: 'allDone' | 'flip7' | null;
  flip7PlayerId: string | null;
}

interface RoundPlayerView {
  playerId: string;
  status: 'active' | 'stayed' | 'busted';
  numberCards: number[]; // face-up — public to all players
  modifierAdds: number[];
  hasX2: boolean;
  hasSecondChance: boolean;
  flipThreeRemaining: number;
  lastDrawnCard: Card | null; // lets the client reveal the card before a bust or save
}

interface PendingActionView {
  drawerId: string;
  action: 'freeze' | 'flipThree' | 'secondChance';
  eligibleTargets: string[];
}

interface RoundHistoryEntry {
  roundNumber: number;
  scores: Record<string, number>; // earned this round
  flip7PlayerId: string | null;
}
```

### `actionResolved(event)`

Sent to all connected players when an action card takes effect, including automatic choices.

```ts
{
  drawerId: string;
  action: 'freeze' | 'flipThree' | 'secondChance';
  targetId: string;
}
```

---

**Privacy:** `deck` and `discard` arrays are stripped — only `deckSize`/`discardSize` are sent.
`resumeToken` is never included in any broadcast.
