// The twist. Every few seconds a block at the island's edge is chosen, cracks in place for a
// moment, then falls into the void. Placing blocks later repairs the island, but the edge keeps
// giving way faster as integrity drops.

import { BLOCK, BLOCKS, CRUMBLE } from './config.js';
import { createRandom } from './random.js';

const HORIZONTAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function createCrumble(world, seed = 1) {
  const rng = createRandom(seed * 7919 + 31);
  const pending = [];
  const marked = new Set();
  let timer = 1.1;
  let interval = CRUMBLE.interval;

  function intervalFor(integrity) {
    const t = Math.max(0, Math.min(1, integrity / 100));
    return CRUMBLE.fastInterval + (CRUMBLE.interval - CRUMBLE.fastInterval) * t;
  }

  /** A rim block with at least one open horizontal side, strongly preferring the top surface. */
  function pickCandidate() {
    const candidates = [];
    const rim = world.radius * 0.62;
    for (const [key, id] of world.blocks) {
      if (id === BLOCK.WATER || id === BLOCK.LEAVES || !BLOCKS[id]?.solid) continue;
      const [x, y, z] = key.split(',').map(Number);
      if (marked.has(key) || world.isProtected(x, y, z)) continue;
      const distance = Math.hypot(x, z);
      if (distance < rim) continue;
      let open = 0;
      for (const [dx, dz] of HORIZONTAL) if (!world.isSolid(x + dx, y, z + dz)) open += 1;
      if (open === 0) continue;
      const openTop = !world.isSolid(x, y + 1, z);
      const score = distance * 1.4 + (openTop ? 8 : 0) + open * 0.7 + rng() * 7;
      candidates.push({ x, y, z, key, score, openTop });
    }
    if (candidates.length === 0) return null;
    const tops = candidates.filter((candidate) => candidate.openTop);
    const visible = tops.length > 0 ? tops : candidates;
    visible.sort((a, b) => b.score - a.score);
    const pool = visible.slice(0, Math.min(18, visible.length));
    return pool[Math.floor(rng() * pool.length)];
  }

  function crack(x, y, z) {
    const key = world.keyFor(x, y, z);
    if (marked.has(key) || !world.isSolid(x, y, z)) return false;
    marked.add(key);
    pending.push({ x, y, z, key, left: CRUMBLE.crackTime, total: CRUMBLE.crackTime, warned: false });
    return true;
  }

  function schedule() {
    const spot = pickCandidate();
    if (!spot) return null;
    crack(spot.x, spot.y, spot.z);
    return { type: 'crack', x: spot.x, y: spot.y, z: spot.z };
  }

  /**
   * Advance the edge clock. Returns the events since the last update:
   * a warning when a block starts cracking, and a fall when its timer runs out.
   */
  function update(dt, integrity) {
    const events = [];
    timer -= dt;
    if (timer <= 0) {
      const warning = schedule();
      if (warning) events.push(warning);
      timer = warning ? intervalFor(integrity) : 0.6;
    }
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      const entry = pending[i];
      entry.left -= dt;
      if (entry.left > 0) continue;
      const block = world.get(entry.x, entry.y, entry.z);
      world.remove(entry.x, entry.y, entry.z);
      marked.delete(entry.key);
      pending.splice(i, 1);
      events.push({ type: 'fall', x: entry.x, y: entry.y, z: entry.z, block });
    }
    return events;
  }

  function reset() {
    pending.length = 0;
    marked.clear();
    timer = 1.1;
    interval = CRUMBLE.interval;
  }

  /** Clear the crack marks around a cell (used when a player fills an adjacent gap). */
  function unmark(x, y, z) {
    const key = world.keyFor(x, y, z);
    if (!marked.has(key)) return;
    marked.delete(key);
    const at = pending.findIndex((entry) => entry.key === key);
    if (at >= 0) pending.splice(at, 1);
  }

  return {
    pending,
    get timer() {
      return timer;
    },
    update,
    crack,
    schedule,
    reset,
    unmark,
    intervalFor,
    innerRadius: world.radius * 0.62,
  };
}
