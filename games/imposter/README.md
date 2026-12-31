# Imposter

A real-time multiplayer social deduction party game built with Vue 3 + Socket.IO + TypeScript.

Players take turns giving short clues about a secret word in a shared random order. Zero or one
player is the **Imposter** (`infiltrator` in the code), who does not know the word and must bluff.
Multiple imposters are intentionally not supported. After all
clues are in, players discuss, vote for a suspect, and a caught Imposter gets one
last chance to guess the secret word and steal the round.

Imposter runs only through the platform party flow. The platform launches the match and the
game uses `autoJoinRoom` plus `resumePlayer` for join and reconnect behavior.

## Quick reference

- **Players:** 3–16
- **Match length:** first to 5 points (host can choose 3–15)
- **Scoring:** every civilian earns 1 point when the Imposter is caught and misses the word (or
  there was none); the Imposter earns 2 points for staying uncaught or guessing the word. A tie
  at the top of the vote does not catch anyone
- **Modes:** _Classic_ (the Imposter sees no word) or _Undercover_ (the Imposter gets a similar
  word from `server/data/pairs.<en|de>.csv` and is not told who they are).
- **Idle players:** the host can skip a clue turn, close the vote from one vote on, or skip the guess.
- **Guessing:** case, articles, umlaut spelling and one typo in longer words are forgiven.
- **Repeats:** a party does not get the same word again until all were played.
- **Words:** any player can add words in the lobby. They are kept in a shared library, see
  `IMPOSTER_PERSIST_WORDS` and `IMPOSTER_WORDS_DIR` in
  [docs/deployment.md](../../docs/deployment.md#optional-game-flags)
- **Socket namespace:** `/g/imposter`

## Development

Run from the workspace root:

```bash
pnpm dev        # start platform (server + client)
pnpm test       # run all unit tests
pnpm test:e2e   # run Playwright e2e tests (starts server automatically)
pnpm typecheck  # TypeScript check
pnpm lint       # ESLint
```

## Project Docs

- Architecture: `docs/architecture.md`
- Socket.IO API: `docs/api.md`
