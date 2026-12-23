---
title: "In Bluff Quiz, writing the real answer is accepted and pays points instead of being refused"
author: Claude
date: 2026-12-23
branch: claude/dazzling-planck-v070ic
cost: { minutes: 32, tokens: 541920 }
id: l-15f97d17
scope: repo
status: active
src: agent
touches:
  - package.json
  - games/bluff-quiz/e2e/game.spec.ts
  - games/bluff-quiz/README.md
  - games/bluff-quiz/docs/api.md
  - games/bluff-quiz/docs/architecture.md
  - games/herd-mentality/server/src/socketHandlers.ts
---

## Decided
A player who writes the real answer as their bluff gets three points and skips the vote. The match never says "that is the real answer, try another one".
Real answers and bluffs go through the same clean-up (articles, quotes, final punctuation) and are shown in capitals, so that form does not give the real answer away.
Questions already played stay out of a rematch in the same party until the supply runs out.

## Tried and ruled out
Refusing the real answer, as similar games do: with unlimited tries a player could guess until the refusal confirms the answer.
Trivia with disputed or weak evidence was dropped, because a wrong "real answer" ruins the round.

## Watch out
A player who knew the answer counts as done as soon as voting starts, so others can tell that they knew it, but not which answer it is. This was accepted.
The English and German question files must hold the same question on the same line.

In the code: `submitBluff` and `settleRoom` in `games/bluff-quiz/server/src/managers/roundManager.ts`, `formatAnswer` in `games/bluff-quiz/core/src/rules.ts`, ids from line numbers in `questionLibrary.ts`.
