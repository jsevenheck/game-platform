---
title: Stop the dev server before running the browser tests
author: Claude
date: 2026-12-25
branch: claude/wizardly-keller-s0m0sf
cost: { minutes: 8, tokens: 130391 }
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

## Tried and ruled out
Running both at once: the test run aborts with only "Process from config.webServer was not able to start", because the client server's error output is ignored. The API server starts fine on its own, so it is not the cause.

## Watch out
The real cause only shows when the client server is started by hand: Vite refuses a second dev process for the same project. Vite offers a flag to bypass that check; it was not tried here.

In the code: `playwright.config.ts` (ports 3100/5273, `stderr: 'ignore'`), `pnpm dev`, `pnpm -C apps/platform dev:client --port 5273 --strictPort`, Vite 8.4.1 `--bypass-lock`.
