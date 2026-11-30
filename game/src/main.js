// Boot and the frame loop. It wires the stage, UI, audio, input and rules together, handles
// pointer lock and pause, and serves the four staged screenshot scenes.

import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createStage } from './scene.js';
import { stageShot } from './shots.js';
import { createUI } from './ui.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const stage = createStage(canvas, seed);
const audio = createAudio();
const input = createInput(canvas);

let game;
const ui = createUI({
  seed,
  onStart: startRun,
  onRestart: startRun,
  onResume: resumeRun,
});

game = createGame({ seed, stage, ui, audio, input });
window.__shotReady = false;
window.__skyhold = game;

function startRun() {
  audio.resume();
  game.start();
  input.requestLock();
}

function resumeRun() {
  game.mode = MODE_PLAY;
  ui.hidePause();
  input.requestLock();
}

document.addEventListener('pointerlockchange', () => {
  if (game.mode === MODE_PLAY && document.pointerLockElement !== canvas) {
    game.mode = MODE_PAUSED;
    ui.showPause();
  }
});

canvas.addEventListener('mousedown', () => {
  if (game.mode === MODE_PLAY && !input.isLocked()) input.requestLock();
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && game.mode === MODE_PLAY) {
    game.mode = MODE_PAUSED;
    ui.showPause();
    input.exitLock();
  }
  // A restart is always one key away, even if a browser ever refuses to lock the mouse again.
  if (event.code === 'KeyR' && !event.repeat && [MODE_PAUSED, MODE_WON, MODE_LOST].includes(game.mode)) {
    startRun();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === MODE_PLAY) {
    game.mode = MODE_PAUSED;
    ui.showPause();
    input.exitLock();
  }
});

let last = performance.now();
let clock = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  clock += dt;

  if (game.mode === MODE_TITLE) {
    stage.titleCamera(clock);
    game.update(dt);
  } else if (game.mode === MODE_PLAY) {
    game.update(dt);
  } else {
    stage.update(dt, clock);
  }
  stage.render();
}

if (shot) {
  stageShot(shot, game);
  let painted = 0;
  function paintShot() {
    stage.render();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
} else {
  ui.showTitle();
  requestAnimationFrame(frame);
}
