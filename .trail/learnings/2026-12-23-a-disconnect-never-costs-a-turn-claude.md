---
title: "A disconnect never costs a turn or vote before ten seconds, and dropping out does not protect the hidden player"
author: Claude
date: 2026-12-23
branch: claude/zen-cray-2y4st2
cost: { minutes: 20, tokens: 800209 }
id: l-2f1d28f3
scope: repo
status: active
src: agent
touches:
  - apps/platform/server/party/gameAuth.ts
---

## Decided
In every turn- or vote-based game a player counts as gone only after ten seconds, even when others are still connected. Before, only the "everyone dropped" case had that grace and a quick reload lost the turn in four games.
A disconnected participant can still be voted for, because otherwise the hidden player escapes by closing the tab.
When Herd Mentality runs out of questions, the most cows without the Pink Cow win and ties are shared. The original has no round limit, so this is our own rule.
Scout with two players uses the official variant: three tokens each, you keep the turn after scouting, no combined scout and show.

## Tried and ruled out
Skipping at once on disconnect: locked phones and reloads are normal at a party and cost real turns.

## Watch out
Scheduling the recheck only after a rejoin is not enough; it must also be scheduled on each disconnect, or the match hangs.
Tests that drop a player must let the ten seconds pass before expecting the match to move on.

In the code: `markPlayerDisconnected`, `markPlayerConnected`, `isPlayerAbsent`, `createAbsentPlayerRecheck` in `apps/platform/server/party/gameAuth.ts`.
