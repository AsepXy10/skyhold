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
  const protectedCells = new Set();
  const pond = { x: 0, z: 0, radius: 0, waterY: 0 };
  let beacon = { x: 0, y: WORLD.topY + 2, z: 0 };

  const get = (x, y, z) => blocks.get(keyOf(x, y, z)) ?? BLOCK.AIR;
  const set = (x, y, z, id) => {
    if (id === BLOCK.AIR) blocks.delete(keyOf(x, y, z));
    else blocks.set(keyOf(x, y, z), id);
  };
  const remove = (x, y, z) => blocks.delete(keyOf(x, y, z));
  const protect = (x, y, z) => protectedCells.add(keyOf(x, y, z));
  const isProtected = (x, y, z) => protectedCells.has(keyOf(x, y, z));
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

  /** Clear a little column over a ground shard so it is visible and easy to walk into. */
  function clearShardSpace(x, z, top, height = 8) {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dy = 1; dy <= height; dy += 1) remove(x + dx, top + dy, z + dz);
      }
    }
  }

  function findGroundSpot(angle) {
    let x = 0;
    let z = 0;
    let top = WORLD.voidY;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const distance = radius * (0.38 + rng() * 0.46);
      x = Math.round(Math.cos(angle + (rng() - 0.5) * 0.3) * distance);
      z = Math.round(Math.sin(angle + (rng() - 0.5) * 0.3) * distance);
      top = topAt(x, z);
      if (top <= WORLD.voidY + 4) continue;
      if (inCircle(x, z, pond.x, pond.z, pond.radius + 2)) continue;
      if (treeSpots.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 3.4)) continue;
      return { x, z, top };
    }
    return null;
  }

  /**
   * A shard across open air on its own stone perch. The perch sits ten blocks past the island rim
   * inside a cleared moat: no sprint jump (about six blocks) can cross it, so the only way over
   * is a bridge of placed blocks.
   */
  function placeGapShard(angle) {
    let edge = 0;
    let edgeTop = 0;
    for (let r = Math.ceil(radius * 0.55); r <= radius + 4; r += 1) {
      const x = Math.round(Math.cos(angle) * r);
      const z = Math.round(Math.sin(angle) * r);
      const top = topAt(x, z);
      if (top > WORLD.voidY + 4) {
        edge = r;
        edgeTop = top;
      }
    }
    if (!edge) return false;

    const px = Math.round(Math.cos(angle) * (edge + 10));
    const pz = Math.round(Math.sin(angle) * (edge + 10));
    const baseY = edgeTop;
    const moat = 9;

    // Sweep the whole moat clear of rock, leaves and stray hills: the perch is an island of its own.
    for (let dx = -moat; dx <= moat; dx += 1) {
      for (let dz = -moat; dz <= moat; dz += 1) {
        if (dx * dx + dz * dz > moat * moat) continue;
        const x = px + dx;
        const z = pz + dz;
        for (let y = baseY - 6; y <= baseY + 3; y += 1) remove(x, y, z);
      }
    }

    // A small grass-capped stone perch, held out over the void.
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const x = px + dx;
        const z = pz + dz;
        for (let y = baseY - 4; y <= baseY; y += 1) {
          set(x, y, z, y === baseY ? BLOCK.GRASS : BLOCK.STONE);
          protect(x, y, z);
        }
        for (let y = baseY + 1; y <= baseY + 8; y += 1) remove(x, y, z);
      }
    }

    shards.push({ x: px + 0.5, y: baseY + 2.15, z: pz + 0.5, collected: false, kind: 'gap' });
    return true;
  }

  /** The highest ground block in a column, ignoring tree trunks and leaves. */
  function terrainTopAt(x, z) {
    const ix = Math.round(x);
    const iz = Math.round(z);
    for (let y = 32; y >= -40; y -= 1) {
      const id = get(ix, y, iz);
      if (id === BLOCK.GRASS || id === BLOCK.DIRT || id === BLOCK.STONE || id === BLOCK.SAND) return y;
    }
    return WORLD.voidY;
  }

  /**
   * Clear every tree within nine blocks of a high shard: their crowns are the only launch pads.
   * Trees can be planted on an earlier crown and grow several blocks taller than the ground they
   * stand on, so the sweep runs well above the shard rather than a fixed margin over the terrain.
   */
  function clearTreesNear(x, z, base) {
    const bottom = base - 10;
    const top = base + 28;
    for (let dx = -9; dx <= 9; dx += 1) {
      for (let dz = -9; dz <= 9; dz += 1) {
        if (dx * dx + dz * dz > 81) continue;
        for (let y = bottom; y <= top; y += 1) {
          const id = get(x + dx, y, z + dz);
          if (id === BLOCK.LOG || id === BLOCK.LEAVES) remove(x + dx, y, z + dz);
        }
      }
    }
  }

  /**
   * A shard hanging nine blocks over open ground. It is measured from the highest ground within
   * five blocks and every tree within nine is cleared, so nothing doubles as a launch pad: a
   * tower of placed blocks is the only way up.
   */
  function placeHighShard(spot) {
    let base = spot.top;
    for (let dx = -5; dx <= 5; dx += 1) {
      for (let dz = -5; dz <= 5; dz += 1) base = Math.max(base, terrainTopAt(spot.x + dx, spot.z + dz));
    }
    clearTreesNear(spot.x, spot.z, base);
    shards.push({ x: spot.x + 0.5, y: base + 9, z: spot.z + 0.5, collected: false, kind: 'high' });
  }

  function placeShards() {
    const start = rng() * Math.PI * 2;
    for (let i = 0; i < GAME.shards; i += 1) {
      const angle = start + (i / GAME.shards) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const kind = i === 1 || i === 4 ? 'high' : i === 2 || i === 5 ? 'gap' : 'ground';

      if (kind === 'gap' && placeGapShard(angle)) continue;

      const spot = findGroundSpot(angle);
      if (!spot) {
        // A very broken seed should still leave a shard somewhere reachable.
        shards.push({ x: 4.5, y: topAt(4, 4) + 2.15, z: 4.5, collected: false, kind: 'ground' });
        continue;
      }
      if (kind === 'high') {
        placeHighShard(spot);
        continue;
      }
      clearShardSpace(spot.x, spot.z, spot.top);
      shards.push({ x: spot.x + 0.5, y: spot.top + 2.15, z: spot.z + 0.5, collected: false, kind });
    }
  }

  function generate() {
    blocks.clear();
    shards.length = 0;
    protectedCells.clear();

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
    isProtected,
    topAt,
    generate,
    keyFor: keyOf,
  };
}
