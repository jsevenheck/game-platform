import type { Server } from 'socket.io';

export interface GameServerModule {
  definition: {
    id: string;
    name: string;
    minPlayers: number;
    maxPlayers: number;
  };
  /** Register Socket.IO handlers for the game on the given namespace path */
  registerServer: (io: Server, namespacePath: string) => void;
  /** Tear down the game room associated with the given matchKey */
  cleanupMatch: (matchKey: string) => void;
}

// ─── Blackout ─────────────────────────────────────────────────────────────────

import {
  definition as blackoutDef,
  register as blackoutRegister,
  cleanupMatch as blackoutCleanup,
} from '../../../../games/blackout/server/src/index';

const blackoutModule: GameServerModule = {
  definition: blackoutDef,
  registerServer(io: Server, namespacePath: string) {
    blackoutRegister(io, namespacePath);
  },
  cleanupMatch: blackoutCleanup,
};

// ─── Imposter ─────────────────────────────────────────────────────────────────

import {
  definition as imposterDef,
  register as imposterRegister,
  cleanupMatch as imposterCleanup,
} from '../../../../games/imposter/server/src/index';

const imposterModule: GameServerModule = {
  definition: imposterDef,
  registerServer(io: Server, namespacePath: string) {
    imposterRegister(io, namespacePath);
  },
  cleanupMatch: imposterCleanup,
};

// ─── Secret Signals ───────────────────────────────────────────────────────────

import {
  definition as secretSignalsDef,
  register as secretSignalsRegister,
  cleanupMatch as secretSignalsCleanup,
} from '../../../../games/secret-signals/server/src/index';

const secretSignalsModule: GameServerModule = {
  definition: secretSignalsDef,
  registerServer(io: Server, namespacePath: string) {
    secretSignalsRegister(io, namespacePath);
  },
  cleanupMatch: secretSignalsCleanup,
};

// ─── Flip 7 ───────────────────────────────────────────────────────────────────

import {
  definition as flip7Def,
  register as flip7Register,
  cleanupMatch as flip7Cleanup,
} from '../../../../games/flip7/server/src/index';

const flip7Module: GameServerModule = {
  definition: flip7Def,
  registerServer(io: Server, namespacePath: string) {
    flip7Register(io, namespacePath);
  },
  cleanupMatch: flip7Cleanup,
};

// ─── Scout ────────────────────────────────────────────────────────────────────

import {
  definition as scoutDef,
  register as scoutRegister,
  cleanupMatch as scoutCleanup,
} from '../../../../games/scout/server/src/index';

const scoutModule: GameServerModule = {
  definition: scoutDef,
  registerServer(io: Server, namespacePath: string) {
    scoutRegister(io, namespacePath);
  },
  cleanupMatch: scoutCleanup,
};

// ─── Estimate ─────────────────────────────────────────────────────────────────

import {
  definition as estimateDef,
  register as estimateRegister,
  cleanupMatch as estimateCleanup,
} from '../../../../games/estimate/server/src/index';

const estimateModule: GameServerModule = {
  definition: estimateDef,
  registerServer(io: Server, namespacePath: string) {
    estimateRegister(io, namespacePath);
  },
  cleanupMatch: estimateCleanup,
};

// ─── Kritzelagent ──────────────────────────────────────────────────────────────

import {
  definition as kritzelagentDef,
  register as kritzelagentRegister,
  cleanupMatch as kritzelagentCleanup,
} from '../../../../games/kritzelagent/server/src/index';

const kritzelagentModule: GameServerModule = {
  definition: kritzelagentDef,
  registerServer(io: Server, namespacePath: string) {
    kritzelagentRegister(io, namespacePath);
  },
  cleanupMatch: kritzelagentCleanup,
};

// ─── Herd Mentality ────────────────────────────────────────────────────────────

import {
  definition as herdMentalityDef,
  register as herdMentalityRegister,
  cleanupMatch as herdMentalityCleanup,
} from '../../../../games/herd-mentality/server/src/index';

const herdMentalityModule: GameServerModule = {
  definition: herdMentalityDef,
  registerServer(io: Server, namespacePath: string) {
    herdMentalityRegister(io, namespacePath);
  },
  cleanupMatch: herdMentalityCleanup,
};

// ─── Bluff Quiz ────────────────────────────────────────────────────────────────

import {
  definition as bluffQuizDef,
  register as bluffQuizRegister,
  cleanupMatch as bluffQuizCleanup,
} from '../../../../games/bluff-quiz/server/src/index';

const bluffQuizModule: GameServerModule = {
  definition: bluffQuizDef,
  registerServer(io: Server, namespacePath: string) {
    bluffQuizRegister(io, namespacePath);
  },
  cleanupMatch: bluffQuizCleanup,
};

// ─── Krakelpost ────────────────────────────────────────────────────────────────

import {
  definition as krakelpostDef,
  register as krakelpostRegister,
  cleanupMatch as krakelpostCleanup,
} from '../../../../games/krakelpost/server/src/index';

const krakelpostModule: GameServerModule = {
  definition: krakelpostDef,
  registerServer(io: Server, namespacePath: string) {
    krakelpostRegister(io, namespacePath);
  },
  cleanupMatch: krakelpostCleanup,
};

// ─── Fingerzeig ────────────────────────────────────────────────────────────────

import {
  definition as fingerzeigDef,
  register as fingerzeigRegister,
  cleanupMatch as fingerzeigCleanup,
} from '../../../../games/fingerzeig/server/src/index';

const fingerzeigModule: GameServerModule = {
  definition: fingerzeigDef,
  registerServer(io: Server, namespacePath: string) {
    fingerzeigRegister(io, namespacePath);
  },
  cleanupMatch: fingerzeigCleanup,
};

// ─── Peilung ────────────────────────────────────────────────────────────────

import {
  definition as peilungDef,
  register as peilungRegister,
  cleanupMatch as peilungCleanup,
} from '../../../../games/peilung/server/src/index';

const peilungModule: GameServerModule = {
  definition: peilungDef,
  registerServer(io: Server, namespacePath: string) {
    peilungRegister(io, namespacePath);
  },
  cleanupMatch: peilungCleanup,
};

// ─── Wortsperre ────────────────────────────────────────────────────────────────

import {
  definition as wortsperreDef,
  register as wortsperreRegister,
  cleanupMatch as wortsperreCleanup,
} from '../../../../games/wortsperre/server/src/index';

const wortsperreModule: GameServerModule = {
  definition: wortsperreDef,
  registerServer(io: Server, namespacePath: string) {
    wortsperreRegister(io, namespacePath);
  },
  cleanupMatch: wortsperreCleanup,
};

// ─── Pinselblitz ────────────────────────────────────────────────────────────────

import {
  definition as pinselblitzDef,
  register as pinselblitzRegister,
  cleanupMatch as pinselblitzCleanup,
} from '../../../../games/pinselblitz/server/src/index';

const pinselblitzModule: GameServerModule = {
  definition: pinselblitzDef,
  registerServer(io: Server, namespacePath: string) {
    pinselblitzRegister(io, namespacePath);
  },
  cleanupMatch: pinselblitzCleanup,
};

// ─── Tierlist ────────────────────────────────────────────────────────────────

import {
  definition as tierlistDef,
  register as tierlistRegister,
  cleanupMatch as tierlistCleanup,
} from '../../../../games/tierlist/server/src/index';

const tierlistModule: GameServerModule = {
  definition: tierlistDef,
  registerServer(io: Server, namespacePath: string) {
    tierlistRegister(io, namespacePath);
  },
  cleanupMatch: tierlistCleanup,
};

// ─── Zeitstrahl ────────────────────────────────────────────────────────────────

import {
  definition as zeitstrahlDef,
  register as zeitstrahlRegister,
  cleanupMatch as zeitstrahlCleanup,
} from '../../../../games/zeitstrahl/server/src/index';

const zeitstrahlModule: GameServerModule = {
  definition: zeitstrahlDef,
  registerServer(io: Server, namespacePath: string) {
    zeitstrahlRegister(io, namespacePath);
  },
  cleanupMatch: zeitstrahlCleanup,
};

export const gameRegistry = new Map<string, GameServerModule>([
  ['blackout', blackoutModule],
  ['imposter', imposterModule],
  ['secret-signals', secretSignalsModule],
  ['flip7', flip7Module],
  ['scout', scoutModule],
  ['estimate', estimateModule],
  ['kritzelagent', kritzelagentModule],
  ['herd-mentality', herdMentalityModule],
  ['bluff-quiz', bluffQuizModule],
  ['krakelpost', krakelpostModule],
  ['fingerzeig', fingerzeigModule],
  ['peilung', peilungModule],
  ['wortsperre', wortsperreModule],
  ['pinselblitz', pinselblitzModule],
  ['tierlist', tierlistModule],
  ['zeitstrahl', zeitstrahlModule],
]);

export function getGame(gameId: string): GameServerModule | undefined {
  return gameRegistry.get(gameId);
}
