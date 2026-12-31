# Kritzelagent Architecture

Kritzelagent is a drop-in game module. The platform owns party membership and
launching; the game owns only its authoritative room state after the platform
has authorized a socket.

## State machine

```text
lobby ──► drawing ──► voting ──► agentGuess ──► reveal ──► drawing
                                  │                         └─► ended
                                  └───────────────(agent not caught)─► reveal
```

- **`lobby`** — authorized players join; the synchronized platform host starts.
- **`drawing`** — category is public, private assignments carry the topic/role,
  and only the server-selected active player may submit a stroke.
- **`voting`** — the shared canvas is public; connected eligible players vote.
- **`agentGuess`** — only a caught agent can submit a topic guess.
- **`reveal`** — the server publishes the role, topic, votes, outcome, and score delta.
- **`ended`** — final scores remain available to the platform adapter.

## Server modules

| Module                         | Responsibility                                        |
| ------------------------------ | ----------------------------------------------------- |
| `models/player.ts`             | player creation, resume tokens, socket index          |
| `models/room.ts`               | in-memory room store, room lookup, cleanup            |
| `managers/roundManager.ts`     | authoritative phases, turn order, quorum, mutations   |
| `managers/broadcastManager.ts` | sanitized public view and private assignment delivery |
| `managers/scoreManager.ts`     | pure vote-leader and score calculation                |
| `utils/topicLibrary.ts`        | CSV parsing, caching, fallback, unseen topics first   |
| `socketHandlers.ts`            | authorization, host gating, metrics, lifecycle logs   |

All public serialization passes through `broadcastManager`. Secret topic and
agent identity are never placed in a pre-reveal `RoomView`.

## Ownership and reconnects

The platform party authorizes `(gameId, matchKey, playerId, joinToken)` before
the game room is created or changed. The first player is created with the
platform player ID, avoiding a fresh-ID mismatch on reconnect. A resume binds a
new socket to the existing authorized player, disconnects the superseded
transport, and restores the private assignment through the new socket.

Disconnecting players are marked unavailable and their socket index is removed.
If they are not back within ten seconds, their pending drawing slots are
skipped. Round membership is frozen in `drawingOrder` at round start: reconnects
restore only remaining scheduled slots, never make-up turns. Exhausting both
passes always enters voting, even when skipped slots left a participant below
two accepted strokes. Round-start absentees spectate until the next reset; they
receive no private assignment, cannot vote or be targeted, and receive no artist
score delta. `PlayerView` exposes `participating` so the UI uses the same
eligibility policy. Voting waits only for round participants who are connected
or dropped less than ten seconds ago; disconnected participants remain valid
vote targets. With fewer than two available participants, no additional legal
ballot exists (self-votes are forbidden), so voting resolves immediately using
any votes already cast; no synthetic vote is added. This is checked both after
disconnects and when drawing enters voting. A caught agent who stays
disconnected during `agentGuess` is treated as a missed guess. When all game
sockets disconnect, a 30-minute cleanup timer is scheduled.

## Skipping and repeats

The host event `skipWaiting` carries phase, round and drawing turn, so a late click cannot
hit the next step. In `drawing` it forfeits the current slot, in `voting` it needs
`MIN_VOTES_TO_SKIP` (1) vote and resolves with the votes cast, in `agentGuess` it counts as
a miss. `seenTopicIds` comes from the platform's `createPartyMemory()`; a replay in the same
party prefers topics it has not shown yet.

## Drawing validation

Clients send normalized points rather than SVG or image data. The pure
`normalizeStroke` helper rejects malformed arrays, non-finite coordinates,
out-of-range coordinates, and strokes above the 80-point limit. This keeps the
wire payload bounded and makes the canvas transport independent of rendering.
The canvas deduplicates rounded coordinates and uses bounded, largest-deviation
segment subdivision for longer gestures before submission. It preserves both
endpoints and meaningful excursions even for closed loops and stationary tails,
unlike raw-event-index sampling. Every raw point is validated before reduction;
the server still rejects arrays over 80 points. Local buffer compaction at 4096
points uses the same geometry-aware helper with a 2048-point budget. The canvas
silently ignores taps/degenerate strokes. Pointer capture is
tracked per gesture; canceled, superseded, and non-active pointer input cannot
submit a stroke. Local gesture memory is also bounded.

Each round shuffles connected player IDs with Fisher–Yates; the resulting order
is reused for both drawing passes. The active player sees a localized modal
turn notice with focus trapping and Escape dismissal. Its acknowledgement is
keyed by round and drawing turn, so pending updates do not reopen it, while the
next own turn and reconnect/remount show the notice again.
