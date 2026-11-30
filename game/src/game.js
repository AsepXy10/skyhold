// The rules of a run: island, player, shards and beacon, the crumbling clock, integrity,
// mining and placing, and the two ways a run can end. It talks to the stage for visuals and the
// UI for numbers, but owns every decision.

import { BLOCK, CRUMBLE, GAME, HOTBAR, PLAYER, WORLD } from './config.js';
import { createCrumble } from './crumble.js';
import { createPlayer } from './player.js';
import { raycastVoxel } from './targeting.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const origin = new THREE.Vector3();
const forward = new THREE.Vector3();
const SPAWN = { x: 4, z: 2 };

export function createGame({ seed, stage, ui, audio, input }) {
  const game = {
    seed,
    mode: MODE_TITLE,
    stage,
    ui,
    audio,
    input,
    stats: { integrity: GAME.integrity, shards: 0, placed: 0, mined: 0, time: 0, slot: 0 },
  };
  let lowWarned = false;
  let elapsed = 0;
  const shake = { time: 0, duration: 1, strength: 0 };

  function addShake(duration, strength) {
    if (shake.time <= 0) {
      shake.time = duration;
      shake.duration = duration;
      shake.strength = strength;
      return;
    }
    shake.time = Math.max(shake.time, duration);
    shake.duration = Math.max(shake.duration, duration);
    shake.strength = Math.max(shake.strength, strength);
  }

  function resetShake() {
    shake.time = 0;
    shake.duration = 1;
    shake.strength = 0;
  }

  function applyShake(dt) {
    if (shake.time <= 0) {
      shake.strength = 0;
      return;
    }
    const falloff = shake.time / Math.max(0.001, shake.duration);
    const amp = shake.strength * falloff;
    stage.camera.position.x += Math.sin(elapsed * 94) * amp;
    stage.camera.position.y += Math.cos(elapsed * 119) * amp * 0.65;
    stage.camera.rotation.z += Math.sin(elapsed * 71) * amp * 0.075;
    shake.time = Math.max(0, shake.time - dt);
  }

  function buildWorld() {
    game.world = createWorld(seed);
    game.player = createPlayer(game.world);
    game.crumble = createCrumble(game.world, seed + 1);
    stage.setWorld(game.world);
    stage.setBeaconActive(false);
  }

  function spawn() {
    game.player.spawn(SPAWN.x, SPAWN.z);
    const shard = game.world.shards[0];
    if (shard) game.player.faceToward(shard.x, shard.y, shard.z);
    game.player.applyCamera(stage.camera);
  }

  function resetStats() {
    Object.assign(game.stats, { integrity: GAME.integrity, shards: 0, placed: 0, mined: 0, time: 0, slot: 0 });
    lowWarned = false;
  }

  function currentTarget() {
    game.player.eye(origin);
    game.player.forwardVector(forward);
    return raycastVoxel(origin, forward, PLAYER.reach, game.world);
  }

  function mine() {
    if (game.mode !== MODE_PLAY) return;
    const hit = currentTarget();
    if (!hit) return;
    game.world.remove(hit.x, hit.y, hit.z);
    game.stats.mined += 1;
    game.crumble.unmark(hit.x, hit.y, hit.z);
    stage.refresh();
    stage.spawnDebris(hit.x, hit.y, hit.z, hit.id, 0.35);
    stage.spawnPuff(hit.x, hit.y, hit.z, 0xd7d1bd, 0.9);
    audio.mine();
  }

  const open = (cell) => cell === BLOCK.AIR || cell === BLOCK.WATER;

  /**
   * Where a block would go. The crosshair's face wins; when it has nothing to offer — over the
   * void, or aimed straight down at your own feet — the platform you stand on is extended one
   * cell in the direction you face. That is the bridge: look down past the edge and place.
   */
  function placementCells() {
    const usable = (cell) => open(game.world.get(cell.x, cell.y, cell.z)) && !game.player.overlapsBlock(cell.x, cell.y, cell.z);
    const hit = currentTarget();
    if (hit) {
      const cell = { x: hit.x + hit.normal.x, y: hit.y + hit.normal.y, z: hit.z + hit.normal.z };
      if (usable(cell)) return [cell];
    }
    const body = game.player.body;
    // A block straight under your feet while you are in the air: the jump-and-place scaffold.
    if (!body.onGround) {
      const scaffold = { x: Math.floor(body.x), y: Math.floor(body.y - 0.02) - 1, z: Math.floor(body.z) };
      if (usable(scaffold)) return [scaffold];
    }
    game.player.forwardVector(forward);
    const flat = Math.hypot(forward.x, forward.z);
    if (flat < 0.3 || body.pitch > -0.25) return [];
    const ux = forward.x / flat;
    const uz = forward.z / flat;
    const feetX = Math.floor(body.x);
    const feetZ = Math.floor(body.z);
    // Resting feet can sit exactly on a block top, so find the supporting block, not a guess.
    let row = Math.floor(body.y);
    while (row > body.y - 3 && !game.world.isSolid(feetX, row, feetZ)) row -= 1;
    // You must be standing on the row you extend, so this can never build in mid-air.
    if (!game.world.isSolid(feetX, row, feetZ)) return [];
    const sx = Math.sign(ux);
    const sz = Math.sign(uz);
    const cells = [];
    const straight = Math.abs(ux) >= Math.abs(uz) ? { x: feetX + sx, z: feetZ } : { x: feetX, z: feetZ + sz };
    cells.push({ ...straight, y: row });
    // A diagonal heading walks a stair, so lay the corner cell too and the path stays underfoot.
    if (Math.abs(ux) > 0.35 && Math.abs(uz) > 0.35) cells.push({ x: feetX + sx, y: row, z: feetZ + sz });
    return cells.filter(usable);
  }

  function place() {
    if (game.mode !== MODE_PLAY) return;
    const cells = placementCells();
    if (cells.length === 0) return;
    const id = HOTBAR[game.stats.slot];
    for (const { x, y, z } of cells) {
      game.world.set(x, y, z, id);
      game.stats.placed += 1;
      const before = game.stats.integrity;
      game.stats.integrity = Math.min(GAME.integrity, game.stats.integrity + CRUMBLE.repair);
      const repaired = game.stats.integrity - before;
      if (repaired >= 0.05) ui.showRepair(repaired);
      game.crumble.unmark(x, y, z);
      stage.spawnPlaceFlash(x, y, z);
    }
    stage.refresh();
    audio.place();
  }

  function collectShards() {
    const shards = game.world.shards;
    for (let i = 0; i < shards.length; i += 1) {
      const shard = shards[i];
      if (shard.collected) continue;
      const dx = shard.x - game.player.body.x;
      const dy = shard.y - (game.player.body.y + 0.9);
      const dz = shard.z - game.player.body.z;
      if (dx * dx + dy * dy + dz * dz > GAME.shardReach * GAME.shardReach) continue;
      shard.collected = true;
      game.stats.shards += 1;
      stage.collectShard(i);
      audio.shard();
      ui.flashShards();
      ui.showToast(`${game.stats.shards} of ${GAME.shards} skyshards recovered`);
      if (game.stats.shards >= GAME.shards) {
        stage.setBeaconActive(true);
        ui.showToast('The beacon is awake — return to the centre of the island', 4200);
      } else {
        game.stats.integrity = Math.min(GAME.integrity, game.stats.integrity + 3);
      }
    }
  }

  function finish(won, outcome, reason) {
    if (game.mode !== MODE_PLAY) return;
    game.mode = won ? MODE_WON : MODE_LOST;
    resetShake();
    stage.setHighlight(null);
    input?.exitLock();
    if (won) audio.win();
    else audio.lose();
    ui.showEnd({
      won,
      outcome,
      time: game.stats.time,
      shards: game.stats.shards,
      placed: game.stats.placed,
      integrity: game.stats.integrity,
      reason,
    });
  }

  function update(dt) {
    elapsed += dt;
    if (game.mode !== MODE_PLAY) {
      stage.update(dt, elapsed);
      return;
    }

    const stats = game.stats;
    stats.time += dt;
    if (game.player.body.y > WORLD.voidY + 10) {
      stats.integrity = Math.max(0, stats.integrity - CRUMBLE.drain * dt);
    }
    const lookDelta = input.takeLook();
    const movement = input.move();
    game.player.update(dt, { ...movement, lookX: lookDelta.x, lookY: lookDelta.y });
    game.player.applyCamera(stage.camera);

    const slot = input.takeSlot();
    if (slot >= 0 && slot < HOTBAR.length) stats.slot = slot;

    const actions = input.takeActions();
    if (actions.mine) mine();
    if (actions.place) place();

    const events = game.crumble.update(dt, stats.integrity);
    let changed = false;
    for (const event of events) {
      if (event.type === 'crack') {
        addShake(0.16, 0.035);
      } else if (event.type === 'fall') {
        stats.integrity -= CRUMBLE.integrityLoss;
        stage.spawnFallingBlock(event.x, event.y, event.z, event.block);
        stage.spawnDebris(event.x, event.y, event.z, event.block, 0.45);
        addShake(0.3, 0.12);
        changed = true;
      }
    }
    let warned = false;
    for (const entry of game.crumble.pending) {
      if (entry.warned || entry.left > CRUMBLE.warningLead) continue;
      entry.warned = true;
      if (!warned) {
        warned = true;
        audio.crumble();
        addShake(0.42, 0.17);
      }
    }
    if (changed) stage.refresh();

    collectShards();

    if (game.stats.integrity <= GAME.lowIntegrity && !lowWarned) {
      lowWarned = true;
      ui.warnLow();
      ui.showToast('The edge is giving way — place blocks to repair the island', 3600);
    }
    if (game.stats.integrity > GAME.lowIntegrity) lowWarned = false;

    if (game.player.body.y < WORLD.voidY + 10) {
      finish(false, 'void', 'You stepped past the edge and the sky swallowed you whole.');
      return;
    }
    if (stats.integrity <= 0) {
      stats.integrity = 0;
      finish(false, 'gone', 'The last of Skyhold cracked away beneath your feet.');
      return;
    }
    if (stats.shards >= GAME.shards) {
      const beacon = game.world.beacon;
      const dx = beacon.x - game.player.body.x;
      const dy = beacon.y + 1.8 - (game.player.body.y + 0.9);
      const dz = beacon.z - game.player.body.z;
      if (dx * dx + dy * dy + dz * dz <= GAME.beaconReach * GAME.beaconReach) {
        finish(true, 'won', 'All six skyshards are home, and the beacon burns over a whole island.');
        return;
      }
    }

    stage.setHighlight(currentTarget());
    stage.syncCracks(game.crumble.pending, elapsed);
    stage.setBeaconActive(stats.shards >= GAME.shards);
    stage.update(dt, elapsed);
    applyShake(dt);
    ui.updateHud(stats);
  }

  function start() {
    resetStats();
    buildWorld();
    spawn();
    game.mode = MODE_PLAY;
    resetShake();
    stage.setHighlight(null);
    stage.clearCracks();
    ui.showPlay();
    ui.hidePause();
    ui.updateHud(game.stats);
    audio.resume();
    ui.showToast('Six skyshards. One crumbling island.', 3200);
  }

  buildWorld();
  spawn();
  ui.updateHud(game.stats);

  return {
    ...game,
    get world() {
      return game.world;
    },
    get player() {
      return game.player;
    },
    get crumble() {
      return game.crumble;
    },
    get stats() {
      return game.stats;
    },
    get mode() {
      return game.mode;
    },
    set mode(value) {
      game.mode = value;
    },
    start,
    update,
    mine,
    place,
    finish,
    currentTarget,
    resetStats,
    buildWorld,
    spawn,
    get elapsed() {
      return elapsed;
    },
  };
}
