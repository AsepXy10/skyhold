// The player: a box body that walks, jumps, sprints and falls through the voxel island, plus
// the first-person camera and look angles. Collision is resolved one axis at a time.

import { PLAYER, WORLD } from './config.js';

const EPS = 1e-4;

export function createPlayer(world) {
  const body = {
    x: 0.5,
    y: WORLD.topY + 1,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    onGround: false,
    inWater: false,
    bobPhase: 0,
    bob: 0,
  };

  function intersects() {
    const minX = body.x - PLAYER.halfWidth;
    const maxX = body.x + PLAYER.halfWidth;
    const minY = body.y;
    const maxY = body.y + PLAYER.height;
    const minZ = body.z - PLAYER.halfWidth;
    const maxZ = body.z + PLAYER.halfWidth;
    for (let x = Math.floor(minX + EPS); x <= Math.floor(maxX - EPS); x += 1) {
      for (let y = Math.floor(minY + EPS); y <= Math.floor(maxY - EPS); y += 1) {
        for (let z = Math.floor(minZ + EPS); z <= Math.floor(maxZ - EPS); z += 1) {
          if (world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  function spawn(x, z, yaw = 0, pitch = 0) {
    const top = world.topAt(x, z);
    body.x = x + 0.5;
    body.z = z + 0.5;
    body.y = (top > WORLD.voidY ? top + 1 : WORLD.topY + 1) + EPS;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.yaw = yaw;
    body.pitch = pitch;
    body.onGround = false;
    body.bobPhase = 0;
    body.bob = 0;
  }

  function look(dx, dy) {
    body.yaw -= dx * PLAYER.lookSensitivity;
    body.pitch -= dy * PLAYER.lookSensitivity;
    body.pitch = Math.max(-1.45, Math.min(1.45, body.pitch));
  }

  /** Turn the body to face a world point (used by the staged screenshots). */
  function faceToward(x, y, z) {
    const eyeX = body.x;
    const eyeY = body.y + PLAYER.eye;
    const eyeZ = body.z;
    const dx = x - eyeX;
    const dz = z - eyeZ;
    body.yaw = Math.atan2(-dx, -dz);
    body.pitch = Math.atan2(y - eyeY, Math.hypot(dx, dz));
  }

  /** Whether a block cell overlaps the player's body (blocks may not be placed inside it). */
  function overlapsBlock(x, y, z) {
    return (
      x + 1 > body.x - PLAYER.halfWidth &&
      x < body.x + PLAYER.halfWidth &&
      y + 1 > body.y &&
      y < body.y + PLAYER.height &&
      z + 1 > body.z - PLAYER.halfWidth &&
      z < body.z + PLAYER.halfWidth
    );
  }

  /**
   * One physics step. `controls` carries axis inputs in [-1, 1], jump/sprint booleans and the
   * mouse look delta already consumed from the input layer.
   */
  function update(dt, controls) {
    look(controls.lookX ?? 0, controls.lookY ?? 0);

    body.inWater = world.isWater(Math.floor(body.x), Math.floor(body.y + 0.4), Math.floor(body.z));
    const sprint = controls.sprint && controls.forward > 0;
    const speed = (sprint ? PLAYER.sprint : PLAYER.walk) * (body.inWater ? 0.6 : 1);

    let forward = controls.forward ?? 0;
    let strafe = controls.strafe ?? 0;
    const length = Math.hypot(forward, strafe);
    if (length > 1) {
      forward /= length;
      strafe /= length;
    }
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    const wishX = (-sin * forward + cos * strafe) * speed;
    const wishZ = (-cos * forward - sin * strafe) * speed;
    const accel = body.onGround ? 18 : 7;
    body.vx += (wishX - body.vx) * Math.min(1, accel * dt);
    body.vz += (wishZ - body.vz) * Math.min(1, accel * dt);

    if (controls.jump && body.onGround) {
      body.vy = PLAYER.jump;
      body.onGround = false;
    }
    body.vy -= PLAYER.gravity * dt;
    if (body.inWater) body.vy = Math.max(body.vy, -3);

    const move = (axis, amount) => {
      if (amount === 0) return false;
      body[axis] += amount;
      if (!intersects()) return true;
      body[axis] -= amount;
      return false;
    };

    if (!move('x', body.vx * dt)) body.vx = 0;
    if (!move('z', body.vz * dt)) body.vz = 0;
    body.onGround = false;
    if (!move('y', body.vy * dt)) {
      if (body.vy <= 0) body.onGround = true;
      body.vy = 0;
    }

    const walking = body.onGround && Math.hypot(body.vx, body.vz) > 0.8;
    body.bobPhase += walking ? dt * (sprint ? 15 : 10) : dt * 3;
    const targetBob = walking ? Math.sin(body.bobPhase) * 0.045 : 0;
    body.bob += (targetBob - body.bob) * Math.min(1, dt * 10);
  }

  function applyCamera(camera) {
    camera.position.set(body.x, body.y + PLAYER.eye + body.bob, body.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(body.pitch, body.yaw, 0);
  }

  function forwardVector(target) {
    const cosPitch = Math.cos(body.pitch);
    target.set(-Math.sin(body.yaw) * cosPitch, Math.sin(body.pitch), -Math.cos(body.yaw) * cosPitch);
    return target;
  }

  function eye(target) {
    return target.set(body.x, body.y + PLAYER.eye, body.z);
  }

  return {
    body,
    spawn,
    look,
    faceToward,
    update,
    applyCamera,
    forwardVector,
    eye,
    overlapsBlock,
  };
}
