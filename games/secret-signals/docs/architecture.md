# Secret Signals Architecture

## Overview

Secret Signals is split into shared contracts, an authoritative Socket.IO server, and a
platform-launched Vue 3 client:

```text
core
  -> server
  -> ui-vue
```

Core design rules:

- the server owns the authoritative room state
- handlers stay thin and delegate gameplay logic to managers
- every client receives a per-player sanitized `RoomView`
- game flow moves through explicit room and turn phases
- gameplay scales from 2 to 4 teams on the same 5x5 board
- assassin resolution is configurable per room: `instant-loss` or `elimination`
- room entry is always platform-owned

## Shared core (`core/src`)

- `types.ts`: room, player, card, team, signal, log, and view models
- `events.ts`: typed Socket.IO event contracts
- `constants.ts`: board size, team colors, card distribution helpers, assassin modes, and
  validation limits

## Server (`server/src`)

### Models

- `models/room.ts`: in-memory room storage, `sessionId -> roomCode` mapping, and cleanup scheduling
- `models/player.ts`: player creation and socket-to-player lookup

### Managers

- `managers/boardManager.ts`: creates the 5x5 board and per-team card distribution
- `managers/turnManager.ts`: signal submission, guess outcomes, assassin handling, turn rotation,
  and win checks
- `managers/phaseManager.ts`: transitions between `lobby`, `playing`, and `ended`
- `managers/broadcastManager.ts`: room projection and per-player sanitization
- `data/words.de.ts` and `data/words.en.ts`: locale-specific board word banks (800 German, 537 English words); `data/words.ts` selects the list for the match content language

### Socket handlers

`handlers/socketHandlers.ts` binds the `/g/secret-signals` namespace.

Handler responsibilities:

- validate `autoJoinRoom` / `resumePlayer`
- enforce host-only, self-service lobby, and role-based actions
- call managers for state transitions
- broadcast sanitized room state after each mutation

## Client (`ui-vue/src`)

### Store

`stores/game.ts` keeps local session data and the latest `RoomView`, then derives:

- current player and team
- host, Director, and Agent permissions
- whether the local player can signal, guess, or end the turn
- minimum players required for the configured team count
- local session persistence for resume after reload

### Components

- `Lobby.vue`: room view and host controls
- `TeamSetup.vue`: host-managed match settings plus self-service team and role assignment
- `GamePlay.vue`: board-first active game, selected-card reveal action, and expandable rosters/history/host controls
- `TeamRosterPanel.vue`: players and roles of one team
- `GameBoard.vue` and `CardCell.vue`: board rendering, shared card focus marker, and guesses
- `SignalInput.vue`: Director clue entry
- `TurnIndicator.vue`: current-team instruction and remaining-card scoreboard
- `GameLog.vue`: completed turn history
- `GameOver.vue`: winner state, multi-winner endings, and replay action

### Socket layer

`composables/useSocket.ts` creates the typed Socket.IO connection to the Secret Signals namespace.
`App.vue` is platform-only: it auto-joins the match room, restores stored sessions with
`resumePlayer`, and keeps the local session in sync with the platform-launched game lifecycle.

If a player disconnects during an active match, they reclaim the same slot through
`autoJoinRoom` (platform `joinToken`) or `resumePlayer` (stored `resumeToken`).

### UI action and privacy boundaries

`App.vue` uses `lib/pendingAction.ts` to own one in-flight action. A successful ACK
or action-specific authoritative `RoomView` evidence settles that action and
invalidates its generation. Team/role and settings require the requested value;
marks require the current player's requested mark (or absence of own marks for
clear); signal requires its trimmed, uppercased word (matching server normalization),
number and guessing phase; reveal requires the
requested card to become revealed. Start/restart require the corresponding room
phase transition; end/skip require a turn transition, completed log entry or match
end. Unrelated presence/settings/other-player marks do not unlock pending work.
A lost ACK after confirmed state cannot cause an eight-second false timeout or
block the next action. Only unresolved work times out; no mutation is retried.

Timeout, completion, disconnect and unmount invalidate action ownership and cancel
its timer, so late ACKs cannot settle a newer action. Disconnect gates controls
until the resumed authoritative state arrives. Join/resume callbacks also carry a
connection generation, preventing a stale callback from restoring a replaced
session after disconnect/unmount. Rejections appear in a localized alert. `SignalInput` retains the clue draft until a successful phase
change unmounts the form, so a server-rejected board word can be corrected.

`CardCell` derives visible ownership only for a Director or a revealed card.
It uses that same authorized type for color, assassin/reveal indicators and the
accessible name. Visible color-name captions are intentionally absent. Agents
receive neutral paper tiles until a reveal. `GamePlay` permits the reveal action
only for an unrevealed selected card bearing the current player's server-confirmed
mark. A turn/phase change clears the local selection.

The game uses a scoped system UI font, a teal table surface and paper cards.
Rosters, completed history and host skip controls are native expandable details;
they do not displace the board on phones. There is no fixed action overlay that
can cover the final row. The board always keeps five
columns; long words wrap instead of being truncated. Text on team colours is always dark ink
(`lib/teamTheme.ts`). The game is inspired by Codenames but must not copy its artwork or branding.

## State model

Room phases:

- `lobby`
- `playing`
- `ended`

Turn phases inside `playing`:

- `giving-signal`
- `guessing`

Typical flow:

1. The platform launches a match and all players auto-join the same room via `sessionId`.
2. Players enter the lobby, the host sets match options, and each player chooses their own team and
   role.
3. `startGame` validates connected players, rotates the opening team, and creates a new board plus
   team targets.
4. The active Director gives a signal.
5. The active Agents can mark multiple candidate cards for the whole room, then confirm a reveal
   with the explicit Reveal Card action for a selected own mark. Marking never reveals a card.
6. The active Agents reveal cards until they stop, miss, or exhaust the guess allowance.
7. The host can also force-skip a stalled turn, including the Director thinking phase.
8. Play rotates to the next active non-eliminated team.
9. The game ends when a team finds all of its target cards, only one team remains, or the assassin
   resolves the room immediately in `instant-loss` mode.

Important room state fields:

- `teamCount`: current active team count
- `turnOrder`: active team colors in play order
- `assassinPenaltyMode`: assassin resolution mode
- `winnerTeam`: first winner for convenience
- `winningTeams`: complete winner set for multi-team instant-loss endings
- `focusedCards`: shared per-player card markers during guessing

## Per-player sanitization

`broadcastManager` enforces visibility rules:

- internal player fields are stripped from all outgoing state
- Directors can see full card ownership during play
- Agents only see card ownership after reveal
- the full board is revealed for everyone once the match ends

## Platform Runtime

The game server module registers on `/g/secret-signals` via the platform game registry.
The platform (`apps/platform/`) owns party creation, joining, game launch, replay, and return to
lobby. Secret Signals only manages the in-match room state for the active platform session.
