// The voxel island: seeded terrain with a grass cap, dirt, stone, a sand-rimmed pond, trees,
// and six skyshard locations. Blocks live in a sparse map so the open sky costs nothing.

import { BLOCK, BLOCKS, GAME, WORLD } from './config.js';
import { createNoise, createRandom } from './random.js';

const keyOf = (x, y, z) => `${x},${y},${z}`;
const inCircle = (x, z, cx, cz, radius) => (x - cx) * (x - cx) + (z - cz) * (z - cz) <= radius * radius;

export function createWorld(seed) {
  const blocks = new Map();
  const rng = createRandom(seed * 2654435761 + 17);
  const noise = createNoise(seed + 71);
  const radius = WORLD.radius;
  const shards = [];
  const treeSpots = [];
  const pond = { x: 0, z: 0, radius: 0, waterY: 0 };
  let beacon = { x: 0, y: WORLD.topY + 2, z: 0 };

  const get = (x, y, z) => blocks.get(keyOf(x, y, z)) ?? BLOCK.AIR;
  const set = (x, y, z, id) => {
    if (id === BLOCK.AIR) blocks.delete(keyOf(x, y, z));
    else blocks.set(keyOf(x, y, z), id);
  };
  const remove = (x, y, z) => blocks.delete(keyOf(x, y, z));
  const isSolid = (x, y, z) => {
    const id = get(x, y, z);
    return id !== BLOCK.AIR && id !== BLOCK.WATER && BLOCKS[id].solid;
  };
  const isWater = (x, y, z) => get(x, y, z) === BLOCK.WATER;

  /** The highest solid block in a column, or a value below the island when the column is empty. */
  function topAt(x, z) {
    const ix = Math.round(x);
    const iz = Math.round(z);
    for (let y = 32; y >= -40; y -= 1) if (isSolid(ix, y, iz)) return y;
    return WORLD.voidY;
  }

  function plantTree(x, z) {
    const baseY = topAt(x, z);
    if (baseY < WORLD.voidY + 5) return;
    const height = 4 + Math.floor(rng() * 3);
    for (let i = 1; i <= height; i += 1) set(x, baseY + i, z, BLOCK.LOG);
    const crownY = baseY + height;
    for (let dy = -2; dy <= 2; dy += 1) {
      const ring = dy >= 1 ? 1.6 : 2.6;
      for (let dx = -3; dx <= 3; dx += 1) {
        for (let dz = -3; dz <= 3; dz += 1) {
          const d = Math.sqrt(dx * dx + dz * dz + (dy * dy) * 0.9);
          if (d > ring + rng() * 0.7) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          const cx = x + dx;
          const cy = crownY + dy;
          const cz = z + dz;
          if (get(cx, cy, cz) === BLOCK.AIR) set(cx, cy, cz, BLOCK.LEAVES);
        }
      }
    }
    treeSpots.push({ x, z });
  }

  function carvePond() {
    const angle = rng() * Math.PI * 2;
    const distance = 8 + rng() * 3;
    pond.x = Math.round(Math.cos(angle) * distance);
    pond.z = Math.round(Math.sin(angle) * distance);
    pond.radius = 3.6 + rng() * 1.2;
    let lowest = 40;
    for (let x = -6; x <= 6; x += 1) {
      for (let z = -6; z <= 6; z += 1) {
        if (!inCircle(x, z, 0, 0, 5)) continue;
        const top = topAt(pond.x + x, pond.z + z);
        if (top > 0) lowest = Math.min(lowest, top);
      }
    }
    pond.waterY = lowest - 1;
    for (let x = -7; x <= 7; x += 1) {
      for (let z = -7; z <= 7; z += 1) {
        const wx = pond.x + x;
        const wz = pond.z + z;
        const inPond = inCircle(wx, wz, pond.x, pond.z, pond.radius);
        const inRim = inCircle(wx, wz, pond.x, pond.z, pond.radius + 1.2);
        const top = topAt(wx, wz);
        if (top < 0) continue;
        if (inPond) {
          for (let y = pond.waterY + 1; y <= top + 1; y += 1) remove(wx, y, wz);
          set(wx, pond.waterY, wz, BLOCK.WATER);
          for (let y = pond.waterY - 3; y < pond.waterY; y += 1) if (isSolid(wx, y, wz)) set(wx, y, wz, BLOCK.SAND);
        } else if (inRim && isSolid(wx, top, wz)) {
          set(wx, top, wz, BLOCK.SAND);
        }
      }
    }
  }

  function placeShards() {
    const start = rng() * Math.PI * 2;
    for (let i = 0; i < GAME.shards; i += 1) {
      const angle = start + (i / GAME.shards) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      let x = 0;
      let z = 0;
      let top = WORLD.voidY;
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const distance = radius * (0.4 + rng() * 0.44);
        x = Math.round(Math.cos(angle + (rng() - 0.5) * 0.3) * distance);
        z = Math.round(Math.sin(angle + (rng() - 0.5) * 0.3) * distance);
        top = topAt(x, z);
        if (top <= WORLD.voidY + 4) continue;
        if (inCircle(x, z, pond.x, pond.z, pond.radius + 2)) continue;
        const crowded = treeSpots.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 3.4);
        if (!crowded) break;
      }
      if (top <= WORLD.voidY) {
        x = 4;
        z = 4;
        top = topAt(x, z);
      }
      // Give each shard a little clearing so it is visible from the other side of the island.
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          for (let dy = 1; dy <= 7; dy += 1) remove(x + dx, top + dy, z + dz);
        }
      }
      shards.push({ x: x + 0.5, y: top + 2.15, z: z + 0.5, collected: false });
    }
  }

  function generate() {
    blocks.clear();
    shards.length = 0;

    for (let x = -radius; x <= radius; x += 1) {
      for (let z = -radius; z <= radius; z += 1) {
        const polar = Math.sqrt(x * x + z * z) / radius;
        const wobble = noise(x * 0.085, z * 0.085) * 0.05 + noise(x * 0.24 + 9, z * 0.24 - 3) * 0.025;
        if (polar > 0.99 + wobble) continue;
        const broad = noise(x * 0.09, z * 0.09);
        const fine = noise(x * 0.22 + 31, z * 0.22 - 12);
        const crown = Math.max(0, 1 - polar * polar);
        const top = Math.round(WORLD.topY + broad * 1.9 + fine * 0.6 + crown * 1.5);
        const depth = 2.6 + 16 * Math.pow(Math.max(0, 1 - polar * polar), 0.88) * (0.86 + 0.14 * noise(x * 0.07 + 12, z * 0.07 + 5));
        const bottom = Math.round(top - depth);
        for (let y = bottom; y <= top; y += 1) {
          if (y === top) set(x, y, z, BLOCK.GRASS);
          else if (y > top - 4) set(x, y, z, BLOCK.DIRT);
          else set(x, y, z, BLOCK.STONE);
        }
      }
    }

    carvePond();

    const trees = 9;
    let planted = 0;
    for (let attempt = 0; attempt < 80 && planted < trees; attempt += 1) {
      const angle = rng() * Math.PI * 2;
      const distance = radius * (0.18 + rng() * 0.55);
      const x = Math.round(Math.cos(angle) * distance);
      const z = Math.round(Math.sin(angle) * distance);
      if (Math.hypot(x, z) < 4.5) continue;
      if (inCircle(x, z, pond.x, pond.z, pond.radius + 3)) continue;
      if (topAt(x, z) === WORLD.voidY) continue;
      plantTree(x, z);
      planted += 1;
    }

    placeShards();
    beacon = { x: 0.5, y: topAt(0, 0) + 1, z: 0.5 };
  }

  generate();

  return {
    seed,
    radius,
    blocks,
    shards,
    pond,
    get beacon() {
      return beacon;
    },
    get,
    set,
    remove,
    isSolid,
    isWater,
    topAt,
    generate,
    keyFor: keyOf,
  };
}
