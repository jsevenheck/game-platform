# Flip 7 — Architecture

## State machine

```
         autoJoinRoom (host)
              │
         ┌────▼────┐
         │  lobby  │◄──────────────────────────────────── playAgain (host)
         └────┬────┘
              │ startGame (host, ≥3 players)
              │
         ┌────▼─────┐        roundEndReason set,
         │ playing  │────── no winner yet ──► roundEnd ──────┐
         └────┬─────┘                                         │
              │                                          (after 4 s)
              │ roundEndReason set,                           │
              │ one clear winner                         ┌────▼────┐
              └──────────────────────────────────────────► playing │
                                                          └─────────┘
              │ (alternate path: clear winner)
         ┌────▼────┐
         │  ended  │
         └─────────┘
```

## Round lifecycle

1. `startRound` uses a freshly shuffled 94-card deck for the first round, then carries the remaining draw pile and discard bookkeeping into later rounds. It resets all `RoundPlayer` states to `active` and sets the turn order starting from the dealer position (rotates each round; host acts first in round 1).
2. Turn loop: active player emits `hit` or `stay`.
   - **hit** → `playerHit` draws the top card:
     - `number` → `applyNumberCard` (duplicate = bust / second-chance save; 7th unique = Flip 7)
     - `modifierAdd` → accumulate flat bonus, advance turn
     - `modifierX2` → set `hasX2`, advance turn
     - `action` → `openPendingAction`; auto-resolves when only one eligible target
   - **stay** → `playerStay` sets status `stayed`, advance turn
3. Pending action: drawer calls `chooseActionTarget`. Server validates and resolves:
   - All implemented action cards may target any `active` player, including the drawer.
   - If the drawer is the only active player left, the action auto-resolves on that player.
   - `freeze` → target status = `stayed`
   - `flipThree` → target gets 3 forced draws (they emit `hit` for each); current turn switches to target, then play continues after the player who drew the card
   - `secondChance` → target gains the bust-protection token (or advances if already held)
4. Round ends when:
   - All players are `stayed` or `busted` (`roundEndReason = 'allDone'`)
   - A player collects 7 unique number cards (`roundEndReason = 'flip7'`) → instant end + Flip 7 bonus
5. `finalizeRound` computes per-player round scores and adds to `totalScore`. Winner check runs via `computeWinners`:
   - 0 players ≥ target → `roundEnd` phase for 4 s, then new round
   - 1 player at the top ≥ target → `ended`
   - 2+ players tied at top ≥ target → extra round (return empty from `computeWinners`)

## Score formula

```
score = (sum of numberCards × (hasX2 ? 2 : 1)) + sum(modifierAdds) + (isFlip7Trigger ? 15 : 0)
```

- Busted players always score **0** regardless of held cards.
- `x2` doubles the **number sum only**; flat modifiers and the Flip 7 bonus are added after.
- The Flip 7 bonus (15 pts) goes only to the triggering player.
- `targetScore` defaults to **200** (official rules). The host can change it in the lobby via `setTargetScore` (100–500, step 50); it is locked once the game starts.

## Deck management

- `buildDeck()` produces 94 cards (79 numbers, 5 flat modifiers, 1 ×2, 9 action cards).
- `draw(round)` pops from the back of `deck[]`. If empty, `reshuffleFromDiscard` shuffles only eligible discarded cards back into `deck`; cards currently in front of players, including busted players' cards, remain outside the draw pile. Deferred action cards are settled into discard on bust or Flip 7.

## Broadcasting / privacy

`broadcastRoom(nsp, room)` iterates connected players and emits `roomUpdate` to each.
`toRoomView` strips:

- `deck` and `discard` arrays → replaced with `deckSize` / `discardSize` integers
- `resumeToken` on every `Player` → never appears in any view

All player face-up cards (`numberCards`, `modifierAdds`, `hasX2`) are public — the rules require them to be visible.

## Reconnection

`autoJoinRoom` handles reconnect by matching on stable `playerId` from socket auth or request body. The platform `joinToken` authenticates every join, including a rejoin; the previous socket of that player is disconnected.

On disconnect, the host role is transferred to the next connected player. If all players disconnect, a 30-minute idle cleanup timer is scheduled.

A round waits at most 10 seconds for a disconnected player, so a page reload does not cost them their turn. After that `autoPlayDisconnectedPlayers` (in `roundManager.ts`) stays for a disconnected current player (or keeps drawing while they owe Flip Three draws or still have an empty hand) and resolves a disconnected drawer's pending Freeze / Flip Three on themselves (a passed-on Second Chance goes to the first eligible player). It runs after every round mutation and when the grace period ends, and does nothing while nobody is connected.

## Logging

All lifecycle events (room create, join, resume, start, round end, match end, cleanup) are emitted via `createComponentLogger('game-server', { gameId: 'flip7' })`. Sensitive fields (`resumeToken`, `inviteCode`) are never logged.

## Metrics

Two Prometheus gauges track flip7 activity:

- `platform_match_active{game_id="flip7"}` — active room count
- `platform_room_players_connected{game_id="flip7"}` — connected player count

Both are collected via `getRoomSnapshot()` in `apps/platform/server/metrics/collectors.ts`.
