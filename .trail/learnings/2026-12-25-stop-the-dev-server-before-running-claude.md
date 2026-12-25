---
title: Stop the dev server before running the browser tests
author: Claude
date: 2026-12-25
branch: claude/wizardly-keller-s0m0sf
cost: { minutes: 74, tokens: 1196767 }
id: l-a7adc882
scope: repo
status: active
src: agent
touches:
  - apps/platform/__tests__/inviteLink.test.ts
  - apps/platform/e2e/invite-link.spec.ts
  - apps/platform/src/components/InviteButton.vue
  - apps/platform/src/composables/inviteLink.ts
  - apps/platform/src/i18n/messages/de.ts
  - apps/platform/src/i18n/messages/en.ts
  - apps/platform/src/views/GameView.vue
  - apps/platform/src/views/HomeView.vue
  - apps/platform/src/views/PartyView.vue
  - playwright.config.ts
---

## Decided
Stop a running dev server before starting the end-to-end tests. The tests use their own ports, but that alone does not keep them apart from a dev server.
The host removes players in the party lobby only, and there is no ban: someone who knows the code can join again. "Play again!" is a wish that everyone sees; starting the new match stays with the host. The wishes live on the running match, so replay and return to lobby clear them without extra code.

## Tried and ruled out
Running both at once: the test run aborts with only "Process from config.webServer was not able to start", because the client server's error output is ignored. The API server starts fine on its own, so it is not the cause.
- Removing someone from a running match: no game can drop a single player safely, so it would end the match for everyone.
- Styling the shared rules button from the parent view: scoped styles do not reach it, because the component has several root nodes. It has variants instead.

## Watch out
The real cause only shows when the client server is started by hand: Vite refuses a second dev process for the same project. Vite offers a flag to bypass that check; it was not tried here.

In the code: `playwright.config.ts` (ports 3100/5273, `stderr: 'ignore'`), `pnpm dev`, `pnpm -C apps/platform dev:client --port 5273 --strictPort`, Vite 8.4.1 `--bypass-lock`.
- Player order inside a game is the order in which clients reached it, not host first. Tests must not expect a fixed order of names.
- A new Vite alias only works after restarting the dev client.

In the code: `kickMember` and `wantReplay` in `apps/platform/server/party/partyHandlers.ts`, `RulesButton.vue`, `ReplayWish.vue`.
