// Ember Vale — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day/night cycle, in seconds. */
export const DAY_LENGTH = 150;
export const DAY_END = 90; // day -> dusk
export const DUSK_END = 105; // dusk -> night
export const NIGHT_END = 140; // night -> dawn

export const PLAYER = {
  radius: 16,
  walkSpeed: 175,
  sprintSpeed: 265,
  gatherRange: 78,
  swingRange: 95,
  swingArc: 1.9,
  swingCooldown: 0.45,
  gatherCooldown: 0.32,
  maxHealth: 100,
  maxHunger: 100,
};

export const NEEDS = {
  hungerDrainDay: 0.34,
  hungerDrainNight: 0.62,
  hungerDrainSprint: 0.45,
  healthRegen: 2.2, // per second, only while hunger is above half
  starveDamage: 2.5, // per second while hunger is empty
  biteDamage: 12,
  berryHunger: 26,
  campfireRegen: 1.6, // extra health regen per second near a lit campfire
  shelterRegen: 1.2, // extra health regen per second near the shelter
};

export const COSTS = {
  campfire: { wood: 5, stone: 3 },
  shelter: { wood: 8, fiber: 4 },
};

export const NODES = {
  tree: { kind: 'tree', yield: 'wood', label: 'Wood', hits: 3, radius: 26 },
  rock: { kind: 'rock', yield: 'stone', label: 'Stone', hits: 3, radius: 24 },
  bush: { kind: 'bush', yield: 'berries', label: 'Berries', hits: 2, radius: 22 },
  fiber: { kind: 'fiber', yield: 'fiber', label: 'Fiber', hits: 1, radius: 18 },
};

export const WOLF = {
  radius: 15,
  stalkSpeed: 92,
  lungeSpeed: 330,
  lungeWindup: 0.55,
  biteRange: 30,
  biteCooldown: 1.3,
  health: 30,
  swingDamage: 12,
  fleeTime: 2.2,
  campfireKeepOut: 130,
  maxAtOnce: 3,
};

export const CAMPFIRE = { lightRadius: 190, glowRadius: 130 };
export const SHELTER = { width: 96, height: 18 };

/** The pond in the valley's south-east corner: solid water, blocks movement. */
export const POND = { x: 1030, y: 555, radius: 95 };

export const PALETTE = {
  grassDay: '#6da34a',
  grassDusk: '#7a7a4a',
  grassNight: '#2c3d2e',
  grassDawn: '#5d7a52',
  dirt: '#8a6b48',
  pond: '#4d8fb5',
  pondNight: '#274b63',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f7a33',
  treeLeafDark: '#256b2b',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c94f6d',
  fiber: '#b8c46a',
  cloak: '#3f7a44',
  cloakDark: '#2e5c33',
  skin: '#e8b98a',
  lantern: '#ffcf5e',
  wolf: '#7d7d88',
  wolfDark: '#5c5c66',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireEdge: '#e5481f',
  hudPanel: 'rgba(12, 18, 12, 0.62)',
  hudText: '#f5efdd',
  hudBarBg: 'rgba(0, 0, 0, 0.45)',
  health: '#e5484d',
  hunger: '#f2a541',
  title: '#ffd98a',
};

export const DAY_NAMES = ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'];
