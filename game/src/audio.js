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
      master.gain.value = 0.4;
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
      const pitch = 0.9 + Math.random() * 0.2;
      noise(0.1, { gain: 0.16, frequency: 620 * pitch, type: 'bandpass' });
      tone(165 * pitch, 68, 0.13, { type: 'triangle', gain: 0.14 });
    },

    place() {
      const pitch = 0.94 + Math.random() * 0.12;
      tone(320 * pitch, 175 * pitch, 0.1, { type: 'triangle', gain: 0.12 });
      noise(0.045, { gain: 0.06, frequency: 1600 });
    },

    shard() {
      tone(880, 880, 0.3, { type: 'sine', gain: 0.12 });
      tone(1174.7, 1174.7, 0.4, { type: 'sine', gain: 0.1, delay: 0.07 });
      tone(1760, 1760, 0.52, { type: 'sine', gain: 0.08, delay: 0.14 });
      tone(2637, 2637, 0.45, { type: 'sine', gain: 0.04, delay: 0.2 });
      noise(0.28, { gain: 0.04, frequency: 4200, type: 'highpass' });
    },

    crumble() {
      // A short, hollow knock under the stone: urgent without becoming a siren.
      tone(112, 72, 0.22, { type: 'triangle', gain: 0.13 });
      noise(0.13, { gain: 0.09, frequency: 270, type: 'lowpass' });
      tone(84, 54, 0.18, { type: 'sine', gain: 0.08, delay: 0.1 });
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
