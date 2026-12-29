---
title: Live drawing steps must survive a burst and name the stroke they belong to
author: Claude
date: 2026-12-29
branch: claude/keen-edison-k5s0sw
cost: { minutes: 46, tokens: 736015 }
id: l-9382c606
scope: repo
status: active
src: agent
touches:
  - ".github/workflows/ci.yml"
  - CLAUDE.md
  - Dockerfile
  - README.md
  - apps/platform/__tests__/gameContracts.test.ts
  - apps/platform/__tests__/gameReconnect.test.ts
  - apps/platform/__tests__/i18nParity.test.ts
  - apps/platform/__tests__/metrics.test.ts
  - apps/platform/e2e/home-library.spec.ts
  - apps/platform/env.d.ts
---

## Decided
A network stall of a few seconds delivers all buffered drawing steps at once. The rate limit therefore uses a long window, and every follow-up step names its stroke, so a lost first step can never extend an older stroke. While the drawer reloads the picture, new steps are refused, because the reload would drop them on the drawer's screen only.

## Tried and ruled out
A limit per second (40/s): fine in normal play, but a three second stall lost strokes or joined them to the wrong one.

## Watch out
Letter hints get fixed times when drawing starts. Deriving them from the deadline hid letters again after the clock was extended for returning players.

In the code: `drawRateLimit` in `games/pinselblitz/server/src/socketHandlers.ts`, `applyBoardOp` in `core/src/board.ts`, `drawStep` in `ui-vue/src/App.vue`. To reproduce a stall, pause the server process (`kill -STOP`, then `-CONT`) while drawing.
