// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day cycle (dawn to dawn) in seconds of play. */
export const DAY_LENGTH = 90;
/** timeOfDay 0..1: 0 dawn, 0.55 dusk begins, 0.68 night begins, 1.0 next dawn. */
export const DUSK_START = 0.55;
export const NIGHT_START = 0.68;

export const PLAYER = {
  radius: 16,
  speed: 235,
  attackRange: 72,
  attackArc: 1.9,
  attackCooldown: 0.45,
  swingTime: 0.22,
  gatherRange: 52,
  gatherCooldown: 0.38,
};

export const ISLAND = { cx: 640, cy: 380, rx: 565, ry: 300, margin: 26 };

export const COSTS = {
  fire: { wood: 5, stone: 2 },
  shelter: { wood: 8, stone: 4 },
};

/** How much each food restores, in hunger points. */
export const FOOD = { berries: 25, meat: 35 };
/** Hunger drains from full to empty in this many seconds. */
export const HUNGER_SECONDS = 150;
/** Health lost per second while starving; health regained per second near a lit fire. */
export const STARVE_RATE = 3;
export const FIRE_HEAL_RATE = 2.5;
export const FIRE_RADIUS = 150;
export const FIRE_LIGHT = 190;
/** Wolves keep this far from a lit campfire. */
export const WOLF_FIRE_KEEPOUT = 165;

export const WOLF = {
  radius: 18,
  speed: 208,
  hp: 3,
  bite: 10,
  biteCooldown: 1.0,
  attackRange: 34,
};

export const RESOURCE = {
  tree: { amount: 4, yield: 'wood', respawn: 3 },
  rock: { amount: 3, yield: 'stone', respawn: 2 },
  bush: { amount: 3, yield: 'berries', respawn: 2 },
};

export const PALETTE = {
  backdrop: '#0a1220',
  waterDeep: '#123a5e',
  water: '#1b5a86',
  waterLine: '#2f7fb0',
  sand: '#d9c184',
  sandDark: '#c4a96a',
  grass: '#5d8a3c',
  grassDark: '#4a7030',
  grassLight: '#6f9c48',
  tree: '#2f6b2a',
  treeLight: '#3f8a35',
  trunk: '#6b4a2b',
  rock: '#8d9299',
  rockDark: '#6e737a',
  bush: '#3e7d33',
  berry: '#d43d4e',
  player: '#e8b04b',
  playerShirt: '#2e7f9e',
  wolf: '#3a3f4a',
  wolfEye: '#ffd23d',
  fire: '#ff9a2e',
  fireCore: '#ffe08a',
  shelter: '#8a5a33',
  shelterRoof: '#6e4525',
  hudBg: 'rgba(8, 14, 24, 0.72)',
  hudBorder: 'rgba(255, 255, 255, 0.18)',
  text: '#f2f5f0',
  muted: '#aab6a4',
  health: '#e5484d',
  healthGood: '#57b25e',
  hunger: '#f2a33c',
  night: '#0a0f28',
  duskWarm: '#ff9a4d',
  panel: 'rgba(12, 20, 32, 0.92)',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ember-isle.best';
