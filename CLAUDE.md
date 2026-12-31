# CLAUDE.md

Single pnpm workspace monorepo: one platform app + sixteen integrated games.

```text
apps/platform/       <- Express + Socket.IO server, Vue 3 client (the only production app)
games/blackout/      <- internal platform module (no standalone runtime)
games/imposter/      <- internal platform module
games/secret-signals/ <- internal platform module
games/flip7/         <- internal platform module
games/scout/         <- internal platform module
games/estimate/      <- internal platform module
games/kritzelagent/  <- internal platform module
games/herd-mentality/ <- internal platform module
games/bluff-quiz/    <- internal platform module
games/krakelpost/    <- internal platform module
games/fingerzeig/    <- internal platform module
games/peilung/       <- internal platform module
games/wortsperre/    <- internal platform module
games/pinselblitz/    <- internal platform module
games/tierlist/      <- internal platform module
games/zeitstrahl/    <- internal platform module
```

Games are **internal modules** and run only through the platform party flow. They have no own standalone runtime or toolchain. The platform owns the full lifecycle: create → join → launch game → replay / return to lobby.

## Commands (always run from workspace root)

```bash
pnpm install        # install all dependencies
pnpm dev            # start platform (server + client)
pnpm build          # build client + server for production
pnpm start          # run production server from dist/
pnpm test           # run all unit tests (vitest, all 16 games)
pnpm test:blackout  # run Blackout unit tests
pnpm test:imposter  # run Imposter unit tests
pnpm test:secret-signals  # run Secret Signals unit tests
pnpm test:flip7     # run Flip 7 unit tests
pnpm test:scout     # run Scout unit tests
pnpm test:estimate  # run Estimate unit tests
pnpm test:kritzelagent  # run Kritzelagent unit tests
pnpm test:herd-mentality  # run Herd Mentality unit tests
pnpm test:bluff-quiz  # run Bluff Quiz unit tests
pnpm test:krakelpost  # run Krakelpost unit tests
pnpm test:fingerzeig  # run Fingerzeig unit tests
pnpm test:peilung  # run Peilung unit tests
pnpm test:wortsperre  # run Wortsperre unit tests
pnpm test:pinselblitz  # run Pinselblitz unit tests
pnpm test:tierlist  # run Tierlist unit tests
pnpm test:zeitstrahl  # run Zeitstrahl unit tests
pnpm lint           # eslint across all source (slow; prefer the scoped variants)
pnpm lint:platform  # eslint apps/ only
pnpm lint:<game>    # eslint one game, e.g. pnpm lint:flip7 (also lint:games)
pnpm lint:fix       # eslint with auto-fix
pnpm format         # prettier --write across all source
pnpm format:check   # prettier --check
pnpm typecheck      # tsc via apps/platform
pnpm typecheck:games # vue-tsc for every games/*/ui-vue
pnpm test:e2e       # playwright (starts server automatically)
```

## Tech Stack

- TypeScript `~6.0.3` (pinned; typescript-eslint requires `<6.1`)
- Vue 3 Composition API (`<script setup lang="ts">`)
- vue-i18n 11 for the EN/DE UI
- Pinia for state management
- Tailwind CSS v4.3 with `@tailwindcss/vite` plugin
- Socket.IO for real-time party and game communication
- Express server in `apps/platform/server/`
- better-sqlite3 (database used by some games)
- Vitest for unit tests, Playwright for E2E

## Styling

Single design-system entry point: `apps/platform/src/styles/main.css`.
Game UI source is scanned via `@source` directives so Tailwind generates classes used in `games/*/ui-vue/`.

### Design tokens (`@theme`)

| Category        | Tokens                                                                                                                                                                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surfaces        | `canvas` (#050509), `shell`, `panel` (#111118), `card` (#15151f), `elevated`                                                                                                                                                                                                                                                                      |
| Text            | `foreground`, `muted`, `muted-foreground`                                                                                                                                                                                                                                                                                                         |
| Borders         | `border`, `border-strong`, `ring`                                                                                                                                                                                                                                                                                                                 |
| Platform accent | `accent` (orange #f97316)                                                                                                                                                                                                                                                                                                                         |
| Game accents    | `blackout` (violet), `imposter` (crimson), `signals` (cyan), `flip7` (amber), `scout` (teal), `estimate` (sky), `kritzelagent` (orange), `herd-mentality` (amber), `bluff-quiz` (lime), `krakelpost` (pink), `fingerzeig` (fuchsia), `peilung` (blue), `wortsperre` (emerald), `pinselblitz` (yellow), `tierlist` (indigo), `zeitstrahl` (bronze) |
| Semantic        | `danger`, `success`, `warning` plus `-muted` variants                                                                                                                                                                                                                                                                                             |

### Shared component classes (`@layer components`)

`ui-shell-header`, `ui-panel`, `ui-overlay`, `ui-dialog`, `ui-btn-primary`, `ui-btn-secondary`, `ui-btn-ghost`, `ui-btn-danger`, `ui-btn-lg`, `ui-input`, `ui-badge`, `ui-stepper-btn`, `ui-section-label`, `ui-game-card`, `ui-game-card-selected`, `ui-game-card-banner`, `ui-game-card-body`, `ui-player-list`, `ui-player-item`, `ui-avatar`, `ui-tab-group`, `ui-tab`, `ui-progress-track`, `ui-progress-fill`.

`ui-btn-primary` has a dark label, because white on the orange accent fails WCAG AA. A game that overrides the background with a dark accent (violet, crimson) must set `color: white` in the same rule. Each game accent is also listed in the `.ui-btn-primary[class*='bg-…']` selector that removes the orange gradient.

Avoid Tailwind `!important` arbitrary classes like `bg-flip7!`. Prefer scoped `<style>` blocks in Vue SFCs.

## Architecture

```text
apps/platform/
  server/
    index.ts          <- Express + Socket.IO entry
    httpRoutes.ts     <- health check + static file serving + SPA fallback
    logging/          <- shared Pino helpers (reuse these, never add your own logger stack)
    party/            <- party domain (types, store, handlers, gameAuth shared helper)
    registry/         <- game server module registry
    metrics/          <- Prometheus metrics
    observability/    <- rate limits, client IP, origin check, socket metrics helpers
  src/
    main.ts           <- Vue app bootstrap (createApp + Pinia + Router)
    App.vue           <- root platform component
    router/           <- Vue Router
    stores/           <- Pinia party store
    views/            <- HomeView, PartyView, GameView, AdminView (/admin)
    components/       <- shared components (RulesButton, ReplayWish, InviteButton, …)
    i18n/             <- UI messages, game rules, localizeError
    styles/main.css   <- design system
    games/            <- client-side game registry (loadClient per game)
    composables/      <- shared Vue composables (e.g. usePartySocket)

games/{game}/
  core/src/           <- domain types and shared logic
  server/src/         <- Socket.IO game server (registers on /g/{game} namespace)
  ui-vue/src/
    App.vue           <- game root component (no standalone create/join flow)
    PlatformAdapter.vue <- wraps App.vue, injects platform props, replay/return overlay
```

### Vite aliases

| Alias                | Resolves to                                           |
| -------------------- | ----------------------------------------------------- |
| `@platform`          | `apps/platform/src/`                                  |
| `@shared/*`          | `games/{game}/core/src/` (context-sensitive per game) |
| `@blackout-ui`       | `games/blackout/ui-vue/src/`                          |
| `@imposter-ui`       | `games/imposter/ui-vue/src/`                          |
| `@secret-signals-ui` | `games/secret-signals/ui-vue/src/`                    |
| `@flip7-ui`          | `games/flip7/ui-vue/src/`                             |
| `@scout-ui`          | `games/scout/ui-vue/src/`                             |
| `@estimate-ui`       | `games/estimate/ui-vue/src/`                          |
| `@kritzelagent-ui`   | `games/kritzelagent/ui-vue/src/`                      |
| `@herd-mentality-ui` | `games/herd-mentality/ui-vue/src/`                    |
| `@bluff-quiz-ui`     | `games/bluff-quiz/ui-vue/src/`                        |
| `@krakelpost-ui`     | `games/krakelpost/ui-vue/src/`                        |
| `@fingerzeig-ui`     | `games/fingerzeig/ui-vue/src/`                        |
| `@peilung-ui`        | `games/peilung/ui-vue/src/`                           |
| `@wortsperre-ui`     | `games/wortsperre/ui-vue/src/`                        |
| `@pinselblitz-ui`    | `games/pinselblitz/ui-vue/src/`                       |
| `@tierlist-ui`       | `games/tierlist/ui-vue/src/`                          |
| `@zeitstrahl-ui`     | `games/zeitstrahl/ui-vue/src/`                        |

`vue`, `pinia`, and `vue-router` are force-deduplicated so game UIs share a single framework instance with the platform.

### Dev proxy

`pnpm dev` starts the client dev server on port 5173 and the API server on port 3000. Vite proxies `/socket.io` and `/api` to `localhost:3000`.

## Internationalisation

The UI is bilingual (`en` / `de`), switched on the platform home screen (`apps/platform/src/i18n/`).

- The **UI language is per player** (browser-local, `LanguageSwitcher` on home, party and in-game). The **content language** (questions, words, topics) is per match and chosen by the host in the party lobby before launch; replay keeps it.
- Platform strings live in `apps/platform/src/i18n/messages/{en,de}.ts`; `de` is typed against `en`, so missing keys fail typecheck.
- Each game ships `games/{game}/ui-vue/src/i18n/{en,de,index}.ts` and registers them with `registerGameMessages('<game-id>', { en, de })` (imported once from the game's `App.vue`). Use `t('<game-id>.…')`; shared strings such as the replay overlay are `replay.*` on the platform.
- The rules shown by `RulesButton` (party lobby and game view) live in `apps/platform/src/i18n/rules/{en,de}.ts`, one entry per game id. Update them when a game's rules change.
- Server errors are stable English sentences. Show them with `localizeError(message, gameId)` (`apps/platform/src/i18n/serverError.ts`): it looks up `<gameId>.errors.<slug>` then `errors.<slug>`; numbers become `n` in the slug and are passed as `{0}`, `{1}`; unknown messages are shown raw.
- Match content follows the host's chosen content language (defaults to their UI language). `authorizePartyJoin` returns `locale`; rooms store it and load per-locale content files (`questions.<locale>.csv`, `prompts.<locale>.csv`, `topics.<locale>.csv`, `events.<locale>.csv`, `scales.<locale>.csv`, `cards.<locale>.csv`, `prompts.<locale>.txt`, `words.<locale>.txt`, `ideas.<locale>.txt`, Imposter `pairs.<locale>.csv`, Bluff Quiz `numbers.<locale>.csv`, Secret Signals `words.<locale>.ts`). Never hardcode a single-language content file.
- `apps/platform/__tests__/gameContent.test.ts` checks the bundled content files: translated files stay line by line in step, without duplicates, and Wortsperre never forbids a part of the term.
- `apps/platform/__tests__/i18nParity.test.ts` checks key/placeholder parity for the platform and every game. `serverError.test.ts` covers `localizeError` ("Cannot … in phase X" messages share one `…_in_phase_x` key).
- The admin view (`AdminView.vue`) and the brand title `Game Platform` are intentionally English-only (operator tool).

## Integration Contracts

Every game server module exposes:

- `definition` — `{ id, name, minPlayers, maxPlayers }` used by the platform registry
- `register(io, namespacePath)` — registers Socket.IO handlers
- `cleanupMatch(matchKey)` — tears down a room by matchKey
- (client) `PlatformAdapter.vue` renders `<ReplayWish />` in its post-game overlay: guests ask for another round (`wantReplay`), only the host can start it
- `autoJoinRoom` socket event — creates or rejoins a room for a given sessionId/matchKey, validates the platform `joinToken`, and syncs host identity from party state

### Shared game-auth helper

`apps/platform/server/party/gameAuth.ts` exports `authorizePartyJoin`, `syncRoomHostAfterJoin`, and supporting helpers (`assignHost`, `clearHost`, `isConnectedPlayer`, `restoreHostToFirstConnectedPlayer`, `normalizeJoinToken`, `normalizeStablePlayerId`). Every game's `autoJoinRoom` handler MUST call `authorizePartyJoin(gameId, sessionId, playerId, joinToken)` at the top and use the returned `member.playerId` / `member.name` as the authoritative identity — never trust client-supplied `playerId` / `name` / `isHost`.

The same module also exports the payload-shape helpers `readString`, `readFiniteNumber`, `readArrayIndex` — use these to read any client-supplied field before calling a string/number-only method on it (`.trim()`, `.toUpperCase()`, arithmetic, array indexing). Socket.IO does not validate a payload against the compile-time event types at runtime, and calling such a method directly on an unchecked field throws a `TypeError` that crashes the entire process (nothing in the Socket.IO dispatch path catches a synchronous throw from a handler, and the platform's `uncaughtException` handler exits on it) — not just the connection that sent the bad payload. Look up players by a client-supplied id with `getOwnPlayer(room.players, id)`, never `room.players[id]`: `'__proto__'` would resolve to `Object.prototype`. `createAbsentPlayerRecheck()` provides the per-room grace timer (10 s) that moves a match on when an awaited player does not return. A disconnect alone never skips a turn or vote: record it with `markPlayerDisconnected` / `markPlayerConnected` and ask `isPlayerAbsent` in turn and quorum checks. (Older exceptions: Estimate and Herd Mentality close the answer phase at once but reopen it when the player returns before the reveal; Blackout hands the reader role on at once.) Also exports `createSocketIndex()`, a factory for the socket→{roomCode, playerId} index every game maintains — call it once per game module rather than hand-rolling the map.

`apps/platform/server/party/partyMemory.ts` exports `createPartyMemory()` (what a party has already played, one per game module) and `pickUnseen()`. Draw questions, words and topics through them so a replay does not repeat content. Every step that waits for players needs a host `skipWaiting` action (phase and round in the payload); show it with `SkipWaiting.vue`. (Imposter: `skipDescriptionTurn`, `skipVoting` and `skipGuess`; Secret Signals: `skipGuessRound`.) In turn-based games use `SkipIdleTurn.vue`, which offers it only after 15 s without progress and sends a `turnKey` from the server view (Flip 7, Scout).

`apps/platform/server/party/guessMatch.ts` exports `toComparable` and `isOneTypoAway` for typed guesses (used by Imposter and Pinselblitz).

### Props passed to PlatformAdapter.vue

```ts
{
  matchKey: string;      // unique match id (used as sessionId for autoJoinRoom)
  playerId: string;
  playerName: string;
  namespace: string;     // Socket.IO namespace, e.g. /g/secret-signals
  joinToken?: string;    // platform resume token used as game join authorization
  isHost?: boolean;
  onReplayGame?: () => void;
  onReturnToLobby?: () => void;
  actionError?: string;
}
```

### Props passed to game's App.vue

```ts
{
  sessionId: string;     // maps from matchKey
  playerId: string;
  playerName: string;
  wsNamespace: string;  // maps from namespace
  joinToken?: string;   // forwarded to socket auth / autoJoinRoom
  isHost?: boolean;     // UI hint only; server derives host from party state
  // plus optional: apiBaseUrl
}
```

### Game client registry

`apps/platform/src/games/index.ts` exports `clientGameRegistry` — an array of `PlatformGameModule` objects that wire each game into the platform UI:

```ts
export interface PlatformGameMeta {
  icon: string;
  gradFrom: string;
  gradTo: string;
  description: string;
  category?: string;
}

export interface PlatformGameModule {
  definition: { id: string; name: string; minPlayers: number; maxPlayers: number };
  platformMeta?: PlatformGameMeta; // visual metadata for the lobby cards
  loadClient: () => Promise<{ default: Component }>;
}
```

Each entry maps a game ID to its `PlatformAdapter.vue` via lazy `import('@{game}-ui/PlatformAdapter.vue')`. Current IDs: `blackout`, `imposter`, `secret-signals`, `flip7`, `scout`, `estimate`, `kritzelagent`, `herd-mentality`, `bluff-quiz`, `krakelpost`, `fingerzeig`, `peilung`, `wortsperre`, `pinselblitz`, `tierlist`, and `zeitstrahl`. When adding a new game, register it here with both `definition` and `platformMeta`, and add its translated card texts under `games.<id>` in `src/i18n/messages/{en,de}.ts`.

## Logging Rules

- Reuse helpers from `apps/platform/server/logging/` (`createComponentLogger`, `createSocketLogger`, `attachSocketEventDebugLogging`).
- Keep logs structured and lifecycle-focused: create, join, resume, start, end, cleanup, failures.
- **Never log secrets or hidden game state**: `resumeToken`, `joinToken`, auth headers, private cards, hidden words, raw payload dumps.
- Sensitive data like `inviteCode` is redacted by shared logger config — do not rely on log output for it.
- Environment flags: `LOG_LEVEL`, `LOG_PRETTY`, `LOG_SOCKET_EVENTS`.

## Metrics Rules

- Prometheus metrics live under `apps/platform/server/metrics/`.
- `/metrics` is enabled by default outside production; in production requires `METRICS_ENABLED=true`.
- Protect production scrapes with `METRICS_AUTH_TOKEN` or internal-only network policy.
- **Keep metric labels low-cardinality** — never use `inviteCode`, `partyId`, `matchKey`, `playerId`, `playerName`, socket IDs, or raw payload fields as labels.

## Security Rules

- **Party action rate limiting**: `createParty`, `joinParty`, and `resumeParty` are rate-limited per socket id (5 actions / 10 s); `joinParty` and `resumeParty`, which accept an invite code, are additionally limited per client IP (60 / 60 s, disabled when `E2E_TESTS=1`) so opening new sockets can't bypass the limit. Invite codes come from `crypto.randomInt`. Uses `checkFixedWindowRateLimit` from `apps/platform/server/observability/rateLimit.ts`. Reset in tests via `resetPartyActionRateLimit()`.
- **Removing players**: `kickMember` is host-only and lobby-only. It invalidates the member's token, but anyone with the invite code can join again. See `docs/known-issues.md`.
- **In-match gameplay rate limiting**: high-frequency or otherwise attacker-shaped gameplay events are rate-limited per socket via `createSocketRateLimiter` (also from `observability/rateLimit.ts`) — e.g. Kritzelagent's `submitStroke` (10/s), and the shared gameplay limiter used by Flip 7 (`hit`/`stay`/`chooseActionTarget`), Secret Signals (`focusCard`/`giveSignal`/`revealCard`), Imposter (`submitDescription`/`submitVote`), Bluff Quiz (`submitBluff`/`submitVote`), Fingerzeig (`submitVote`), Peilung (`swapScale`/`submitClue`/`submitGuess`), Wortsperre (`switchTeam`/`startTurn`/`markCard`), Tierlist (`submitList`), Zeitstrahl (`placeEvent`), and Pinselblitz (`chooseWord`) at 20/s; Pinselblitz's `draw` allows 400 / 10 s because strokes are streamed in small pieces that can arrive in a burst, `submitGuess` and `getBoard` 5/s each; Krakelpost's `submitText`/`submitDrawing`/`getChain` share 5/s because a drawing can take tens of KB (`revealNext`: 20/s); Imposter's `submitWord` has its own 5 / 10 s limit. See `docs/adding-a-new-game.md`'s "Rate Limiting" section for the pattern and when a new event needs one.
- **Connection rate limiting**: the Socket.IO engine limits new connections per IP (20 / 10 s). Client IP is resolved via `resolveClientIp`/`getTrustedProxyHops` in `apps/platform/server/observability/clientIp.ts`, which trusts exactly `TRUST_PROXY_HOPS` (default `1`) reverse-proxy hops of `X-Forwarded-For` — reading the Nth-from-right entry, never the client-controlled leftmost one. `app.set('trust proxy', ...)` uses the same hop count so Express's own `req.ip` (used by the admin rate limiters) resolves consistently. Exceeding sockets are destroyed.
- **Security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 0`, and `Content-Security-Policy` (same-origin scripts/connections, Google Fonts for styles/fonts, `object-src 'none'`, `frame-ancestors 'none'`) are set on all HTTP responses via middleware in `index.ts`.
- **Admin CSRF**: double-submit cookie pattern (`admin_csrf` cookie + `X-CSRF-Token` header).
- **Game join authorization**: every game validates the platform `joinToken` against the party member's `resumeToken` via `authorizePartyJoin`. Host identity is derived from `party.hostPlayerId`, never from client-supplied `isHost`.
- **Word persistence** (Imposter): `IMPOSTER_PERSIST_WORDS` env flag (default `true`) controls whether submitted words are written to `words.<locale>.txt` (per match language). Set to `false` to keep submitted words in memory only (e.g. to stop players from adding words to the shared library). `IMPOSTER_WORDS_DIR` moves the files to a mounted volume (`docker-compose.yml` mounts `imposter-words`) so words survive container replacement. At most `WORD_LIBRARY_MAX_SIZE` (2000) player-submitted words are kept (bundled words don't count); further submissions are dropped. `submitWord` is rate-limited (5 / 10 s per socket) and rejects control characters, because the library is shared by every future room.

## Runtime State

The platform runs as **exactly one process**. Parties, matches, game rooms and rate-limit buckets live in in-memory Maps; there is no shared store, Socket.IO adapter or sticky-session setup, so running two instances would split parties between them. A restart or redeploy therefore ends every active party and match: clients get `Party not found` on resume, clear their session and see the "party is no longer available" notice on the home screen (`isTerminalResumeError` / `endSession` in `stores/party.ts`). Transient resume failures (rate limit, internal error) keep the stored session. On `SIGTERM` the server emits `serverShuttingDown` on `/party` first, which shows the restart banner (`partyServerRestarting` in `usePartySocket.ts`); deploys run in the `production` GitHub environment so approval rules can gate them.

## Adding a New Game

See [docs/adding-a-new-game.md](docs/adding-a-new-game.md) for the full guide: folder structure, server module contract, `PlatformAdapter.vue` pattern, platform registration points, design system usage, and the integration checklist.

## Agent tooling

Use the Trail workflow in `AGENTS.md` for repository context. Agent skills
are managed outside this repository.
