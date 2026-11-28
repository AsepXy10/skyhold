// The three repeatable scenes behind ?shot=start|play|end. Each uses the real world, camera,
// HUD and crumble system (no mock-ups), then leaves the frame ready for a screenshot.

import { BLOCK, GAME } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
};

function collectSome(game, count) {
  for (let i = 0; i < count; i += 1) {
    const shard = game.world.shards[i];
    if (!shard || shard.collected) continue;
    shard.collected = true;
    game.stage.collectShard(i, false);
    game.stats.shards += 1;
  }
  if (count >= GAME.shards) game.stage.setBeaconActive(true);
}

/** A small stone lookout the player has built, with a grass cap. */
function buildWatchtower(game, angle, fraction, height) {
  const world = game.world;
  const radius = world.radius * fraction;
  const x = Math.round(Math.cos(angle) * radius);
  const z = Math.round(Math.sin(angle) * radius);
  const base = world.topAt(x, z);
  let placed = 0;
  for (let dx = 0; dx < 2; dx += 1) {
    for (let dz = 0; dz < 2; dz += 1) {
      for (let dy = 1; dy <= height; dy += 1) {
        world.set(x + dx, base + dy, z + dz, dy === height ? BLOCK.GRASS : dy === 1 ? BLOCK.DIRT : BLOCK.STONE);
        placed += 1;
      }
    }
  }
  game.stage.refresh();
  return { x, z, base, height, placed };
}

/** Mark a few rim blocks in the given direction as cracking. */
function crackRim(game, angle) {
  const world = game.world;
  const cells = [];
  for (const [key, id] of world.blocks) {
    if (id === BLOCK.WATER || id === BLOCK.LEAVES) continue;
    const [x, y, z] = key.split(',').map(Number);
    const radius = Math.hypot(x, z);
    if (radius < world.radius * 0.7) continue;
    if (angleDiff(Math.atan2(z, x), angle) > 0.62) continue;
    if (!world.isSolid(x, y + 1, z)) continue;
    let open = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!world.isSolid(x + dx, y, z + dz)) open += 1;
    if (open === 0) continue;
    cells.push({ x, y, z });
  }
  cells.slice(0, 4).forEach((cell, index) => {
    if (!game.crumble.crack(cell.x, cell.y, cell.z)) return;
    const entry = game.crumble.pending[game.crumble.pending.length - 1];
    if (entry) entry.left = [0.45, 0.9, 1.3, 1.6][index] ?? 1;
  });
}

function stagePlayScene(game) {
  const angle = Math.PI / 4;
  const tower = buildWatchtower(game, angle, 0.76, 6);
  collectSome(game, 2);
  game.player.spawn(tower.x, tower.z);
  const beacon = game.world.beacon;
  game.player.faceToward(beacon.x, beacon.y + 1.6, beacon.z);
  game.player.applyCamera(game.stage.camera);

  game.stats.integrity = 64;
  game.stats.time = 96;
  game.stats.placed = 21 + tower.placed;
  game.stats.slot = 3;

  crackRim(game, angle + Math.PI);
  game.stage.syncCracks(game.crumble.pending, 8.2);
  game.stage.update(0.016, 8.2);
  game.stage.setBeaconActive(false);
  game.stage.setHighlight(game.currentTarget());
  game.mode = MODE_PLAY;
  game.ui.showPlay();
  game.ui.updateHud(game.stats);
  game.ui.showToast('Crumble warning · the far rim is giving way', 4200);
}

/**
 * Stage the named screenshot scene on a fresh island. `start` shows the title, `play` a
 * crumbling mid-run, and `end` a won run with the beacon lit.
 */
export function stageShot(name, game) {
  game.resetStats();
  game.buildWorld();
  game.mode = MODE_TITLE;

  if (name === 'play' || name === 'end') {
    stagePlayScene(game);
    if (name === 'end') {
      collectSome(game, GAME.shards);
      game.stats.shards = GAME.shards;
      game.stats.integrity = 57;
      game.stats.time = 181;
      game.stats.placed = 54;
      game.stage.setBeaconActive(true);
      game.stage.syncCracks(game.crumble.pending, 12);
      game.stage.update(0.016, 12);
      game.mode = MODE_WON;
      game.ui.showEnd({
        won: true,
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
