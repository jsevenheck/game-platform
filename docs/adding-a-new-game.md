# Adding a New Game

This guide walks through every step required to integrate a new game into the platform. The example assumes a game called **"quiz-rush"** — replace with your actual game id (kebab-case).

## Overview

A game consists of three parts:

| Layer      | Location                      | Purpose                                            |
| ---------- | ----------------------------- | -------------------------------------------------- |
| **Core**   | `games/quiz-rush/core/src/`   | Shared types, constants, event definitions         |
| **Server** | `games/quiz-rush/server/src/` | Socket.IO game logic (runs on the platform server) |
| **UI**     | `games/quiz-rush/ui-vue/src/` | Vue 3 components for the platform runtime only     |

Games are **internal source modules** — they have no standalone server, client, or build step. The platform imports them directly.

---

## Step 1 — Scaffold the Directory Structure

```
games/quiz-rush/
├── README.md
├── package.json
├── core/
│   └── src/
│       ├── types.ts          ← room, player, round types
│       ├── constants.ts      ← min/max players, timers, defaults
│       └── events.ts         ← Socket.IO event type maps
├── server/
│   └── src/
│       └── index.ts          ← entry point: register + cleanupMatch
├── ui-vue/
│   ├── tsconfig.json
│   ├── env.d.ts
│   └── src/
│       ├── i18n/             ← en.ts, de.ts, index.ts
│       ├── App.vue           ← platform-only game root component
│       └── PlatformAdapter.vue ← platform wrapper (loaded directly by platform)
├── __tests__/                ← Vitest unit tests
├── e2e/                      ← Playwright E2E specs
└── docs/                     ← game-specific documentation
```

### `package.json`

```json
{
  "name": "quiz-rush",
  "version": "1.0.0",
  "private": true,
  "type": "commonjs"
}
```

### `ui-vue/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "strict": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "noEmit": true,
    "jsx": "preserve",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "paths": {
      "@platform/*": ["../../../apps/platform/src/*"],
      "@shared/*": ["../core/src/*"],
      "@/*": ["./src/*"]
    }
  },
  "include": ["src/**/*.ts", "src/**/*.vue", "src/**/*.d.ts", "env.d.ts"]
}
```

### `ui-vue/env.d.ts`

```ts
/// <reference types="vite/client" />
declare module '*.vue';
```

---

## Step 2 — Define Core Types and Events

### `core/src/constants.ts`

```ts
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const DEFAULT_ROUND_COUNT = 5;
```

### `core/src/types.ts`

Define at minimum:

- **Room** — server-side game state (phase, players, round data)
- **Player** — id, name, socketId, connected, isHost
- **RoomView / PlayerView** — client-safe versions (strip secrets)

### `core/src/events.ts`

Define the Socket.IO event type maps:

```ts
export interface ClientToServerEvents {
  autoJoinRoom: (
    data: {
      sessionId: string;
      name: string;
      playerId?: string;
      isHost?: boolean; // UI hint only; server must derive host from party state
      joinToken?: string;
      resumeToken?: string;
    },
    cb: (
      res:
        | { ok: true; roomCode: string; playerId: string; resumeToken: string }
        | { ok: false; error: string }
    ) => void
  ) => void;
  // ... game-specific events
}

export interface ServerToClientEvents {
  roomUpdate: (data: RoomView) => void;
  // ... game-specific events
}
```

> **Important:** The `autoJoinRoom` event is required. The platform calls it with `sessionId` (the matchKey), `name`, `playerId`, `joinToken`, and `isHost` for every player entering the game. Treat `isHost` as a UI hint only; authorize the player and derive host status from platform party state on the server.

---

## Step 3 — Implement the Server

### `server/src/index.ts`

Every game server module must export three things:

```ts
import type { Server } from 'socket.io';
import { createComponentLogger } from '../../../../apps/platform/server/logging/logger';
import {
  attachSocketEventDebugLogging,
  createSocketLogger,
} from '../../../../apps/platform/server/logging/socketLogger';
import { MIN_PLAYERS, MAX_PLAYERS } from '../../core/src/constants';

export const definition = {
  id: 'quiz-rush',
  name: 'Quiz Rush',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
};

const gameLogger = createComponentLogger('game-server', { gameId: definition.id });

export function register(io: Server, namespace = `/g/${definition.id}`): void {
  const nsp = io.of(namespace);

  nsp.on('connection', (socket) => {
    const socketLogger = createSocketLogger(gameLogger, socket, { namespace });
    attachSocketEventDebugLogging(socket, socketLogger);

    socket.on('autoJoinRoom', (data: unknown, cb: unknown) => {
      // Validate the unknown payload shape before reading fields.
      // Create or rejoin a room using data.sessionId as the room key.
      // Validate data.joinToken against the active platform party member.
      // Derive host status from party state; do not trust data.isHost.
      // Call cb({ ok: true, roomCode, playerId, resumeToken }) on success.
    });

    // ... other game event handlers
  });
}

export function cleanupMatch(matchKey: string): void {
  // Tear down the room identified by matchKey.
  // Called by the platform when a match ends or the party returns to lobby.
  gameLogger.info({ matchKey }, 'cleaned up match');
}
```

### `autoJoinRoom` Contract

This is the critical integration point. The handler must:

1. **Authorize with `joinToken`** — call `authorizePartyJoin(gameId, sessionId, stablePlayerId, joinToken)` from `apps/platform/server/party/gameAuth.ts` at the top of the handler. Use the returned `member.playerId` and `member.name` as the authoritative identity — never trust client-supplied `playerId` / `name` / `isHost`.
2. **Create a room** if none exists for the given `sessionId` (matchKey).
3. **Rejoin** if the player's `playerId` already exists in the room (reconnection). `authorizePartyJoin` has already authenticated them, so do not demand the game's own `resumeToken` here: a client that never received the join response would be locked out for the rest of the match. Binding the new socket must unindex the previous one.
4. **Sync host from party state** — call `syncRoomHostAfterJoin(room, authorization.hostPlayerId, !authorization.hostConnected)` after binding the player. Treat `data.isHost` only as an optional client/UI hint.
5. **Call back** with `{ ok: true, roomCode, playerId, resumeToken }` on success or `{ ok: false, error }` on failure.
6. The server-issued `resumeToken` must never be included in any broadcast room view sent to clients.
7. **After a rejoin**, re-check whether the match waits for a player who is still gone. If all players dropped, no further disconnect event will trigger that check. Use `createAbsentPlayerRecheck()` from `gameAuth.ts` (see Flip 7, Scout, Imposter).
8. **Never skip a player the moment they disconnect** — a page reload or a locked phone must not cost a turn or vote. Call `markPlayerDisconnected(player)` / `markPlayerConnected(Object.values(room.players), player)` where the connection state changes, let turn and quorum checks ask `isPlayerAbsent(player)` instead of `!player.connected`, and schedule the recheck on every disconnect.

> **Use the shared helpers** — `authorizePartyJoin`, `syncRoomHostAfterJoin`, `assignHost`, `restoreHostToFirstConnectedPlayer`, `normalizeJoinToken`, `normalizeStablePlayerId`, `readString`, `readFiniteNumber`, `readArrayIndex`, `getOwnPlayer`, `isPlayerAbsent`, `createAbsentPlayerRecheck`, and `createSocketIndex` are all exported from `apps/platform/server/party/gameAuth.ts`. Do not re-implement them per game.

### Socket Handler Validation and Authorization

- Type Socket.IO handler input as `unknown` on the server and validate shape before reading fields.
- Normalize required strings, validate enums/booleans/integers, and respond with `{ ok: false, error: 'Invalid request' }` for malformed payloads. Use `readString`/`readFiniteNumber`/`readArrayIndex` from `gameAuth.ts` rather than calling a string/number-only method (`.trim()`, `.toUpperCase()`, arithmetic, array indexing) directly on an unchecked field — Socket.IO does not validate a payload against the compile-time event types at runtime, and a wrong-typed field throws a `TypeError` that isn't caught anywhere in the dispatch path, crashing the entire process (see the `catch` guidance immediately below for the other half of this).
- Do not `catch (err) { instrumentation.finishError(); throw err; }` — that logs a metric and then re-raises, which is exactly the throw described above. Catch, finish instrumentation, and respond with a sanitized error instead.
- For host-only actions, re-sync host state from the active party first, then verify the socket index, room code, player id, `player.connected === true`, and `player.socketId === socket.id`.
- Do not trust client-provided `isHost` for authorization.
- Look up players by a client-supplied id with `getOwnPlayer(room.players, id)`, never `room.players[id]`: `'__proto__'` would resolve to `Object.prototype`.
- Use `createSocketIndex()` from `gameAuth.ts` for the game's socket→{roomCode, playerId} index rather than hand-rolling a `Map` — call it once per game module; each call returns its own private, isolated index.

### No Repeats and No Dead Ends

- **Content must not repeat for a party.** Create one `createPartyMemory()` per game module (`apps/platform/server/party/partyMemory.ts`), pass `memory(authorization.party)` into the room and draw with `pickUnseen()`. Add an item to the set when it is shown, not when the deck is dealt.
- **No step may wait forever for a connected but idle player.** Give the host a `skipWaiting` action that carries the phase and round it was meant for, so a late click cannot skip the next step. Use `SkipWaiting.vue` to name who is missing. For turns, use `SkipIdleTurn.vue`: it appears after 15 seconds and passes back the `turnKey` your server put into the view (see Flip 7 and Scout).
- **Typed guesses** should forgive case, articles and umlaut spelling. Use `toComparable` and `isOneTypoAway` from `apps/platform/server/party/guessMatch.ts` instead of comparing strings yourself.

### Rate Limiting

Once a socket is authorized into a room, its in-match gameplay events are otherwise unbounded — turn/phase checks stop a legitimate player from acting out of turn, but nothing stops a scripted client from calling the same event at an arbitrary rate. Rate-limit any event that is high-frequency or otherwise attacker-shaped (real-time input like drawing strokes, or any mutating action a client can call directly without waiting on a server round-trip).

Use `createSocketRateLimiter` from `apps/platform/server/observability/rateLimit.ts` — it owns the map and a self-pruning interval so each game doesn't have to hand-roll that bookkeeping:

```ts
import { createSocketRateLimiter } from '../../../../apps/platform/server/observability/rateLimit';

// One limiter can be shared across every event it should bound.
const gameplayRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 20 });

socket.on('someEvent', (data: unknown, cb: unknown) => {
  const respond = /* ... */;
  if (!gameplayRateLimit.check(socket.id)) {
    return respond({ ok: false, error: 'Too many requests — slow down' });
  }
  // ... handler logic ...
});
```

Check the limit before any room/auth lookup — rejecting cheaply on a flood matters more than the ordering of error messages. Pick a threshold well above any plausible legitimate rate (kritzelagent's stroke submission uses 10/second since each call is one completed pointer-up stroke, not a per-point event; turn-based actions bounded by phase checks use a more generous ~20/second so it never affects real play). See `apps/platform/__tests__/rateLimit.test.ts` for the primitive's own test coverage, and the socket handler tests of Flip 7, Imposter, Secret Signals or Kritzelagent for the per-game pattern.

### `cleanupMatch` Contract

- Remove the room/session mapped to the given matchKey.
- Remove socket indexes/session mappings associated with that room so stale sockets cannot pass later authorization checks — if using `createSocketIndex()`, call its `deleteForRoom(roomCode)`.
- Clean up any active timers, intervals, or scheduled tasks for that room — including any cleanup-timer map entry keyed by the room code itself; clear it here, not only when the timer fires.

### Server Logging

Reuse the platform logger helpers from `apps/platform/server/logging/` instead of adding a game-local logging dependency.

- Use `createComponentLogger('game-server', { gameId: definition.id })` for the namespace or module logger.
- Use `createSocketLogger(gameLogger, socket)` per connection so `socketId`, `sessionId`, and `playerId` are attached when available.
- Call `attachSocketEventDebugLogging(socket, socketLogger)` once per connection. It only emits catch-all event summaries when `LOG_SOCKET_EVENTS=true`.
- The platform logging behavior is controlled with `LOG_LEVEL`, `LOG_PRETTY`, and `LOG_SOCKET_EVENTS`.
- Log lifecycle events such as room creation, join/resume, host transfer, start/end, cleanup, and unexpected failures.
- Do not log secrets or hidden game data. Never include `resumeToken`, `joinToken`, `inviteCode`, auth headers, private hands/cards/words, or raw payload dumps in normal logs.

### Server Observability

Reuse the platform observability helpers from `apps/platform/server/observability/` for consistent metrics across all namespaces.

**Per-handler instrumentation** — wrap every callback-based event with `startSocketHandlerInstrumentation`. Socket acknowledgements are optional, so normalize missing callbacks to a no-op before wrapping:

```ts
import { startSocketHandlerInstrumentation } from '../../../../apps/platform/server/observability/socketHandlerMetrics';

socket.on('someEvent', (data: unknown, cb: unknown) => {
  const instrumentation = startSocketHandlerInstrumentation(namespace, 'someEvent', definition.id);
  const callback =
    typeof cb === 'function' ? (cb as (res: { ok: boolean; error?: string }) => void) : () => {};
  const respond = instrumentation.wrapCallback(callback);

  try {
    if (!isValidPayload(data)) return respond({ ok: false, error: 'Invalid request' });
    // ... handler logic ...
    return respond({ ok: true });
  } catch (err) {
    instrumentation.finishError();
    socketLogger.error({ err }, 'someEvent failed');
    return respond({ ok: false, error: 'Invalid action' });
  }
});
```

Outcome values: `ok` (success), `rejected` (expected validation failure), `failed` (unexpected server error). Do not `throw` for expected request failures; finish instrumentation and respond with a sanitized error.

**Namespace connection metrics** — call the connection and disconnect helpers once per connection:

```ts
import {
  recordNamespaceConnection,
  recordNamespaceDisconnect,
} from '../../../../apps/platform/server/observability/socketNamespaceMetrics';

nsp.on('connection', (socket) => {
  recordNamespaceConnection({ namespace, gameId }, nsp);

  socket.on('disconnect', () => {
    recordNamespaceDisconnect({ namespace, gameId }, nsp);
  });
});
```

This keeps the `platform_socket_connections_open` gauge and the `platform_socket_events_total` connection/disconnect counters consistent across all namespaces.

**Room gauges** — export `getRoomSnapshot()` (`{ roomCount, connectedPlayers }`) from `server/src/models/room.ts` and add it to `roomSnapshots` in `apps/platform/server/metrics/collectors.ts`. It feeds `platform_match_active` and `platform_room_players_connected`; `metrics.test.ts` fails if a registered game is missing.

---

## Step 4 — Implement the UI

### `ui-vue/src/App.vue`

The game's root component. It is always launched by `PlatformAdapter.vue` and connects to the game's Socket.IO namespace:

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { io, type Socket } from 'socket.io-client';

const props = withDefaults(
  defineProps<{
    wsNamespace?: string;
    sessionId?: string;
    playerName?: string;
    playerId?: string;
    joinToken?: string;
    isHost?: boolean;
  }>(),
  {
    wsNamespace: '/g/quiz-rush',
    sessionId: '',
    playerName: '',
    playerId: '',
    joinToken: '',
    isHost: false,
  }
);

const emit = defineEmits<{
  'phase-change': [phase: string];
}>();

let socket: Socket | undefined;

function emitAutoJoinRoom() {
  if (!socket?.connected || !props.sessionId) return;
  socket.emit(
    'autoJoinRoom',
    {
      sessionId: props.sessionId,
      name: props.playerName,
      playerId: props.playerId,
      joinToken: props.joinToken,
      isHost: props.isHost,
    },
    (res) => {
      if (!res.ok) console.error(res.error);
      // Initialize game state from response, including resumeToken.
    }
  );
}

onMounted(() => {
  socket = io(props.wsNamespace, {
    auth: {
      sessionId: props.sessionId,
      playerId: props.playerId,
      joinToken: props.joinToken,
    },
    autoConnect: false,
    transports: ['websocket', 'polling'],
  });
  socket.on('connect', emitAutoJoinRoom);
  socket.connect();
  // Listen for room updates, emit phase-change when relevant.
});

onBeforeUnmount(() => {
  socket?.off('connect', emitAutoJoinRoom);
  socket?.disconnect();
});
</script>
```

> **Key:** Emit `phase-change` with the value `'ended'` when the game is over. The `PlatformAdapter` watches for this to show the replay/return overlay.
>
> If you extract socket creation into a `useSocket()` composable, keep ownership explicit: the composable owns the socket and disconnects it in `onUnmounted()`. The owning `App.vue` remains responsible for unregistering its event listeners; do not duplicate socket ownership across both layers.
>
> **Required:** The `useSocket` composable must accept and forward `joinToken` in the socket `auth` object. Without it, `authorizePartyJoin` will reject the join. Every game's `useSocket` must also call `socket.disconnect()` in `onUnmounted()` to prevent socket leaks.

### `ui-vue/src/i18n/` (required)

Every game UI must be bilingual. Add `en.ts` (source of truth), `de.ts` (typed `: <Game>Messages` so missing keys fail typecheck) and `index.ts`:

```ts
import { registerGameMessages } from '@platform/i18n/gameMessages';
import { de } from './de';
import { en } from './en';

registerGameMessages('my-game', { en, de });
```

Import `./i18n` from `App.vue`, use `const { t } = useI18n()` and keys under your game id. Show server errors through `localizeError(message, 'my-game')` and add matching `my-game.errors.<slug>` keys. Word/question content must be per-locale: read `authorization.locale` from `authorizePartyJoin`, store it on the room, and load `<name>.<locale>.<ext>` files (copy both in the game's `scripts/copy-assets.mjs` for production builds). Run `pnpm typecheck:games` and the i18n parity test.

Also add the rules under your game id in `apps/platform/src/i18n/rules/{en,de}.ts` (one line per step, 3–6 short lines). `RulesButton` shows them in the party lobby and in the game's top bar; the parity test fails if a game has none.

### `ui-vue/src/PlatformAdapter.vue`

Wraps `App.vue` and adds the platform overlay (replay / return to lobby). Copy `games/scout/ui-vue/src/PlatformAdapter.vue` and change the accent class; it already has the dialog semantics, focus handling (`useModalDialog`) and the shared translations (`replay.*`) that every game needs. Its structure:

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import GameApp from './App.vue';
import ReplayWish from '@platform/components/ReplayWish.vue';
import { useModalDialog } from '@platform/composables/useModalDialog';

defineProps<{
  matchKey: string;
  playerId: string;
  playerName: string;
  namespace: string;
  joinToken?: string;
  isHost?: boolean;
  onReplayGame?: () => void;
  onReturnToLobby?: () => void;
  actionError?: string; // error from the platform's replay/lobby actions
}>();

const { t } = useI18n();
const gamePhase = ref('');
const gameEnded = computed(() => gamePhase.value === 'ended');
const dialogRef = ref<HTMLElement | null>(null);
useModalDialog(dialogRef);
</script>

<template>
  <div class="relative min-h-dvh">
    <GameApp
      :ws-namespace="namespace"
      :session-id="matchKey"
      :player-name="playerName"
      :player-id="playerId"
      :join-token="joinToken"
      :is-host="isHost"
      @phase-change="gamePhase = $event"
    />
    <div v-if="gameEnded" class="ui-overlay flex items-center justify-center">
      <div
        ref="dialogRef"
        class="ui-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('replay.title')"
      >
        <!-- Guests ask for another round here; everyone sees who did. -->
        <ReplayWish />
        <template v-if="isHost">
          <button type="button" class="ui-btn-primary" @click="onReplayGame?.()">
            {{ t('replay.playAgain') }}
          </button>
          <button type="button" class="ui-btn-secondary" @click="onReturnToLobby?.()">
            {{ t('replay.returnToLobby') }}
          </button>
          <p v-if="actionError" role="alert">{{ actionError }}</p>
        </template>
        <p v-else>{{ t('replay.waiting') }}</p>
      </div>
    </div>
  </div>
</template>
```

> **Important:** The platform passes `namespace` and `matchKey`; the game `App.vue` expects `wsNamespace` and `sessionId`. The adapter is responsible for mapping these correctly and forwarding `joinToken` for socket auth / `autoJoinRoom`.

---

## Step 5 — Register with the Platform

### 5a. Server Registry

Edit `apps/platform/server/registry/index.ts`:

```ts
import * as quizRush from '../../../../games/quiz-rush/server/src/index';

// Add to the module wrapper section:
const quizRushModule: GameServerModule = {
  definition: quizRush.definition,
  registerServer: (io, namespacePath) => quizRush.register(io, namespacePath),
  cleanupMatch: (matchKey) => quizRush.cleanupMatch(matchKey),
};

// Add to the registry map:
export const gameRegistry = new Map<string, GameServerModule>([
  // ... existing entries ...
  ['quiz-rush', quizRushModule], // ← add this
]);
```

### 5b. Client Registry

Edit `apps/platform/src/games/index.ts`:

```ts
// clientGameRegistry is a PlatformGameModule[] — add an entry to the array:
export const clientGameRegistry: PlatformGameModule[] = [
  // ... existing entries ...
  {
    definition: { id: 'quiz-rush', name: 'Quiz Rush', minPlayers: 3, maxPlayers: 10 },
    platformMeta: {
      icon: '⚡',
      gradFrom: '#3b0764',
      gradTo: '#111827',
      description: 'Fast trivia for party chaos',
      category: 'Trivia · Speed',
    },
    loadClient: () => import('@quiz-rush-ui/PlatformAdapter.vue'),
  },
];
```

Add the translated card texts under `games.quiz-rush` (`description` and `category`) in `apps/platform/src/i18n/messages/{en,de}.ts`.

### 5c. Vite Alias

Edit `apps/platform/vite.config.mts` — two changes:

**Add the UI alias:**

```ts
resolve: {
  alias: [
    // ... existing aliases ...
    { find: '@quiz-rush-ui', replacement: resolve(GAMES_ROOT, 'quiz-rush/ui-vue/src') },
  ],
},
```

**Wire `@shared/*` resolution into `sharedAliasPlugin()`:**

```ts
} else if (normalized.includes('/games/quiz-rush/')) {
  baseDir = resolve(GAMES_ROOT, 'quiz-rush/core/src');
}
```

> **Note:** `sharedAliasPlugin()` is **hardcoded** — every new game must add its own `else if` branch.

### 5d. Platform Vue Module Declaration

Edit `apps/platform/env.d.ts` so TypeScript recognizes the new adapter alias:

```ts
declare module '@quiz-rush-ui/PlatformAdapter.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent;
  export default component;
}
```

### 5e. Tailwind Source Scan and Accent Token

The platform's `main.css` already scans all game UI source with these global directives:

```css
@source "../../../../games/*/ui-vue/src/**/*.vue";
@source "../../../../games/*/ui-vue/src/**/*.ts";
```

No per-game `@source` directive is required while those globs remain in place.

Add your game's accent color token inside `@theme`:

```css
--color-quiz-rush: #7c3aed;
--color-quiz-rush-hover: #6d28d9;
--color-quiz-rush-muted: rgba(124, 58, 237, 0.12);
```

This makes `bg-quiz-rush`, `text-quiz-rush`, `border-quiz-rush`, etc. available. Also add `.ui-btn-primary[class*='bg-quiz-rush']` to the selector list in `main.css` that removes the platform's orange gradient. `ui-btn-primary` has a dark label; if your accent is too dark for it, set `color: white` next to your background.

Avoid Tailwind `!important` utility overrides such as `!bg-quiz-rush`; prefer scoped `<style>` classes in the Vue component when a shared component needs game-specific styling.

### 5f. pnpm Workspace

The workspace is already configured via the glob `'games/*'` in `pnpm-workspace.yaml`, so no changes are needed.

### 5g. Dockerfile

Edit the root `Dockerfile` and add your game's `package.json` to the manifest-copy layer **before** `RUN pnpm install`, in **both** stages (builder and runtime). This is required so `pnpm install --frozen-lockfile` can resolve the workspace package (the lockfile always references every workspace member):

```dockerfile
# ... existing games ...
COPY games/quiz-rush/package.json games/quiz-rush/
```

> **Why:** Docker builds the manifest layer before copying source. If the directory is missing at `pnpm install` time, pnpm will abort with `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR` or a workspace resolution error even though the lockfile was generated with the package present.

### 5h. Game Typecheck List

Add your game id to the `games` array in `apps/platform/scripts/typecheck-games.cjs`. The list is hardcoded: a missing entry means `pnpm typecheck:games` passes without ever checking your UI.

### 5i. Content Assets

Only needed if the server reads files such as `server/data/questions.<locale>.csv`; `tsc` does not copy them.

- Add `games/quiz-rush/scripts/copy-assets.mjs` (copy the one from `games/bluff-quiz/`) and append it to the root `build` script.
- Add one `test -s` line per file to the "Verify per-locale content assets" step in `.github/workflows/ci.yml`.

---

## Step 6 — Design System

Use the platform's design tokens and shared component classes. Do not define custom CSS variables outside your game's Vue components. Everything in `apps/platform/src/styles/main.css` is available globally.

### Design Tokens

| Category     | Token names                                                                       |
| ------------ | --------------------------------------------------------------------------------- |
| Surfaces     | `canvas`, `shell`, `panel`, `card`, `elevated`                                    |
| Text         | `foreground`, `muted`, `muted-foreground`                                         |
| Borders      | `border`, `border-strong`, `ring`                                                 |
| Platform     | `accent` (orange `#f97316`)                                                       |
| Game accents | one per game, e.g. `blackout`, `signals`, `krakelpost` (full list in `CLAUDE.md`) |
| Semantic     | `danger`, `success`, `warning` (+ `-muted` variants)                              |

Use `bg-canvas`, `text-foreground`, `border-border`, etc. directly in your templates.

### Shared Component Classes

| Class                                       | Purpose                      |
| ------------------------------------------- | ---------------------------- |
| `ui-shell-header`                           | Top navigation bar           |
| `ui-panel`                                  | Content panel                |
| `ui-overlay`                                | Full-screen overlay backdrop |
| `ui-dialog`                                 | Centered dialog box          |
| `ui-btn-primary`                            | Primary action button        |
| `ui-btn-secondary`                          | Secondary action button      |
| `ui-btn-ghost`                              | Ghost / tertiary button      |
| `ui-btn-danger`                             | Destructive action button    |
| `ui-btn-lg`                                 | Larger size for main actions |
| `ui-input`                                  | Text input field             |
| `ui-badge`                                  | Status badge                 |
| `ui-stepper-btn`                            | Numeric stepper button       |
| `ui-section-label`                          | Section heading label        |
| `ui-game-card` / `ui-game-card-selected`    | Lobby game cards             |
| `ui-game-card-banner` / `ui-game-card-body` | Lobby card sections          |
| `ui-player-list` / `ui-player-item`         | Party player rows            |
| `ui-avatar`                                 | Player avatar                |
| `ui-tab-group` / `ui-tab`                   | Tab controls                 |
| `ui-progress-track` / `ui-progress-fill`    | Progress bar                 |

These classes are defined in `@layer components` and are available in all game Vue files without any import.

### Small Screens and Large Fonts

Every screen must work at 320 px width, also with the browser font size at 200 %.

- Let rows wrap (`flex-wrap`), and give player names `min-w-0 wrap-anywhere` instead of truncating them.
- Cap side padding in pixels, e.g. `p-[min(1.5rem,24px)]`, so it does not grow with the font size.
- Use `minmax(0, 1fr)` or `grid-cols-1` for grids whose content can be wider than the screen.
- Use the class `min-h-dvh` for a full-height screen. `GameView.vue` subtracts the space of the fixed Leave/language controls from it; a plain `100dvh` pushes the bottom buttons off the screen.

---

## Step 7 — Add Documentation

Create `games/quiz-rush/docs/` with:

- **`api.md`** — Socket.IO events, payloads, and server responses.
- **`architecture.md`** — Game phases, state machine, and design decisions.
- Include a short operational note in one of those docs that lists the important lifecycle logs and the private fields that must never appear in logs.

Then add the game to the shared docs: `CLAUDE.md`, `README.md`, `docs/rules-audit.md`, `docs/observability-metrics.md` (label values), and the rate-limit table in `docs/deployment.md`.

---

## Step 8 — Add Tests

### Unit Tests

Create `games/quiz-rush/__tests__/` with Vitest test files. Register the project in `vitest.projects.ts`:

```ts
export const quizRushProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'quiz-rush/core/src') }],
  },
  test: {
    name: 'quiz-rush',
    include: ['games/quiz-rush/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

// Add to allProjects:
export const allProjects = [
  // ... existing projects ...
  quizRushProject, // ← add this
];
```

Add a root script in `package.json` for targeted runs:

```json
"test:quiz-rush": "vitest run --project quiz-rush",
"lint:quiz-rush": "eslint games/quiz-rush --cache --max-warnings 0"
```

Add the game id to `apps/platform/__tests__/i18nParity.test.ts`, its register function to `apps/platform/__tests__/gameReconnect.test.ts` and its name to `apps/platform/e2e/home-library.spec.ts`; these lists are maintained by hand.

`apps/platform/__tests__/gameContracts.test.ts` picks up every registered game by itself: it sends malformed payloads to all handlers and checks that only the host can change settings and start. Name one host-only setting of your game in its `HOST_SETTINGS` list (or `null`). To drive a match through your handlers without a network, use `startMatch` from `apps/platform/__tests__/helpers/gameMatch.ts`; `matchFlow.test.ts` shows whole matches.

### E2E Tests

Create `games/quiz-rush/e2e/game.spec.ts`. E2E tests run via the platform flow:

```ts
import { test, expect, type Page } from '@playwright/test';

async function createParty(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Host a Party' }).click();
  const form = page.locator('form');
  await form.getByLabel('Your Name').fill(name);
  await form.getByRole('button', { name: 'Create Party', exact: true }).click();
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
  return page.url().split('/party/')[1]?.split('/')[0] ?? '';
}

async function joinParty(page: Page, name: string, code: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Join with Code' }).click();
  const form = page.locator('form');
  await form.getByLabel('Your Name').fill(name);
  await form.getByLabel('Invite Code').fill(code);
  await form.getByRole('button', { name: 'Join Party', exact: true }).click();
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
}

async function launchGame(host: Page, gameName: RegExp): Promise<void> {
  await host.getByRole('button', { name: gameName }).click();
  await host.getByRole('button', { name: 'Launch Game' }).click();
  await host.waitForURL(/\/game\//);
}

test.describe('Quiz Rush via Platform', () => {
  test('host can start a game', async ({ browser }) => {
    // Create contexts, create party, join, launch, assert game loaded
  });
});
```

The Playwright config at `playwright.config.ts` automatically picks up `games/*/e2e/**/*.spec.ts`. It starts its own server and client on ports 3100 and 5273 (change them with `E2E_API_PORT` and `E2E_CLIENT_PORT`), so a running `pnpm dev` does not interfere.

### E2E Timing Shortcut

If your game has timers that would make E2E tests slow, add an `IS_E2E` flag:

```ts
// server/src/config/constants.ts
export const IS_E2E = process.env.E2E_TESTS === '1';
export const TIMER_MS = IS_E2E ? 2_000 : 60_000;
```

The Playwright config passes `E2E_TESTS=1` to the server automatically.

---

## Checklist

- [ ] `games/quiz-rush/` directory structure created
- [ ] `core/src/` — types, constants, events defined
- [ ] `server/src/index.ts` — exports `definition`, `register()`, `cleanupMatch()`
- [ ] `server/src/` — `autoJoinRoom` handler validates unknown payloads, authorizes `joinToken`, handles `sessionId`/`playerId`, and derives host from party state (not client `isHost`)
- [ ] `server/src/` — shared logger helpers from `apps/platform/server/logging/` are used
- [ ] `server/src/` — lifecycle logs exist for join/resume/start/end/cleanup without secrets or raw payload dumps (`resumeToken`, `joinToken`, `inviteCode` must not appear)
- [ ] `server/src/` — `startSocketHandlerInstrumentation` used for all callback-bearing events, including no-callback events via a no-op ack
- [ ] `server/src/` — `recordNamespaceConnection` / `recordNamespaceDisconnect` called on connect/disconnect
- [ ] `ui-vue/src/App.vue` — connects to namespace, emits `phase-change`
- [ ] `ui-vue/src/PlatformAdapter.vue` — wraps App.vue with platform overlay
- [ ] `ui-vue/tsconfig.json` — paths include `@shared/*`
- [ ] `apps/platform/server/registry/index.ts` — game registered
- [ ] `apps/platform/server/metrics/collectors.ts` — `getRoomSnapshot()` added
- [ ] `apps/platform/src/games/index.ts` — client module registered
- [ ] `apps/platform/src/i18n/messages/{en,de}.ts` — card description and category added
- [ ] `apps/platform/vite.config.mts` — UI alias + `@shared` plugin entry added
- [ ] `apps/platform/env.d.ts` — adapter alias module declaration added
- [ ] `apps/platform/src/styles/main.css` — global game `@source` globs still cover the new UI, accent color tokens and the `ui-btn-primary` selector are added
- [ ] `Dockerfile` — `COPY games/{id}/package.json games/{id}/` added to both manifest layers
- [ ] `apps/platform/scripts/typecheck-games.cjs` — game id added
- [ ] Content files (if any) — copied by the root `build` script and checked in `.github/workflows/ci.yml`
- [ ] Translated content files added to `PARALLEL_FILES` in `gameContent.test.ts`
- [ ] `i18nParity.test.ts`, `gameReconnect.test.ts`, `gameContracts.test.ts` and `home-library.spec.ts` — game added
- [ ] `apps/platform/src/i18n/rules/{en,de}.ts` — rules added
- [ ] Shared docs listed in Step 7 — game added
- [ ] `vitest.projects.ts` — test project added
- [ ] `package.json` — `test:{game-id}` and `lint:{game-id}` scripts added
- [ ] `pnpm install` — no errors
- [ ] `pnpm lint` — passes
- [ ] `pnpm typecheck` and `pnpm typecheck:games` — pass
- [ ] `pnpm test` — unit tests pass
- [ ] `pnpm test:e2e` — E2E tests pass
