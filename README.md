# Game Platform

A real-time multiplayer party game platform built as a single **pnpm workspace monorepo**. One platform app hosts multiple integrated games: players create a party, invite friends, pick a game, and play together in the browser.

## Games

| Game               | Players | Match length           | Description                                                                                |
| ------------------ | ------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| **Blackout**       | 3-20    | 10 rounds (5-30)       | Shout an answer that fits the category and task; the host picks the winner                 |
| **Imposter**       | 3-16    | first to 5 (3-15)      | Social deduction: one player has no word or only a similar one; describe, discuss and vote |
| **Secret Signals** | 4-24    | one board              | Team word association: Directors give clues, Agents reveal cards                           |
| **Flip 7**         | 3-18    | first to 200 (100-500) | Push your luck: collect seven different numbers without drawing a duplicate                |
| **Scout**          | 2-5     | one round per player   | Ladder-climbing card game about timing, scouting and a hand you cannot sort                |
| **Estimate**       | 2-12    | 5 rounds (1-20)        | Numeric trivia: the closest estimate scores, or the best three with podium scoring         |
| **Kritzelagent**   | 5-12    | 5 rounds (1-12)        | Shared drawing: find the player who knows only the category                                |
| **Herd Mentality** | 4-20    | 8 rounds (1-20)        | Secret majority answers, cows and the Pink Cow                                             |
| **Bluff Quiz**     | 3-10    | 5 rounds (1-15)        | Invent believable wrong answers (texts or numbers) and find the real one among them        |
| **Krakelpost**     | 4-12    | one chain per player   | Pass sentences around as drawings and descriptions, then reveal every chain                |
| **Fingerzeig**     | 3-20    | 8 rounds (3-20)        | "Who is most likely to …?" Point at someone in secret; the majority scores                 |
| **Peilung**        | 2-12    | 1 hint each (1-3)      | Give a hint for a secret spot on a scale; play together or against each other              |
| **Wortsperre**     | 4-16    | 2 rounds (1-3)         | Explain words to your team against the clock without the forbidden words                   |
| **Pinselblitz**    | 3-16    | 2 drawings each (1-3)  | Draw a word against the clock while everyone else types their guesses                      |
| **Tierlist**       | 3-12    | 4 rounds (2-10)        | Sort eight things from S to D and land as close to the group as you can                    |
| **Zeitstrahl**     | 2-12    | 8 rounds (4-12)        | Slot each event into a timeline that keeps getting tighter                                 |

Every game folder has its own `README.md` and `docs/` (`api.md`, `architecture.md`).

## Party Features

- **Invite link and QR code**; both open the join form with the code filled in
- **Group size filter** on the home screen: only games that fit the number of players
- **Public lobbies:** the host can list a party on the home screen
- **English and German**, chosen per player; the host picks the content language of a match
- **Rules** for every game, in the party lobby and during a match
- **Reconnect** after a page reload or a short connection loss
- **No repeats:** questions, words and topics do not come back in a party until all were played
  (except Blackout, Krakelpost and Secret Signals)
- **No dead ends:** where a match waits for everyone's input, the host can go on without idle players
- The **screen stays on** during a match, where the browser supports it
- The host can **remove players** in the lobby; guests can **ask for another round** after a match

## Tech Stack

- **Client:** Vue 3 + Pinia + Vue Router, bundled with Vite
- **Server:** Express + Socket.IO + Pino logging (TypeScript; `tsx` in development, compiled to `dist/` for production)
- **Testing:** Vitest (unit), Playwright (E2E)
- **Tooling:** pnpm workspaces, ESLint, Prettier

## Project Structure

```text
apps/platform/               <- the only deployable app
  server/
    index.ts                 <- Express + Socket.IO entry point
    logging/                 <- shared Pino helpers for HTTP + Socket.IO logging
    metrics/                 <- Prometheus metrics registry, collectors, HTTP endpoint
    observability/           <- socket handler instrumentation + namespace connection helpers
    party/                   <- party lifecycle (create, join, launch, return)
    registry/                <- game server module registry
  src/
    components/              <- shared components (rules, invite, language, replay wish)
    i18n/                    <- UI texts and game rules (en, de)
    router/                  <- Vue Router (/, /party/:code, /party/:code/game/:gameId, /admin)
    stores/                  <- Pinia party store
    views/                   <- HomeView, PartyView, GameView, AdminView
    games/                   <- client-side game registry (dynamic imports)

games/{game}/                <- internal source modules (not standalone)
  core/src/                  <- shared types, constants, event definitions
  server/src/                <- Socket.IO game server (namespace /g/{game})
  ui-vue/src/
    App.vue                  <- platform-only game root component
    PlatformAdapter.vue      <- platform wrapper (overlay for replay/return)
  __tests__/                 <- Vitest unit tests
  e2e/                       <- Playwright E2E specs
  docs/                      <- game-specific API and architecture docs
```

## Getting Started

### Prerequisites

- **Node.js** >= 24.0
- **pnpm** >= 12

### Install and Run

```bash
pnpm install          # install all dependencies
pnpm dev              # start platform (server on :3000 + client on :5173)
```

Open `http://localhost:5173` in your browser. Create a party, share the invite link or code, and launch a game.

## Logging

The platform server uses structured Pino logging.

- **HTTP:** Express requests are logged through `pino-http` and include an `X-Request-Id` response header.
- **Socket.IO:** platform and game namespaces use shared child loggers with room, player, and match context.
- **Output:** development prefers pretty logs when `pino-pretty` is available; production defaults to JSON on `stdout`.

Supported environment variables:

```bash
LOG_LEVEL=debug         # default: debug in dev, warn in test, info in production
LOG_PRETTY=true         # default: true in dev, false in test/production
LOG_SOCKET_EVENTS=false # set true to enable catch-all Socket.IO event debug logs
```

Notes:

- `/health`, `/metrics`, and successful static asset requests are intentionally not logged by default.
- Secrets and sensitive join data such as `resumeToken`, `joinToken`, `token`, `inviteCode`, `authorization`, and `cookie` are redacted from log output.
- Game server modules should reuse the shared helpers in `apps/platform/server/logging/` instead of adding per-game logging stacks.

## Metrics

The platform exposes Prometheus metrics on `/metrics`.

Supported environment variables:

```bash
METRICS_ENABLED=true         # default: true outside production, false in production
METRICS_AUTH_TOKEN=...       # optional bearer token / x-metrics-token protection
```

Notes:

- In production, `/metrics` is disabled by default unless `METRICS_ENABLED=true` is set.
- When `METRICS_AUTH_TOKEN` is set, requests must send either `Authorization: Bearer <token>` or `x-metrics-token: <token>`.
- See [docs/observability-metrics.md](docs/observability-metrics.md) for the metric catalog, alert ideas, and scrape examples.

## Commands

All commands run from the workspace root:

```bash
pnpm dev                  # start dev server (Express + Vite HMR)
pnpm build                # build client + server for production
pnpm start                # run production build

pnpm test                 # run all unit tests (Vitest, all 16 game projects)
pnpm test:blackout        # run Blackout tests only
pnpm test:imposter        # run Imposter tests only
pnpm test:secret-signals  # run Secret Signals tests only
pnpm test:flip7           # run Flip 7 tests only
pnpm test:scout           # run Scout tests only
pnpm test:estimate        # run Estimate tests only
pnpm test:kritzelagent    # run Kritzelagent tests only
pnpm test:herd-mentality  # run Herd Mentality tests only
pnpm test:bluff-quiz      # run Bluff Quiz tests only
pnpm test:krakelpost      # run Krakelpost tests only
pnpm test:fingerzeig      # run Fingerzeig tests only
pnpm test:peilung         # run Peilung tests only
pnpm test:wortsperre      # run Wortsperre tests only
pnpm test:pinselblitz     # run Pinselblitz tests only
pnpm test:tierlist        # run Tierlist tests only
pnpm test:zeitstrahl      # run Zeitstrahl tests only
pnpm test:e2e             # run Playwright E2E tests (starts server automatically)

pnpm lint                 # ESLint across all source (zero warnings)
pnpm lint:platform        # ESLint for apps/ only
pnpm lint:<game>          # ESLint for one game, e.g. pnpm lint:flip7
pnpm lint:games           # ESLint for all games
pnpm lint:fix             # auto-fix lint issues
pnpm format               # Prettier across all source
pnpm format:check         # check formatting without writing
pnpm typecheck            # platform vue-tsc + server tsc
pnpm typecheck:games      # vue-tsc for every game UI
```

## Architecture

### Platform Flow

```text
Create Party -> Join Party -> Select Game -> Launch Game -> Play -> Replay / Return to Lobby
```

1. **Party lifecycle** is owned entirely by the platform (`/party` Socket.IO namespace).
2. When the host launches a game, the platform creates a unique `matchKey` and broadcasts it.
3. All clients navigate to `/party/:code/game/:gameId` and auto-join the game's Socket.IO namespace (`/g/{gameId}`).
4. Each game receives the `matchKey` as `sessionId` plus the platform `joinToken` in its `autoJoinRoom` event, authorizes the party member, and manages its own room state.
5. After a match ends, the host can **replay** (new `matchKey`, same game) or **return to lobby**.

### Game Integration

Games are internal source modules. They have no standalone server or client. The platform imports them directly:

- **Server side:** each game exports `definition`, `register(io, namespacePath)`, and `cleanupMatch(matchKey)`.
- **Client side:** each game's `PlatformAdapter.vue` is loaded dynamically via Vite aliases.
- **Shared code:** the `@shared/*` alias resolves to each game's `core/src/` directory based on the importing file's location (context-sensitive Vite plugin).
- **Logging:** game server modules should use the shared logger helpers from `apps/platform/server/logging/`.

See [docs/adding-a-new-game.md](docs/adding-a-new-game.md) for the full integration guide.

## Documentation

- [docs/deployment.md](docs/deployment.md) - CI → GHCR → VPS image pipeline, runtime env vars, rate limits, and required GitHub secrets
- [docs/adding-a-new-game.md](docs/adding-a-new-game.md) - how to add a new game to the platform
- [docs/observability-metrics.md](docs/observability-metrics.md) - metrics contract, scrape config, and alert/dashboard seeds
- [docs/rules-audit.md](docs/rules-audit.md) - current rule compatibility and deliberate variants
- [docs/known-issues.md](docs/known-issues.md) - current limitations, open work, and workarounds
- [docs/game-ideas.md](docs/game-ideas.md) - evaluated game ideas with priority, feasibility and integration notes (German)
