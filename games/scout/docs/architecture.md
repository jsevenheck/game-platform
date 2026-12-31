# Scout Architecture

## Phases

The room phase is `lobby`, `playing`, or `ended`. The hand choice is part of `playing` with
`setupComplete=false`: each player confirms keep or flip once, then the first turn starts.

## Server modules

| Module                         | Responsibility                                                          |
| ------------------------------ | ----------------------------------------------------------------------- |
| `managers/trickManager.ts`     | play validation, ladder comparison, scouting, round end and scoring     |
| `managers/broadcastManager.ts` | personalized room views                                                 |
| `models/room.ts`, `player.ts`  | in-memory room store, cleanup timers, player creation, socket index     |
| `socketHandlers.ts`            | authorization, host checks, disconnect grace period, metrics, lifecycle |

## Two-player rules

With two players there is no Scout & Show. Each player starts a round with three Scout tokens,
every scout costs one, and the scouting player stays on turn until they show. The round also ends when
the player on turn can neither show nor scout.

## Privacy

Room broadcasts are personalized: only the receiving player gets their own `row`, everyone else
sees `rowCount`. The cards on the table are public.

## Idle players

The host can play for a connected but idle player (`skipWaiting`, see `api.md`). The client offers it
after 15 seconds without progress (`SkipIdleTurn.vue`). `getTurnKey` names the step, so a late click
cannot hit the next player. The automatic turn is deliberately simple, not good play: if the host
skipped everybody all the time, cards could circulate without the round ending.

## Reconnects

A player who drops keeps their turn for ten seconds, so a page reload costs nothing. After that the
match moves on without them. When every socket is gone, the room is cleaned up after 30 minutes.
