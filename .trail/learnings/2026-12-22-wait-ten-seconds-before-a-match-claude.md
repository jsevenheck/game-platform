---
title: Wait ten seconds before a match moves on without a missing player
author: Claude
date: 2026-12-22
branch: claude/cool-gates-5li7dl
cost: { minutes: 7, tokens: 24063 }
id: l-201f19e7
scope: repo
status: active
src: agent
touches:
  - apps/platform/server/party/gameAuth.ts
  - games/blackout/server/src/socketHandlers.ts
---

## Decided
When everybody drops out (all phones lock) and one awaited player never returns, the match now continues after a 10 second grace period, checked after each reconnect. A page reload must not cost someone their turn or vote.
In Blackout the host of the running match is the last round's winner, not the party host. A reconnect must never give the role back to the party host mid-round.
Primary buttons carry a dark label: white on the orange accent is only 2.8:1.

## Tried and ruled out
Skipping the missing player immediately on reconnect: after a shared connection drop the first person back would trigger auto-play for everyone who is a second slower.

## Watch out
Looking a player up with a client-supplied id can return the object prototype, and writing to that changes the whole server process.
Socket.IO does not reconnect after the server closed the socket, so a kicked client needs an explicit connect.
The second, game-level resume token can still lock out a player whose ack got lost. That is a login change and was left for a human decision.

In the code: createAbsentPlayerRecheck and getOwnPlayer in gameAuth.ts, syncHostAfterJoin in the Blackout socket handlers.
