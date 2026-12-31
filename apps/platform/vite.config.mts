import { defineConfig, type Plugin, type PluginOption } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const GAMES_ROOT = resolve(ROOT_DIR, '../../games');

/**
 * Resolves `@shared/*` imports to the correct game's `core/src/` directory
 * based on which game directory the importing file lives in.
 */
function sharedAliasPlugin(): Plugin {
  return {
    name: 'shared-alias',
    async resolveId(source, importer) {
      if (!source.startsWith('@shared')) return null;
      if (!importer) return null;
      const normalized = importer.replace(/\\/g, '/');
      const subpath = source.replace(/^@shared\/?/, '');
      let baseDir: string | undefined;
      if (normalized.includes('/games/blackout/')) {
        baseDir = resolve(GAMES_ROOT, 'blackout/core/src');
      } else if (normalized.includes('/games/imposter/')) {
        baseDir = resolve(GAMES_ROOT, 'imposter/core/src');
      } else if (normalized.includes('/games/secret-signals/')) {
        baseDir = resolve(GAMES_ROOT, 'secret-signals/core/src');
      } else if (normalized.includes('/games/flip7/')) {
        baseDir = resolve(GAMES_ROOT, 'flip7/core/src');
      } else if (normalized.includes('/games/scout/')) {
        baseDir = resolve(GAMES_ROOT, 'scout/core/src');
      } else if (normalized.includes('/games/estimate/')) {
        baseDir = resolve(GAMES_ROOT, 'estimate/core/src');
      } else if (normalized.includes('/games/kritzelagent/')) {
        baseDir = resolve(GAMES_ROOT, 'kritzelagent/core/src');
      } else if (normalized.includes('/games/herd-mentality/')) {
        baseDir = resolve(GAMES_ROOT, 'herd-mentality/core/src');
      } else if (normalized.includes('/games/bluff-quiz/')) {
        baseDir = resolve(GAMES_ROOT, 'bluff-quiz/core/src');
      } else if (normalized.includes('/games/krakelpost/')) {
        baseDir = resolve(GAMES_ROOT, 'krakelpost/core/src');
      } else if (normalized.includes('/games/fingerzeig/')) {
        baseDir = resolve(GAMES_ROOT, 'fingerzeig/core/src');
      } else if (normalized.includes('/games/peilung/')) {
        baseDir = resolve(GAMES_ROOT, 'peilung/core/src');
      } else if (normalized.includes('/games/wortsperre/')) {
        baseDir = resolve(GAMES_ROOT, 'wortsperre/core/src');
      } else if (normalized.includes('/games/pinselblitz/')) {
        baseDir = resolve(GAMES_ROOT, 'pinselblitz/core/src');
      } else if (normalized.includes('/games/tierlist/')) {
        baseDir = resolve(GAMES_ROOT, 'tierlist/core/src');
      } else if (normalized.includes('/games/zeitstrahl/')) {
        baseDir = resolve(GAMES_ROOT, 'zeitstrahl/core/src');
      }
      if (!baseDir) return null;
      // Delegate to Vite's resolver so .ts / index.ts extensions are handled
      const resolved = await this.resolve('./' + subpath, resolve(baseDir, '_placeholder.ts'), {
        skipSelf: true,
      });
      return resolved;
    },
  };
}

export default defineConfig({
  plugins: [sharedAliasPlugin(), ...(tailwindcss() as PluginOption[]), vue()],
  resolve: {
    alias: [
      // Platform source alias
      { find: '@platform', replacement: resolve(ROOT_DIR, 'src') },
      // Game UI aliases — allow importing game adapters by short name
      { find: '@blackout-ui', replacement: resolve(GAMES_ROOT, 'blackout/ui-vue/src') },
      { find: '@imposter-ui', replacement: resolve(GAMES_ROOT, 'imposter/ui-vue/src') },
      { find: '@secret-signals-ui', replacement: resolve(GAMES_ROOT, 'secret-signals/ui-vue/src') },
      { find: '@flip7-ui', replacement: resolve(GAMES_ROOT, 'flip7/ui-vue/src') },
      { find: '@scout-ui', replacement: resolve(GAMES_ROOT, 'scout/ui-vue/src') },
      { find: '@estimate-ui', replacement: resolve(GAMES_ROOT, 'estimate/ui-vue/src') },
      { find: '@kritzelagent-ui', replacement: resolve(GAMES_ROOT, 'kritzelagent/ui-vue/src') },
      { find: '@herd-mentality-ui', replacement: resolve(GAMES_ROOT, 'herd-mentality/ui-vue/src') },
      { find: '@bluff-quiz-ui', replacement: resolve(GAMES_ROOT, 'bluff-quiz/ui-vue/src') },
      { find: '@krakelpost-ui', replacement: resolve(GAMES_ROOT, 'krakelpost/ui-vue/src') },
      { find: '@fingerzeig-ui', replacement: resolve(GAMES_ROOT, 'fingerzeig/ui-vue/src') },
      { find: '@peilung-ui', replacement: resolve(GAMES_ROOT, 'peilung/ui-vue/src') },
      { find: '@wortsperre-ui', replacement: resolve(GAMES_ROOT, 'wortsperre/ui-vue/src') },
      { find: '@pinselblitz-ui', replacement: resolve(GAMES_ROOT, 'pinselblitz/ui-vue/src') },
      { find: '@tierlist-ui', replacement: resolve(GAMES_ROOT, 'tierlist/ui-vue/src') },
      { find: '@zeitstrahl-ui', replacement: resolve(GAMES_ROOT, 'zeitstrahl/ui-vue/src') },
    ],
    // Force a single copy of shared framework deps across platform + game code
    dedupe: ['vue', 'pinia', 'vue-router', 'vue-i18n'],
  },
  server: {
    port: 5173,
    proxy: {
      '/socket.io': {
        target: `http://localhost:${process.env.API_PORT ?? 3000}`,
        ws: true,
        changeOrigin: true,
      },
      '/api': {
        target: `http://localhost:${process.env.API_PORT ?? 3000}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'pinia', test: /node_modules[\\/]pinia[\\/]/ }],
        },
      },
    },
  },
});
