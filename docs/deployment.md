# Deployment

The platform ships as a single Docker image and runs on a Hostinger VPS via
`docker compose`. Deployment is fully automated through GitHub Actions: every
push to `main` runs CI, builds an image, and — if CI passes — deploys it.

## Pipeline overview (CI → GHCR → VPS)

Production does **not** build on the VPS. The flow is:

1. **CI** ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs on
   every push to `main` and every PR: dependency audit, lint, format check, typecheck,
   unit tests, production build with a smoke test, and E2E tests. PRs also build the
   Docker image and smoke-test the container.
2. On a push to `main`, after the `ci` job passes, the **`publish-image`** job
   builds the production image and pushes it to GHCR tagged with the commit SHA
   and `latest`:
   - `ghcr.io/jsevenheck/game-platform:<sha>`
   - `ghcr.io/jsevenheck/game-platform:latest`
3. **Deploy** ([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml))
   triggers when the CI workflow completes successfully on `main`. Runs are
   serialized, and a deployment is skipped if its CI SHA is no longer the current
   `main` SHA. The workflow injects `IMAGE_TAG=<sha>` plus the runtime secrets,
   then calls `hostinger/deploy-on-vps`.
4. [`docker-compose.yml`](../docker-compose.yml) pulls
   `ghcr.io/jsevenheck/game-platform:${IMAGE_TAG:-latest}` — the exact, immutable
   image built in step 2 — instead of rebuilding from source. This guarantees
   every deploy ships precisely the code that passed CI. Falls back to `:latest`
   for a manual `docker compose pull`.

### GHCR access from the VPS

The image package must be pullable from the VPS. Either:

- make the package **public**: GitHub → Packages → `game-platform` → Package
  settings → Change visibility, **or**
- run `docker login ghcr.io` once on the VPS with a token that has
  `read:packages`.

## Runtime state and deploys

The app is a **single instance**: parties, matches and game rooms are held in memory, and nothing coordinates state between processes. Do not scale the `app` service beyond one replica.

Every deploy (each green push to `main`, see the pipeline above) replaces the container, which ends all active parties and matches. Players are sent back to the home screen with a notice that their party is no longer available. On `SIGTERM` the server first emits `serverShuttingDown` on `/party`, so connected players immediately see a "server is restarting" banner. The deploy job runs in the GitHub environment `production`: configure required reviewers or a wait timer there (Settings → Environments) to make deploys a deliberate, schedulable step instead of happening on every merge.

## Runtime configuration

Environment variables are documented in [`.env.example`](../.env.example). For
local development copy it to `.env`; `docker-compose.yml` loads that file with
`env_file: format: raw` so bcrypt hashes containing `$` are preserved verbatim.

In production these values are **not** read from a committed file. The deploy
workflow injects them via its `environment-variables` block (sourced from GitHub
repository secrets), which `hostinger/deploy-on-vps` writes to a `.env` next to
`docker-compose.yml` on the VPS. That block contains only the admin credentials,
`TRAEFIK_HOST`, `IMAGE_TAG` and `NODE_ENV`. To set another variable in production
(for example `SOCKET_ALLOWED_ORIGINS`, `METRICS_ENABLED`, `LOG_LEVEL` or
`IMPOSTER_PERSIST_WORDS`), add it to the block in `deploy.yml` first.

The application runs as the image's `node` user. `prepare-app-data` is a one-shot
startup dependency that assigns the `blackout-db` and existing `imposter-words`
volumes to that user before the app starts. Only the setup container runs as root;
the application process does not.

### Admin console

The global admin console (`/admin`) is gated by three env vars. **All three**
must be set or the admin API stays disabled (returns `503`); the rest of the app
runs normally without them. See
[`server/admin.ts`](../apps/platform/server/admin.ts).

| Variable              | Purpose                                                 |
| --------------------- | ------------------------------------------------------- |
| `ADMIN_USERNAME`      | Admin login username                                    |
| `ADMIN_PASSWORD_HASH` | bcrypt hash of the admin password (never the plaintext) |
| `ADMIN_JWT_SECRET`    | Secret signing admin session JWTs (≥ 32 chars)          |

Generate the values locally:

```bash
# bcrypt password hash — run from apps/platform (bcryptjs is a dependency there)
cd apps/platform
node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" "YOUR_PASSWORD"

# JWT secret (≥ 32 chars)
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
# or: openssl rand -base64 48
```

Store the plaintext password somewhere safe — only its hash is ever persisted.
Use **different** values for local dev and production.

### Allowed browser origins

`SOCKET_ALLOWED_ORIGINS` lists the exact HTTP(S) origins, comma-separated, that may
open a Socket.IO connection. Include the scheme and a non-default port. Wildcards,
paths, trailing slashes and credentials are not allowed:

```text
SOCKET_ALLOWED_ORIGINS=https://games.example.com,https://play.example.com
```

- Without it, a production server refuses every browser connection. Docker Compose
  defaults to the HTTPS origin of its Traefik host rule; set the variable when you
  expose more hosts.
- Development allows `localhost` and `127.0.0.1` on ports 5173 and 3000. For another
  port, or for a phone on the LAN, add that origin.
- Connections without an Origin header (native clients) are accepted. The list is not
  authentication: rate limits and party authorization still apply.

### Rate limiting

The platform applies several rate limits to protect against abuse:

| Scope                                                                    | Limit                 | Config                                                                                                                          |
| ------------------------------------------------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `createParty` / `joinParty` / `resumeParty` (per socket id)              | 5 actions / 10 s      | Hardcoded in `partyHandlers.ts`; reset via `resetPartyActionRateLimit()` in tests                                               |
| `joinParty` / `resumeParty` (per IP)                                     | 60 actions / 60 s     | Hardcoded in `partyHandlers.ts`; disabled when `E2E_TESTS=1`                                                                    |
| `listJoinableParties` (per socket id)                                    | 1 request / 3 s       | Hardcoded in `partyHandlers.ts`                                                                                                 |
| Kritzelagent `submitStroke` (per socket id)                              | 10 strokes / 1 s      | Hardcoded in `games/kritzelagent/server/src/socketHandlers.ts`                                                                  |
| Flip 7 `hit` / `stay` / `chooseActionTarget` (per socket id)             | 20 requests / 1 s     | Hardcoded in `games/flip7/server/src/socketHandlers.ts`                                                                         |
| Secret Signals `focusCard` / `giveSignal` / `revealCard` (per socket id) | 20 requests / 1 s     | Hardcoded in `games/secret-signals/server/src/handlers/socketHandlers.ts`                                                       |
| Imposter `submitDescription` / `submitVote` (per socket id)              | 20 requests / 1 s     | Hardcoded in `games/imposter/server/src/handlers/socketHandlers.ts`                                                             |
| Imposter `submitWord` (per socket id)                                    | 5 requests / 10 s     | Hardcoded in `games/imposter/server/src/handlers/socketHandlers.ts`                                                             |
| Bluff Quiz `submitBluff` / `submitVote` (per socket id)                  | 20 requests / 1 s     | Hardcoded in `games/bluff-quiz/server/src/socketHandlers.ts`                                                                    |
| Krakelpost `submitText` / `submitDrawing` / `getChain` (per socket id)   | 5 requests / 1 s      | Hardcoded in `games/krakelpost/server/src/socketHandlers.ts`                                                                    |
| Krakelpost `revealNext` (per socket id)                                  | 20 requests / 1 s     | Hardcoded in `games/krakelpost/server/src/socketHandlers.ts`                                                                    |
| Fingerzeig `submitVote` (per socket id)                                  | 20 requests / 1 s     | Hardcoded in `games/fingerzeig/server/src/socketHandlers.ts`                                                                    |
| Peilung `swapScale` / `submitClue` / `submitGuess` (per socket id)       | 20 requests / 1 s     | Hardcoded in `games/peilung/server/src/socketHandlers.ts`                                                                       |
| Wortsperre `switchTeam` / `startTurn` / `markCard` (per socket id)       | 20 requests / 1 s     | Hardcoded in `games/wortsperre/server/src/socketHandlers.ts`                                                                    |
| Pinselblitz `chooseWord` (per socket id)                                 | 20 requests / 1 s     | Hardcoded in `games/pinselblitz/server/src/socketHandlers.ts`                                                                   |
| Pinselblitz `draw` (per socket id)                                       | 400 requests / 10 s   | Hardcoded in `games/pinselblitz/server/src/socketHandlers.ts`                                                                   |
| Pinselblitz `submitGuess` (per socket id)                                | 5 requests / 1 s      | Hardcoded in `games/pinselblitz/server/src/socketHandlers.ts`                                                                   |
| Pinselblitz `getBoard` (per socket id)                                   | 5 requests / 1 s      | Hardcoded in `games/pinselblitz/server/src/socketHandlers.ts`                                                                   |
| Tierlist `submitList` (per socket id)                                    | 20 requests / 1 s     | Hardcoded in `games/tierlist/server/src/socketHandlers.ts`                                                                      |
| Zeitstrahl `placeEvent` (per socket id)                                  | 20 requests / 1 s     | Hardcoded in `games/zeitstrahl/server/src/socketHandlers.ts`                                                                    |
| Socket.IO engine connections (per IP)                                    | 20 connections / 10 s | Hardcoded in `index.ts`; resolves the real client IP via `TRUST_PROXY_HOPS` reverse-proxy hops of `X-Forwarded-For` (see below) |
| Admin API (per IP)                                                       | 20 requests / 60 s    | Hardcoded in `admin.ts`                                                                                                         |
| Admin login (per IP)                                                     | 5 attempts / 60 s     | Hardcoded in `admin.ts`                                                                                                         |

The per-game gameplay limits above all use the shared `createSocketRateLimiter` helper (`apps/platform/server/observability/rateLimit.ts`) — see `docs/adding-a-new-game.md`'s "Rate Limiting" section when adding a new high-frequency event.

#### `TRUST_PROXY_HOPS`

| Variable           | Default | Purpose                                                                                                                                                                                                                                        |
| ------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TRUST_PROXY_HOPS` | `1`     | Reverse-proxy hops between the client and this server trusted to have correctly appended their own peer address to `X-Forwarded-For`. The deployed topology (one Traefik hop) matches the default — only change this if that topology changes. |

Both Express's own `req.ip` (`app.set('trust proxy', TRUST_PROXY_HOPS)`, used by the admin rate limiters) and the raw Socket.IO connection limiter derive the client IP from this same hop count, via `apps/platform/server/observability/clientIp.ts`. Setting it too high lets a client spoof its own IP by injecting fake `X-Forwarded-For` entries; too low collapses every real client behind the proxy onto one shared IP.

### Security headers

All HTTP responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 0`, and a `Content-Security-Policy` via middleware in `index.ts`. The CSP restricts scripts and fetch/WebSocket connections to same-origin, allows styles and fonts from Google Fonts (the platform's only external resource — `main.css` imports Syne + JetBrains Mono) plus inline styles (Vue's `:style` bindings compile to inline `style` attributes), and sets `object-src 'none'` and `frame-ancestors 'none'`.

### Optional game flags

| Variable                 | Default                          | Purpose                                                                                                                                                                                                                                    |
| ------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DB_PATH`                | `/data/blackout/blackout.sqlite` | SQLite database path; Compose mounts `blackout-db` at `/data/blackout` so the non-root app user can write the database and WAL files                                                                                                       |
| `IMPOSTER_PERSIST_WORDS` | `true`                           | When `false`, submitted Imposter words are kept in-memory only instead of being appended to the shared words file                                                                                                                          |
| `IMPOSTER_WORDS_DIR`     | `/data/imposter` in Compose      | Directory for `words.<locale>.txt` submitted by players. Compose mounts the `imposter-words` volume there so custom words survive container replacement. Bundled words are merged in on load, so an update also reaches an existing volume |

### Required GitHub secrets

Set these under repo **Settings → Secrets and variables → Actions**:

| Secret / variable     | Type     | Used by       | Notes                                 |
| --------------------- | -------- | ------------- | ------------------------------------- |
| `HOSTINGER_API_KEY`   | secret   | deploy        | Hostinger VPS API key                 |
| `HOSTINGER_VM_ID`     | variable | deploy        | Target VM id (`vars`, not `secrets`)  |
| `ADMIN_USERNAME`      | secret   | deploy        | Admin login username                  |
| `ADMIN_PASSWORD_HASH` | secret   | deploy        | bcrypt hash (production value)        |
| `ADMIN_JWT_SECRET`    | secret   | deploy        | Production JWT secret, ≥ 32 chars     |
| `TRAEFIK_HOST`        | secret   | deploy        | Base domain for the Traefik host rule |
| `GITHUB_TOKEN`        | built-in | publish-image | Provided automatically for GHCR push  |

Never commit real admin credentials. If a hash or secret leaks, rotate it:
generate a new one, update the GitHub secret, and redeploy.
