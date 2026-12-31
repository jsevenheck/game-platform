---
title: Live drawing steps must survive a burst and name the stroke they belong to
author: Claude
date: 2026-12-29
branch: claude/keen-edison-k5s0sw
cost: { minutes: 120, tokens: 2093648 }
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
The lobby's QR code comes from a small encoder of our own, limited to short links. An invite link always fits, and the full QR standard is not needed for it.
When the host continues without missing players, that step stays closed even if one of them returns. A plain disconnect still reopens it.
Words bundled with a new release are merged into a word store that an older release created, because that store lives on a volume and would otherwise never grow.
In undercover mode the server never tells the imposter that they are the imposter before the vote is resolved; both views differ only in the word.
The host may act for a connected but idle player. In Flip 7 the player stays and keeps their points; in Scout they take one card (with two players they show if they can, because taking a card does not end the turn there). The user approved these defaults. The button appears only after 15 seconds without progress: it sits where the host's own buttons were, and an immediate one would be hit by a double tap or rush people.

In the code: `SkipIdleTurn.vue` on the client, `skipWaiting` and `getTurnKey` in both games' managers. The turn key comes from the server view and makes late clicks harmless.
In the tier list game the group's opinion is the middle placement and includes the player's own list. When the middle falls between two tiers, both count as a hit, so an even number of players is not treated worse.
In the timeline game all events of one match lie at least two years apart, because sources often differ by a year. A tapped but unconfirmed gap still counts when time runs out, so nobody loses points for forgetting the second tap.

In the code: `MIN_YEARS_APART` in `games/zeitstrahl/core/src/constants.ts`, `core/src/rules.ts` in `games/tierlist`.

## Tried and ruled out
A limit per second (40/s): fine in normal play, but a three second stall lost strokes or joined them to the wrong one.
Judging it with OpenCV's reader: it failed on 10 of 318 correct codes, which looked like an encoder bug. The Python package segno also produces a different matrix for most texts, so it is no reference either.
Reopening the step on every return: the host's decision was undone by a phone that reconnected a second later.
Letting players submit words for undercover: a single word has no similar partner.
A counter raised on every room update as the turn key: rejected actions also trigger an update, so any player could keep invalidating the host's click. The key is derived from the state instead.

## Watch out
Letter hints get fixed times when drawing starts. Deriving them from the deadline hid letters again after the clock was extended for returning players.

In the code: `drawRateLimit` in `games/pinselblitz/server/src/socketHandlers.ts`, `applyBoardOp` in `core/src/board.ts`, `drawStep` in `ui-vue/src/App.vue`. To reproduce a stall, pause the server process (`kill -STOP`, then `-CONT`) while drawing.
Check changes against the Python packages qrcode (same mask, module by module) and zxing-cpp (reading back). Both agreed on all 318 test texts.
A link longer than 106 bytes gives no code; the button is then hidden.
In the code: apps/platform/src/composables/qrCode.ts, __tests__/qrCode.test.ts.
Number questions must not ask for years, because every number gets thousands separators.

In the code: `waitingSkipped` in Estimate and Herd Mentality, `loadFromFile` in Imposter's `wordLibrary.ts`, `broadcastManager.ts`, `numbers.<locale>.csv` in Bluff Quiz.
If the host skipped everybody in Scout with three or five players forever, cards circulate and the round never ends. That is accepted, since the host plays too.
The browser tests fail while a dev server runs because Vite allows one dev process per project, whatever the port. The same happens the other way round right after a test run.
In the timeline and tier list content files the line number is the id: both languages must keep the same entry on the same line.
