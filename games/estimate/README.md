# Estimate

A real-time multiplayer estimation party game built with Vue 3 + Socket.IO + TypeScript.

Players see a question with a numeric answer ("In welchem Jahr fiel die Berliner Mauer?"),
submit a number as their guess, and once everyone has guessed, the host reveals the solution.
The player whose guess is **closest** to the actual answer (smallest absolute difference)
wins the round and gets +1 point. Ties are shared — every closest guesser gets +1.
With the optional podium scoring the three closest guesses get 3, 2 and 1 point.

The UI scales the guess-line automatically from the players' submitted values, so the host
never has to configure min/max per question. The game uses a CSV-based question library
that ships with the platform and is trivially extensible.

Estimate runs only through the platform party flow. The platform launches the match and the
game uses `autoJoinRoom` with the platform join token for join and reconnect behaviour.

## Quick reference

- **Min / max players:** 2 – 12
- **Rounds:** 5 by default; the host can choose 1–20 (at most the number of questions)
- **Scoring:** +1 per round for the closest guesser; ties share the +1. The host can choose podium
  scoring (3, 2 and 1 point) in the lobby
- **Idle players:** from one guess on, the host can go on without the missing ones
- **Repeats:** a party does not get the same question again until all were played
- **Question source:** `games/estimate/server/data/questions.<locale>.csv` (copied into the production server build)
- **Socket namespace:** `/g/estimate`

## Development

Run from the workspace root:

```bash
pnpm dev        # start platform (server + client)
pnpm test       # run all unit tests
pnpm test:estimate  # run estimate unit tests only
pnpm test:e2e   # run Playwright e2e tests (starts server automatically)
pnpm typecheck  # TypeScript check
pnpm lint       # ESLint
```

## Adding your own questions

Edit `games/estimate/server/data/questions.<locale>.csv`:

```csv
question,answer
In welchem Jahr fiel die Berliner Mauer?,1989
Wie viele Planeten hat unser Sonnensystem?,8
```

The first line must be the header (`question,answer`). Comment lines start with `#`.
Empty lines are skipped. Put a question that contains a comma in double quotes. The answer
can be any finite number within `GUESS_VALUE_LIMIT` (1e9). Keep both language files in step.

The CSV is read on first use and then cached. Restart the server to pick up changes.

During `guessing`, clients receive only per-player `hasSubmitted` flags. Guess values and the
derived number-line range remain server-private until every connected player has submitted or the host goes on without the rest.

## Project Docs

- Architecture: `docs/architecture.md`
- Socket.IO API: `docs/api.md`
