# Kritzelagent Socket API

Namespace: `/g/kritzelagent`

All client actions use Socket.IO acknowledgements. Success is `{ ok: true }`;
rejections are `{ ok: false, error: string }`. Payloads are treated as
`unknown` at the handler boundary and validated before mutation.

## Client → server

### `autoJoinRoom`

```ts
{ sessionId: string; playerId?: string; joinToken?: string; resumeToken?: string }
```

The server authorizes the platform party member through
`apps/platform/server/party/gameAuth.ts`. The first room player uses the
platform-authoritative player ID. The same check covers rejoining
players; `resumeToken` is optional and not checked. The response is:

```ts
{
  ok: true;
  roomCode: string;
  playerId: string;
  resumeToken: string;
}
```

### `setTotalRounds`

```ts
{
  roomCode: string;
  totalRounds: number;
}
```

Host-only, lobby only. Sets the number of rounds (default 5). Allowed: a whole
number from 1 to `min(12, topics in the match language)`. Errors:
`Invalid request`, `Only host can change rounds`, `Cannot change rounds in phase …`,
`Rounds must be a whole number between 1 and …`.

### `startGame`

```ts
{
  roomCode: string;
}
```

Host-only. Requires at least five connected players.

### `submitStroke`

```ts
{ roomCode: string; points: StrokePoint[] }
```

The server derives the submitting player from the authorized socket binding;
any client-supplied identity is ignored. The sender must be the active drawing
player. The server accepts one normalized contiguous stroke of at most 80
finite points with coordinates in `[0, 1]`. Clients geometrically simplify long
gestures after validating all raw points and removing consecutive duplicates;
the server does not sample or relax the strict 80-point limit.

Rate-limited to 10 strokes/second per socket; a call beyond that returns
`{ ok: false, error: 'Too many strokes — slow down' }` without touching room
state.

### `submitVote`

```ts
{
  roomCode: string;
  targetPlayerId: string;
}
```

The server derives the voter from the socket binding. One vote per eligible
connected round participant is accepted; self-votes, non-participant voters,
and targets outside the round are rejected. The latter returns
`Player is not participating in this round`. Disconnected participants stay
valid targets.
Vote targets remain private until the vote quorum is complete. If fewer than two
round participants are available (connected, or gone for less than ten seconds),
no further legal vote is possible; voting resolves automatically from existing
ballots without inventing a self/spectator vote.

### `submitAgentGuess`

```ts
{
  roomCode: string;
  guess: string;
}
```

Only the caught agent may submit a non-empty topic guess during `agentGuess`.
Articles, hyphens, spaces and umlaut spelling do not matter, and topics of six or more letters
allow one typo (`topicMatchesGuess`, built on the shared `guessMatch.ts`).
The server normalizes case and diacritics for matching.

### `skipWaiting`

Host-only: `{ roomCode, phase, round, turn }`. Goes on without the player(s) the step waits for:
the active artist forfeits this stroke (`drawing`), missing votes do not count (`voting`, at least
one vote is needed), a missing agent guess counts as wrong (`agentGuess`). `phase`, `round` and
`turn` must match the room, otherwise the click came too late and is rejected.

### `nextRound`, `restartGame`, `syncAuthority`

Each takes `{ roomCode: string }`. `nextRound` and `restartGame` are host-only;
`syncAuthority` rechecks the active party and broadcasts the current sanitized
room view.

## Server → client

### `roomUpdate`

The public view contains players, accepted strokes, phase, category, vote
status, scores, each player's `participating` boolean (frozen round membership),
and reveal data only when the phase permits it. Before reveal,
`agentId`, `topic`, and vote targets are absent or redacted. `revealedAgentId`
and `revealedTopic` become available only in `reveal` or `ended`.

### `privateAssignment`

Sent only to the authorized player's socket:

```ts
{
  category: string;
  topic: string | null;
  isAgent: boolean;
}
```

Participating artists receive the topic; the agent receives `topic: null`.
A round-start absentee receives no assignment until participating next round.

### `phaseChange` and `error`

```ts
{
  phase: Phase;
}
{
  message: string;
}
```

`phaseChange` accompanies each public room update. `error` is reserved; the
server currently never sends it. Expected action errors are
returned through the acknowledgement; unexpected failures are logged without
secrets and returned as a generic error.

## Disconnect completion

When a player drops during drawing or voting, the server waits ten seconds for
them before it re-evaluates the round-participant quorum. Drawing slots of players
still gone by then are forfeited within the fixed two-pass schedule; resume does not replay them.
Drawing therefore completes on schedule exhaustion even with counts below two.
Round-start absentees spectate until next round, do not affect either quorum,
and cannot draw, vote, be voted for, receive a private assignment or earn artist
points for that round. A voting quorum therefore cannot remain
stuck behind a departed voter. Disconnected participants remain
valid vote targets. If the caught agent stays away for ten seconds during `agentGuess`,
the server records an incorrect guess and reveals the round.

## Security and operations

- Party authorization runs before room mutation and before every protected action.
- Host status is synchronized from the platform party, never trusted from a client prop.
- Metrics use bounded `namespace`, `game_id`, `event`, and `result` labels; player IDs, names, room codes, tokens, and raw payloads are not labels.
- Empty rooms are retained for 30 minutes for resume and then cleaned up.
