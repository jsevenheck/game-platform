import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';

const GAMES_ROOT = resolve(__dirname, 'games');

export const platformProject = {
  // Component tests import .vue files.
  plugins: [vue()],
  test: {
    name: 'platform',
    include: ['apps/platform/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const blackoutProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'blackout/core/src') }],
  },
  test: {
    name: 'blackout',
    include: ['games/blackout/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const imposterProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'imposter/core/src') }],
  },
  test: {
    name: 'imposter',
    include: ['games/imposter/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const secretSignalsProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'secret-signals/core/src') }],
  },
  test: {
    name: 'secret-signals',
    include: ['games/secret-signals/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const flip7Project = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'flip7/core/src') }],
  },
  test: {
    name: 'flip7',
    include: ['games/flip7/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const scoutProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'scout/core/src') }],
  },
  test: {
    name: 'scout',
    include: ['games/scout/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const estimateProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'estimate/core/src') }],
  },
  test: {
    name: 'estimate',
    include: ['games/estimate/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const kritzelagentProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'kritzelagent/core/src') }],
  },
  test: {
    name: 'kritzelagent',
    include: ['games/kritzelagent/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const herdMentalityProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'herd-mentality/core/src') }],
  },
  test: {
    name: 'herd-mentality',
    include: ['games/herd-mentality/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const bluffQuizProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'bluff-quiz/core/src') }],
  },
  test: {
    name: 'bluff-quiz',
    include: ['games/bluff-quiz/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const krakelpostProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'krakelpost/core/src') }],
  },
  test: {
    name: 'krakelpost',
    include: ['games/krakelpost/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const fingerzeigProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'fingerzeig/core/src') }],
  },
  test: {
    name: 'fingerzeig',
    include: ['games/fingerzeig/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const peilungProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'peilung/core/src') }],
  },
  test: {
    name: 'peilung',
    include: ['games/peilung/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const wortsperreProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'wortsperre/core/src') }],
  },
  test: {
    name: 'wortsperre',
    include: ['games/wortsperre/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const pinselblitzProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'pinselblitz/core/src') }],
  },
  test: {
    name: 'pinselblitz',
    include: ['games/pinselblitz/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const tierlistProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'tierlist/core/src') }],
  },
  test: {
    name: 'tierlist',
    include: ['games/tierlist/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const zeitstrahlProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(GAMES_ROOT, 'zeitstrahl/core/src') }],
  },
  test: {
    name: 'zeitstrahl',
    include: ['games/zeitstrahl/__tests__/**/*.test.ts'],
    environment: 'node',
    globals: true,
    clearMocks: true,
  },
};

export const allProjects = [
  platformProject,
  blackoutProject,
  imposterProject,
  secretSignalsProject,
  flip7Project,
  scoutProject,
  estimateProject,
  kritzelagentProject,
  herdMentalityProject,
  bluffQuizProject,
  krakelpostProject,
  fingerzeigProject,
  peilungProject,
  wortsperreProject,
  pinselblitzProject,
  tierlistProject,
  zeitstrahlProject,
];
