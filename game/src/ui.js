// The DOM layer: hotbar, integrity bar, shard pips, clock, toast messages, and the title,
// pause and end screens. The 3D canvas owns the world; this file owns everything on top.

import { BLOCKS, GAME, HOTBAR } from './config.js';

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  return `${String(minutes).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function createUI({ seed, onStart, onRestart, onResume }) {
  const byId = (id) => document.getElementById(id);
  const hud = byId('hud');
  const title = byId('title-screen');
  const pause = byId('pause-screen');
  const end = byId('end-screen');
  const integrityPanel = byId('integrity-panel');
  const integrityFill = byId('integrity-fill');
  const integrityValue = byId('integrity-value');
  const shardCount = byId('shard-count');
  const shardPips = byId('shard-pips');
  const placedCount = byId('placed-count');
  const timeValue = byId('time-value');
  const toast = byId('toast');
  const hint = byId('hint');
  const hotbar = byId('hotbar');
  const danger = byId('danger-flash');
  const repairFloat = byId('repair-float');
  const endCard = byId('end-card');
  const endKicker = byId('end-kicker');
  const endTitle = byId('end-title');
  const endReason = byId('end-reason');
  const endTime = byId('end-time');
  const endShards = byId('end-shards');
  const endPlaced = byId('end-placed');
  const endIntegrity = byId('end-integrity');

  byId('seed-label').textContent = String(seed);

  const slots = HOTBAR.map((id, index) => {
    const info = BLOCKS[id];
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.title = `${info.name} (${index + 1})`;
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(index + 1);
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = `linear-gradient(145deg, ${info.ui}, ${info.ui} 55%, rgba(0,0,0,0.35)), repeating-linear-gradient(0deg, transparent 0 4px, rgba(0,0,0,0.14) 4px 5px)`;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = info.name;
    slot.append(key, swatch, name);
    hotbar.append(slot);
    return slot;
  });

  const pips = [];
  for (let i = 0; i < GAME.shards; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'shard-pip';
    shardPips.append(pip);
    pips.push(pip);
  }

  let toastTimer = 0;
  let last = {};
  let low = false;

  function showToast(message, duration = 2400) {
    if (!message) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), duration);
  }

  function setSlot(slot) {
    slots.forEach((element, index) => element.classList.toggle('active', index === slot));
  }

  /** Pop the shard pips when one is collected, so the count change is impossible to miss. */
  function flashShards() {
    shardPips.classList.remove('flash');
    void shardPips.offsetWidth;
    shardPips.classList.add('flash');
  }

  /** A quick warning hit on the screen edge, then the steady low-integrity pulse. */
  function warnLow() {
    danger.classList.remove('on', 'hit');
    void danger.offsetWidth;
    danger.classList.add('on', 'hit');
  }

  function showRepair(amount) {
    repairFloat.textContent = `+${amount.toFixed(1)} integrity`;
    repairFloat.classList.remove('show');
    void repairFloat.offsetWidth;
    repairFloat.classList.add('show');
  }

  function updateHud(state) {
    const raw = Math.max(0, Math.min(100, state.integrity));
    const integrity = Math.round(raw);
    const width = raw.toFixed(2);
    if (last.width !== width) {
      integrityFill.style.width = `${width}%`;
      last.width = width;
    }
    if (last.integrity !== integrity) {
      integrityValue.textContent = `${integrity}%`;
      const hue = 142 - (1 - integrity / 100) * 130;
      integrityFill.style.background = `linear-gradient(90deg, hsl(${hue}, 58%, 48%), hsl(${hue + 18}, 62%, 60%))`;
      last.integrity = integrity;
    }
    const isLow = integrity <= GAME.lowIntegrity;
    if (isLow !== low) {
      low = isLow;
      integrityPanel.classList.toggle('low', isLow);
      danger.classList.toggle('on', isLow);
    }
    if (last.shards !== state.shards) {
      shardCount.textContent = `${state.shards} / ${GAME.shards}`;
      pips.forEach((pip, index) => pip.classList.toggle('filled', index < state.shards));
      hint.textContent = state.shards >= GAME.shards
        ? 'The beacon is awake · return to the centre of the island'
        : 'Left click mine · right click place · 1–6 choose a block · Space jump · Shift sprint';
      last.shards = state.shards;
    }
    if (last.placed !== state.placed) {
      placedCount.textContent = String(state.placed);
      last.placed = state.placed;
    }
    const clock = formatTime(state.time);
    if (last.clock !== clock) {
      timeValue.textContent = clock;
      last.clock = clock;
    }
    if (last.slot !== state.slot) {
      setSlot(state.slot);
      last.slot = state.slot;
    }
  }

  function showTitle() {
    title.classList.remove('hidden');
    pause.classList.add('hidden');
    end.classList.add('hidden');
    hud.classList.add('hidden');
    danger.classList.remove('on');
  }

  function showPlay() {
    title.classList.add('hidden');
    pause.classList.add('hidden');
    end.classList.add('hidden');
    hud.classList.remove('hidden');
  }

  function showPause() {
    pause.classList.remove('hidden');
  }

  function hidePause() {
    pause.classList.add('hidden');
  }

  function showEnd({ won, outcome, time, shards, placed, integrity, reason }) {
    const ending = {
      won: { kicker: 'The beacon burns', title: 'ISLAND SECURED' },
      void: { kicker: 'The sky yawns', title: 'LOST TO THE VOID' },
      gone: { kicker: 'The last stone falls', title: 'SKYHOLD IS GONE' },
    }[outcome] || { kicker: 'The sky lets go', title: won ? 'ISLAND SECURED' : 'LOST TO THE VOID' };
    endCard.classList.toggle('lost', !won);
    endKicker.textContent = ending.kicker;
    endTitle.textContent = ending.title;
    endReason.textContent = reason;
    endTime.textContent = formatTime(time);
    endShards.textContent = `${shards} / ${GAME.shards}`;
    endPlaced.textContent = String(placed);
    endIntegrity.textContent = `${Math.max(0, Math.round(integrity))}%`;
    end.classList.remove('hidden');
    pause.classList.add('hidden');
    hud.classList.add('hidden');
    danger.classList.remove('on');
  }

  byId('start-button').addEventListener('click', (event) => {
    event.currentTarget.blur();
    onStart();
  });
  byId('restart-button').addEventListener('click', (event) => {
    event.currentTarget.blur();
    onRestart();
  });
  byId('resume-button').addEventListener('click', (event) => {
    event.currentTarget.blur();
    onResume();
  });
  byId('pause-restart-button').addEventListener('click', (event) => {
    event.currentTarget.blur();
    onRestart();
    hidePause();
  });

  setSlot(0);

  return {
    showTitle,
    showPlay,
    showPause,
    hidePause,
    showEnd,
    updateHud,
    showToast,
    showRepair,
    flashShards,
    warnLow,
  };
}
