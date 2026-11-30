// Every tuning number and block kind for Skyhold lives here: the island's size, the six
// placeable blocks plus water, the player's body, and the rules of the crumbling edge.

/** Fixed-size list of block ids used by the world and the hotbar. */
export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  LOG: 4,
  LEAVES: 5,
  SAND: 6,
  WATER: 7,
};

/**
 * Each block: display name, whether it stops the player, its colour in the HUD, and the
 * three texture-atlas tiles (top, side, bottom) used by the mesher.
 */
export const BLOCKS = {
  [BLOCK.GRASS]: { name: 'Grass', solid: true, ui: '#6fbf4a', top: 0, side: 1, bottom: 2 },
  [BLOCK.DIRT]: { name: 'Dirt', solid: true, ui: '#8a5a36', top: 2, side: 2, bottom: 2 },
  [BLOCK.STONE]: { name: 'Stone', solid: true, ui: '#8b9099', top: 3, side: 3, bottom: 3 },
  [BLOCK.LOG]: { name: 'Log', solid: true, ui: '#73502f', top: 5, side: 4, bottom: 5 },
  [BLOCK.LEAVES]: { name: 'Leaves', solid: true, ui: '#3e8a45', top: 6, side: 6, bottom: 6 },
  [BLOCK.SAND]: { name: 'Sand', solid: true, ui: '#ddc88a', top: 7, side: 7, bottom: 7 },
  [BLOCK.WATER]: { name: 'Water', solid: false, ui: '#4aa6cf', top: 8, side: 8, bottom: 8 },
};

/** The six blocks the player can pick with keys 1 to 6. */
export const HOTBAR = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.LOG, BLOCK.LEAVES, BLOCK.SAND];

/** The island's footprint and the vertical band it occupies. */
export const WORLD = {
  radius: 26,
  topY: 13,
  skyY: 20,
  voidY: -46,
};

/** The player's body, camera and movement. All distances are in blocks, speeds in blocks/second. */
export const PLAYER = {
  halfWidth: 0.31,
  height: 1.78,
  eye: 1.63,
  walk: 5.4,
  sprint: 8.6,
  jump: 9.6,
  gravity: 27,
  reach: 5.5,
  lookSensitivity: 0.0022,
};

/** The twist: edge blocks crack, then fall away; placing blocks repairs the island. */
export const CRUMBLE = {
  interval: 2.8,
  fastInterval: 1.1,
  crackTime: 2.4,
  warningLead: 0.55,
  integrityLoss: 1.8,
  repair: 1.2,
  drain: 0.08,
  debrisLife: 4.5,
};

/** The run's overall rules. */
export const GAME = {
  shards: 6,
  integrity: 100,
  shardReach: 2.5,
  beaconReach: 3.2,
  lowIntegrity: 30,
};

/** Seconds per simulation step. */
export const STEP = 1 / 60;
