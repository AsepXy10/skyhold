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
    audio.mine();
  }

  function place() {
    if (game.mode !== MODE_PLAY) return;
    const hit = currentTarget();
    if (!hit) return;
    const x = hit.x + hit.normal.x;
    const y = hit.y + hit.normal.y;
    const z = hit.z + hit.normal.z;
    if (game.player.overlapsBlock(x, y, z)) return;
    const existing = game.world.get(x, y, z);
    if (existing !== BLOCK.AIR && existing !== BLOCK.WATER) return;
    const id = HOTBAR[game.stats.slot];
    game.world.set(x, y, z, id);
    game.stats.placed += 1;
    game.stats.integrity = Math.min(GAME.integrity, game.stats.integrity + CRUMBLE.repair);
    game.crumble.unmark(x, y, z);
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
      ui.showToast(`${game.stats.shards} of ${GAME.shards} skyshards recovered`);
      if (game.stats.shards >= GAME.shards) {
        stage.setBeaconActive(true);
        ui.showToast('The beacon is awake — return to the centre of the island', 4200);
      } else {
        game.stats.integrity = Math.min(GAME.integrity, game.stats.integrity + 3);
      }
    }
  }

  function finish(won, reason) {
    if (game.mode !== MODE_PLAY) return;
    game.mode = won ? MODE_WON : MODE_LOST;
    stage.setHighlight(null);
    input?.exitLock();
    if (won) audio.win();
    else audio.lose();
    ui.showEnd({
      won,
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
        audio.crumble();
      } else if (event.type === 'fall') {
        stats.integrity -= CRUMBLE.integrityLoss;
        stage.spawnDebris(event.x, event.y, event.z, event.block, 1);
        changed = true;
      }
    }
    if (changed) stage.refresh();

    collectShards();

    if (game.stats.integrity <= GAME.lowIntegrity && !lowWarned) {
      lowWarned = true;
      ui.showToast('The edge is giving way — place blocks to repair the island', 3600);
    }
    if (game.stats.integrity > GAME.lowIntegrity) lowWarned = false;

    if (game.player.body.y < WORLD.voidY + 10) {
      finish(false, 'You stepped past the edge and the sky swallowed you whole.');
      return;
    }
    if (stats.integrity <= 0) {
      stats.integrity = 0;
      finish(false, 'The last of Skyhold cracked away beneath your feet.');
      return;
    }
    if (stats.shards >= GAME.shards) {
      const beacon = game.world.beacon;
      const dx = beacon.x - game.player.body.x;
      const dy = beacon.y + 1.8 - (game.player.body.y + 0.9);
      const dz = beacon.z - game.player.body.z;
      if (dx * dx + dy * dy + dz * dz <= GAME.beaconReach * GAME.beaconReach) {
        finish(true, 'All six skyshards are home, and the beacon burns over a whole island.');
        return;
      }
    }

    stage.setHighlight(currentTarget());
    stage.syncCracks(game.crumble.pending, elapsed);
    stage.setBeaconActive(stats.shards >= GAME.shards);
    stage.update(dt, elapsed);
    ui.updateHud(stats);
  }

  function start() {
    resetStats();
    buildWorld();
    spawn();
    game.mode = MODE_PLAY;
    stage.setHighlight(null);
    stage.clearCracks();
    ui.showPlay();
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
