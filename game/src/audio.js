// Every sound in Skyhold is made here with the WebAudio API: short noise bursts for digging
// and building, a glassy chime for shards, a low warning for the crumbling edge, and two
// little fanfares for the end of a run.

export function createAudio() {
  let context = null;
  let master = null;
  let noiseBuffer = null;

  function ensure() {
    if (!context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.45;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function getNoise() {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.floor(context.sampleRate * 0.5);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function tone(freq, endFreq, duration, { delay = 0, type = 'sine', gain = 0.18, attack = 0.006 } = {}) {
    const ctx = ensure();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function noise(duration, { delay = 0, gain = 0.16, frequency = 900, type = 'bandpass' } = {}) {
    const ctx = ensure();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = getNoise();
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.8;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  return {
    resume: ensure,

    mine() {
      noise(0.13, { gain: 0.22, frequency: 720 });
      tone(150, 62, 0.16, { type: 'triangle', gain: 0.2 });
    },

    place() {
      tone(330, 190, 0.11, { type: 'triangle', gain: 0.17 });
      noise(0.055, { gain: 0.09, frequency: 1500 });
    },

    shard() {
      tone(880, 880, 0.34, { type: 'sine', gain: 0.14 });
      tone(1174.7, 1174.7, 0.4, { type: 'sine', gain: 0.11, delay: 0.07 });
      tone(1760, 1760, 0.5, { type: 'sine', gain: 0.09, delay: 0.14 });
      noise(0.28, { gain: 0.05, frequency: 4200, type: 'highpass' });
    },

    crumble() {
      tone(150, 70, 0.5, { type: 'sawtooth', gain: 0.12 });
      tone(196, 98, 0.32, { type: 'triangle', gain: 0.08, delay: 0.13 });
      noise(0.35, { gain: 0.08, frequency: 260, type: 'lowpass' });
    },

    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => tone(freq, freq, 0.55, { type: 'triangle', gain: 0.12, delay: i * 0.11 }));
      tone(261.6, 261.6, 1.4, { type: 'sine', gain: 0.08, delay: 0.1 });
    },

    lose() {
      const notes = [329.6, 293.7, 246.9, 196];
      notes.forEach((freq, i) => tone(freq, freq * 0.94, 0.55, { type: 'triangle', gain: 0.13, delay: i * 0.16 }));
      noise(0.9, { gain: 0.1, frequency: 180, type: 'lowpass' });
    },
  };
}
