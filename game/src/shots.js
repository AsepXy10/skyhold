// The four repeatable scenes behind ?shot=title|play|build|end. Each uses the real world, camera,
// HUD and crumble system (no mock-ups), then leaves the frame ready for a screenshot.

import { BLOCK, GAME } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

const GROUND = new Set([BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND]);

/** The highest ground block in a column, ignoring tree trunks and leaves. */
function terrainTopAt(world, x, z) {
  for (let y = 32; y >= -40; y -= 1) {
    if (GROUND.has(world.get(x, y, z))) return y;
  }
  return -46;
}

function collect(game, indices) {
  for (const index of indices) {
    const shard = game.world.shards[index];
    if (!shard || shard.collected) continue;
    shard.collected = true;
    game.stage.collectShard(index, false);
    game.stats.shards += 1;
  }
  if (game.stats.shards >= GAME.shards) game.stage.setBeaconActive(true);
}

/**
 * The column a player would stack to a high shard: one cell to its side, topped three blocks
 * below the shard so the crystal floats clear above the tower's head, still within reach.
 */
function towerColumn(world, shard) {
  const cx0 = Math.floor(shard.x);
  const cz0 = Math.floor(shard.z);
  let spot = null;
  for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const cx = cx0 + ox;
    const cz = cz0 + oz;
    const ground = terrainTopAt(world, cx, cz);
    if (ground < 5) continue;
    if (!spot || ground > spot.ground) spot = { cx, cz, ground };
  }
  return { ...(spot ?? { cx: cx0, cz: cz0, ground: terrainTopAt(world, cx0, cz0) }), top: Math.round(shard.y) - 4 };
}

/** Stack the tower: a column of placed stone from the ground to just under the shard. */
function buildTower(game, column) {
  const world = game.world;
  let placed = 0;
  for (let y = column.ground + 1; y <= column.top; y += 1) {
    const existing = world.get(column.cx, y, column.cz);
    if (existing !== BLOCK.AIR && existing !== BLOCK.WATER) continue;
    world.set(column.cx, y, column.cz, BLOCK.STONE);
    placed += 1;
  }
  game.stage.refresh();
  return { ...column, placed };
}

/** A player-built stone bridge to one of the floating shard perches. */
function buildBridge(game, shard) {
  const world = game.world;
  const base = Math.round(shard.y - 2.15);
  const length = Math.hypot(shard.x - 0.5, shard.z - 0.5);
  const ux = (shard.x - 0.5) / length;
  const uz = (shard.z - 0.5) / length;
  let placed = 0;
  // Walk the ray in small steps and fill the cell under each one, so the bridge is unbroken.
  for (let t = 0; t <= length + 1; t += 0.2) {
    const x = Math.floor(0.5 + ux * t);
    const z = Math.floor(0.5 + uz * t);
    const existing = world.get(x, base, z);
    if (existing === BLOCK.AIR || existing === BLOCK.WATER) {
      world.set(x, base, z, BLOCK.STONE);
      placed += 1;
    }
  }
  game.stage.refresh();
  return { base, placed };
}

/** Mark the rim blocks closest to a direction as cracking, so they read in the foreground. */
function crackAlong(game, angle) {
  const world = game.world;
  const cells = [];
  for (const [key, id] of world.blocks) {
    if (id === BLOCK.WATER || id === BLOCK.LEAVES) continue;
    const [x, y, z] = key.split(',').map(Number);
    const radius = Math.hypot(x, z);
    if (radius < world.radius * 0.8 || radius > world.radius + 0.2) continue;
    if (world.topAt(x, z) !== y || world.isProtected(x, y, z)) continue;
    const diff = Math.abs(angleDiff(Math.atan2(z, x), angle));
    if (diff > 0.75) continue;
    let open = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!world.isSolid(x + dx, y, z + dz)) open += 1;
    if (open === 0) continue;
    cells.push({ x, y, z, diff });
  }
  cells.sort((a, b) => a.diff - b.diff);
  cells.slice(0, 4).forEach((cell, index) => {
    if (!game.crumble.crack(cell.x, cell.y, cell.z)) return;
    const entry = game.crumble.pending[game.crumble.pending.length - 1];
    if (entry) entry.left = [0.45, 0.9, 1.3, 1.6][index] ?? 1;
  });
}

/** Mark the nearest open edge blocks in view as cracking, two on each side of the frame. */
function crackInView(game, viewAngle, eye) {
  const world = game.world;
  const cells = [];
  for (const [key, id] of world.blocks) {
    if (id === BLOCK.WATER || id === BLOCK.LEAVES) continue;
    const [x, y, z] = key.split(',').map(Number);
    if (Math.hypot(x, z) < world.radius * 0.62) continue;
    if (world.topAt(x, z) !== y || world.isProtected(x, y, z)) continue;
    const away = Math.hypot(x + 0.5 - eye.x, z + 0.5 - eye.z);
    if (away < 5 || away > 17) continue;
    const rel = angleDiff(Math.atan2(z + 0.5 - eye.z, x + 0.5 - eye.x), viewAngle);
    if (Math.abs(rel) < 0.12 || Math.abs(rel) > 0.62) continue;
    let open = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!world.isSolid(x + dx, y, z + dz)) open += 1;
    if (open === 0) continue;
    cells.push({ x, y, z, rel, away });
  }
  const bySide = (sign) => cells
    .filter((cell) => Math.sign(cell.rel) === sign)
    .sort((a, b) => a.away - b.away);
  const left = bySide(-1);
  const right = bySide(1);
  const picked = [left[0], right[0], left[1], right[1]].filter(Boolean);
  picked.forEach((cell, index) => {
    if (!game.crumble.crack(cell.x, cell.y, cell.z)) return;
    const entry = game.crumble.pending[game.crumble.pending.length - 1];
    if (entry) entry.left = [0.2, 0.5, 1.6, 1.1][index] ?? 1;
  });
}

/** Crack a rim block close to the camera so the twist is unmistakable in the staged play frame. */
function crackForeground(game, viewAngle, eye) {
  const world = game.world;
  let best = null;
  for (const [key, id] of world.blocks) {
    if (id === BLOCK.WATER || id === BLOCK.LEAVES) continue;
    const [x, y, z] = key.split(',').map(Number);
    if (world.topAt(x, z) !== y || world.isProtected(x, y, z)) continue;
    let open = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!world.isSolid(x + dx, y, z + dz)) open += 1;
    if (open === 0) continue;
    const away = Math.hypot(x + 0.5 - eye.x, z + 0.5 - eye.z);
    if (away < 3.2 || away > 9) continue;
    const rel = angleDiff(Math.atan2(z + 0.5 - eye.z, x + 0.5 - eye.x), viewAngle);
    if (Math.abs(rel) > 0.5) continue;
    if (!best || away < best.away) best = { x, y, z, away };
  }
  if (!best) return;
  if (!game.crumble.crack(best.x, best.y, best.z)) return;
  const entry = game.crumble.pending[game.crumble.pending.length - 1];
  if (entry) entry.left = 1.15;
}

/** Whether a straight line from one point to another passes through solid blocks or a tree. */
function lineClear(world, ax, ay, az, bx, by, bz) {
  const distance = Math.hypot(bx - ax, by - ay, bz - az);
  const steps = Math.ceil(distance / 0.22);
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = Math.floor(ax + (bx - ax) * t);
    const y = Math.floor(ay + (by - ay) * t);
    const z = Math.floor(az + (bz - az) * t);
    const id = world.get(x, y, z);
    if (id === BLOCK.AIR || id === BLOCK.WATER) continue;
    return false;
  }
  return true;
}

/**
 * Pick the tower view: a tree-free look at the shard and the whole tower from ten blocks inside
 * the island, a quarter-turn off the outward line. The tower stands against open sky and the
 * cracked rim fills the near foreground on one side of the frame.
 */
function chooseTowerView(game) {
  const world = game.world;
  const shard = world.shards.find((entry) => entry.kind === 'high');
  if (!shard) return null;
  const column = towerColumn(world, shard);
  const { cx, cz, ground } = column;
  const outward = Math.atan2(cz + 0.5, cx + 0.5);
  for (const turn of [-0.7, 0.7]) {
    // The view runs outward through the tower; the camera stands behind it, inside the island.
    const viewAngle = outward + turn;
    for (const distance of [10, 9, 11, 12]) {
      const camX = Math.round(cx + 0.5 - Math.cos(viewAngle) * distance - 0.5);
      const camZ = Math.round(cz + 0.5 - Math.sin(viewAngle) * distance - 0.5);
      const top = world.topAt(camX, camZ);
      if (top < 8) continue;
      const eyeX = camX + 0.5;
      const eyeY = top + 1 + 1.63;
      const eyeZ = camZ + 0.5;
      if (!lineClear(world, eyeX, eyeY, eyeZ, shard.x, shard.y, shard.z)) continue;
      if (!lineClear(world, eyeX, eyeY, eyeZ, cx + 0.5, column.top + 0.5, cz + 0.5)) continue;
      if (!lineClear(world, eyeX, eyeY, eyeZ, cx + 0.5, ground + 1.5, cz + 0.5)) continue;
      const elevation = Math.atan2(shard.y - eyeY, Math.hypot(shard.x - eyeX, shard.z - eyeZ));
      return { shard, column, camX, camZ, elevation };
    }
  }
  return null;
}

/** The mid-play scene: a stacked tower under a high shard, with the edge giving way beside it. */
function stageTowerScene(game) {
  const view = chooseTowerView(game);
  const shard = view?.shard ?? game.world.shards.find((entry) => entry.kind === 'high') ?? game.world.shards[1];
  const tower = buildTower(game, view?.column ?? towerColumn(game.world, shard));
  collect(game, [0, 2]);

  const camX = view?.camX ?? Math.round(tower.cx - 12);
  const camZ = view?.camZ ?? tower.cz;
  game.player.spawn(camX, camZ);
  game.player.faceToward(shard.x, shard.y, shard.z);
  // Sit the frame below the shard so the tower's base and the cracked edge both show.
  game.player.body.pitch = (view?.elevation ?? game.player.body.pitch) - 0.44;
  game.player.applyCamera(game.stage.camera);

  game.stats.integrity = 47;
  game.stats.time = 196;
  game.stats.placed = 21 + tower.placed;
  game.stats.slot = 2;

  const viewAngle = Math.atan2(shard.z - game.player.body.z, shard.x - game.player.body.x);
  crackInView(game, viewAngle, game.player.body);
  crackForeground(game, viewAngle, game.player.body);
  for (const entry of game.crumble.pending) delete entry.warned;
  game.stage.syncCracks(game.crumble.pending, 9.1);

  // Let the oldest crack give way: a full block tips off and tumbles beside the tower.
  const failing = game.crumble.pending[0];
  if (failing) {
    const block = game.world.get(failing.x, failing.y, failing.z);
    game.world.remove(failing.x, failing.y, failing.z);
    game.crumble.pending.shift();
    game.stage.refresh();
    game.stage.syncCracks(game.crumble.pending, 9.2);
    game.stage.spawnFallingBlock(failing.x, failing.y, failing.z, block);
    game.stage.spawnDebris(failing.x, failing.y, failing.z, block, 0.5);
    for (let step = 0; step < 16; step += 1) game.stage.update(1 / 60, 9.1 + step / 60);
  } else {
    game.stage.update(0.016, 9.1);
  }
  game.stage.setBeaconActive(false);
  game.stage.setHighlight(null);
  game.mode = MODE_PLAY;
  game.ui.showPlay();
  game.ui.updateHud(game.stats);
}

/** The build scene: a stone bridge out to a floating perch, with the rim cracking behind it. */
function stageBridgeScene(game) {
  const perch = game.world.shards.find((shard) => shard.kind === 'gap') || game.world.shards[2];
  const bridge = buildBridge(game, perch);
  collect(game, [0, 1, 4, 5]);

  game.player.spawn(10, 19);
  game.player.faceToward(perch.x, perch.y, perch.z);
  game.player.body.pitch = -0.18;
  game.player.applyCamera(game.stage.camera);

  game.stats.integrity = 61;
  game.stats.time = 168;
  game.stats.placed = 30 + bridge.placed;
  game.stats.slot = 2;

  crackAlong(game, Math.atan2(perch.z - 0.5, perch.x - 0.5));
  for (const entry of game.crumble.pending) delete entry.warned;
  game.stage.syncCracks(game.crumble.pending, 8.2);
  game.stage.update(0.016, 8.2);
  game.stage.setBeaconActive(false);
  game.stage.setHighlight(null);
  game.mode = MODE_PLAY;
  game.ui.showPlay();
  game.ui.updateHud(game.stats);
  game.ui.showToast('Placed blocks bridge the gap — no jump crosses it', 4200);
}

/**
 * Stage the named screenshot scene on a fresh island. `title` shows the title card, `play` a
 * tower climb to a high shard, `build` a bridge to a floating perch, and `end` a won run.
 */
export function stageShot(name, game) {
  game.resetStats();
  game.buildWorld();
  game.mode = MODE_TITLE;

  if (name === 'play' || name === 'build' || name === 'end') {
    if (name === 'build') stageBridgeScene(game);
    else stageTowerScene(game);

    if (name === 'end') {
      collect(game, [0, 1, 2, 3, 4, 5]);
      game.stats.shards = GAME.shards;
      game.stats.integrity = 57;
      game.stats.time = 214;
      game.stats.placed = 63;
      game.stage.setBeaconActive(true);
      game.crumble.pending.length = 0;
      game.stage.clearCracks();
      game.stage.camera.position.set(34, 25, 32);
      game.stage.camera.lookAt(0, 13.5, 0);
      game.stage.update(0.016, 12);
      game.mode = MODE_WON;
      game.ui.showEnd({
        won: true,
        outcome: 'won',
        time: game.stats.time,
        shards: game.stats.shards,
        placed: game.stats.placed,
        integrity: game.stats.integrity,
        reason: 'All six skyshards are home, and the beacon burns over a whole island.',
      });
    }
    return;
  }

  game.stage.titleCamera(3);
  game.stage.update(0.016, 3);
  game.ui.showTitle();
  game.mode = MODE_TITLE;
}
