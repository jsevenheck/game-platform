export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 16;
export const DEFAULT_INFILTRATOR_COUNT = 1;
/**
 * The vote-resolution logic can only ever mark ONE player per round as
 * "caught," and there is no mechanism to accumulate catches of separate
 * infiltrators across rounds — so civilians can only ever win when the room
 * has at most one infiltrator. 0 ("paranoia mode" — no infiltrator at all)
 * is unaffected. Keep the lobby UI's stepper and the server's
 * `setInfiltratorCount` validation both bounded by this constant.
 */
export const MAX_INFILTRATOR_COUNT = 1;
/** Votes needed before the host may close the vote without the missing ones. */
export const MIN_VOTES_TO_SKIP = 1;
export const DESCRIPTION_MAX_LENGTH = 30;
export const DEFAULT_DISCUSSION_DURATION_MS = 90_000; // 90 seconds
export const MIN_DISCUSSION_DURATION_MS = 30_000;
export const MAX_DISCUSSION_DURATION_MS = 180_000;
export const DISCUSSION_DURATION_STEP_MS = 15_000;
export const GUESS_TIMEOUT_MS = 30_000; // 30 seconds for infiltrator to guess
export const DEFAULT_TARGET_SCORE = 5;
export const MIN_TARGET_SCORE = 3;
export const MAX_TARGET_SCORE = 15;
export const WORD_MAX_LENGTH = 40;

export const DEFAULT_WORD_LIBRARY_EN: string[] = [
  'Apple',
  'Beach',
  'Castle',
  'Dragon',
  'Elephant',
  'Forest',
  'Guitar',
  'Hammer',
  'Island',
  'Jungle',
  'Lighthouse',
  'Mountain',
  'Ocean',
  'Piano',
  'Rocket',
  'Sunset',
  'Treasure',
  'Umbrella',
  'Volcano',
  'Waterfall',
  'Astronaut',
  'Butterfly',
  'Candle',
  'Diamond',
  'Fireworks',
  'Glacier',
  'Horizon',
  'Iceberg',
  'Jellyfish',
  'Lantern',
  'Meteor',
  'Fog',
  'Pyramid',
  'Rainbow',
  'Satellite',
  'Thunder',
  'Universe',
  'Wizard',
  'Northern Lights',
  'Blizzard',
  'Giraffe',
  'Sailboat',
  'Spider Web',
  'Trampoline',
  'Cactus',
  'Penguin',
  'Labyrinth',
  'Compass',
  'Library',
  'Thermometer',
];

export const DEFAULT_WORD_LIBRARY: string[] = [
  'Apfel',
  'Strand',
  'Schloss',
  'Drachen',
  'Elefant',
  'Wald',
  'Gitarre',
  'Hammer',
  'Insel',
  'Dschungel',
  'Leuchtturm',
  'Berg',
  'Ozean',
  'Klavier',
  'Rakete',
  'Sonnenuntergang',
  'Schatz',
  'Regenschirm',
  'Vulkan',
  'Wasserfall',
  'Astronaut',
  'Schmetterling',
  'Kerze',
  'Diamant',
  'Feuerwerk',
  'Gletscher',
  'Horizont',
  'Eisberg',
  'Qualle',
  'Laterne',
  'Meteor',
  'Nebel',
  'Pyramide',
  'Regenbogen',
  'Satellit',
  'Donner',
  'Universum',
  'Zauberer',
  'Polarlichter',
  'Schneesturm',
  'Giraffe',
  'Segelboot',
  'Spinnennetz',
  'Trampolin',
  'Kaktus',
  'Pinguin',
  'Labyrinth',
  'Kompass',
  'Bibliothek',
  'Thermometer',
];
