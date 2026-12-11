// Synthesised pinball sounds, WebAudio only: no audio files, no network. Every call is
// guarded, and the context only starts after the player's first gesture (the loop unlocks it).

export function createSounds() {
  let context = null;
  let master = null;

  function ensure() {
    try {
      if (!context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0.16;
        master.connect(context.destination);
      }
      if (context.state === 'suspended') void context.resume();
      return context;
    } catch {
      return null;
    }
  }

  function tone({ type = 'sine', from = 440, to = null, seconds = 0.08, gain = 1, when = 0 }) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, start);
      if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
      amp.gain.setValueAtTime(gain, start);
      amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(amp);
      amp.connect(master);
      osc.start(start);
      osc.stop(start + seconds + 0.02);
    } catch {
      // A sound that cannot play is a sound skipped, never a crash.
    }
  }

  function noise({ seconds = 0.15, gain = 0.6, when = 0, low = 1200 }) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + when;
      const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = low;
      const amp = ctx.createGain();
      amp.gain.value = gain;
      source.connect(filter);
      filter.connect(amp);
      amp.connect(master);
      source.start(start);
    } catch {
      // As above: skip, never crash.
    }
  }

  return {
    /** Call on the first gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    state() {
      return context ? context.state : 'none';
    },
    flip() {
      tone({ type: 'square', from: 220, to: 440, seconds: 0.05, gain: 0.5 });
    },
    bumper() {
      tone({ type: 'sine', from: 180, to: 90, seconds: 0.12, gain: 1 });
      tone({ type: 'triangle', from: 720, to: 360, seconds: 0.06, gain: 0.4 });
    },
    sling() {
      tone({ type: 'square', from: 330, to: 180, seconds: 0.06, gain: 0.5 });
    },
    target() {
      tone({ type: 'square', from: 880, to: 660, seconds: 0.05, gain: 0.5 });
    },
    rollover() {
      tone({ type: 'sine', from: 660, to: 990, seconds: 0.09, gain: 0.6 });
    },
    ramp() {
      tone({ type: 'sine', from: 523, seconds: 0.07, gain: 0.6 });
      tone({ type: 'sine', from: 659, seconds: 0.07, gain: 0.6, when: 0.07 });
      tone({ type: 'sine', from: 784, seconds: 0.12, gain: 0.6, when: 0.14 });
    },
    orbit() {
      tone({ type: 'sine', from: 392, seconds: 0.07, gain: 0.6 });
      tone({ type: 'sine', from: 523, seconds: 0.07, gain: 0.6, when: 0.07 });
      tone({ type: 'sine', from: 659, seconds: 0.07, gain: 0.6, when: 0.14 });
      tone({ type: 'sine', from: 880, seconds: 0.14, gain: 0.6, when: 0.21 });
    },
    launch() {
      noise({ seconds: 0.25, gain: 0.5, low: 800 });
      tone({ type: 'sine', from: 200, to: 600, seconds: 0.2, gain: 0.3 });
    },
    drain() {
      tone({ type: 'sawtooth', from: 320, to: 70, seconds: 0.35, gain: 0.5 });
    },
    save() {
      tone({ type: 'sine', from: 660, seconds: 0.08, gain: 0.6 });
      tone({ type: 'sine', from: 880, seconds: 0.12, gain: 0.6, when: 0.08 });
    },
    skill() {
      tone({ type: 'sine', from: 784, seconds: 0.08, gain: 0.6 });
      tone({ type: 'sine', from: 1046, seconds: 0.16, gain: 0.6, when: 0.08 });
    },
    tilt() {
      tone({ type: 'sawtooth', from: 140, to: 60, seconds: 0.4, gain: 0.6 });
    },
    lock() {
      tone({ type: 'square', from: 520, to: 390, seconds: 0.08, gain: 0.6 });
      tone({ type: 'square', from: 390, to: 260, seconds: 0.1, gain: 0.6, when: 0.09 });
    },
    multiball() {
      tone({ type: 'sine', from: 523, seconds: 0.09, gain: 0.7 });
      tone({ type: 'sine', from: 659, seconds: 0.09, gain: 0.7, when: 0.09 });
      tone({ type: 'sine', from: 784, seconds: 0.09, gain: 0.7, when: 0.18 });
      tone({ type: 'sine', from: 1046, seconds: 0.2, gain: 0.7, when: 0.27 });
    },
    jackpot() {
      tone({ type: 'triangle', from: 880, seconds: 0.1, gain: 0.8 });
      tone({ type: 'triangle', from: 1174, seconds: 0.1, gain: 0.8, when: 0.1 });
      tone({ type: 'triangle', from: 1568, seconds: 0.24, gain: 0.8, when: 0.2 });
      noise({ seconds: 0.2, gain: 0.25, low: 2000, when: 0.05 });
    },
    wizard() {
      tone({ type: 'sine', from: 1046, seconds: 0.12, gain: 0.6 });
      tone({ type: 'sine', from: 1318, seconds: 0.12, gain: 0.6, when: 0.1 });
      tone({ type: 'sine', from: 1568, seconds: 0.12, gain: 0.6, when: 0.2 });
      tone({ type: 'sine', from: 2093, seconds: 0.3, gain: 0.6, when: 0.3 });
    },
    gameOver() {
      tone({ type: 'sine', from: 523, seconds: 0.14, gain: 0.6 });
      tone({ type: 'sine', from: 392, seconds: 0.14, gain: 0.6, when: 0.14 });
      tone({ type: 'sine', from: 330, seconds: 0.28, gain: 0.6, when: 0.28 });
    },
  };
}
