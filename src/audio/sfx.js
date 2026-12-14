(function (root) {
  'use strict';

  // Battle sounds (2026-12-14 hit feel), synthesised like the score so there are no sample files.
  // The game queues { kind, pan, level } in game.sfx; the browser loop plays them through the orchestra,
  // so the music volume and mute apply to them too.
  const SHAPES = {
    // [noise: filter type, from Hz, to Hz, seconds, level], then one or more [tone: wave, from Hz, to Hz, seconds, level]
    hit: [['bandpass', 1300, 700, 0.07, 0.5], ['sine', 150, 70, 0.09, 0.55]],
    shot: [['bandpass', 3200, 2400, 0.035, 0.25], null],
    bow: [['highpass', 2600, 1800, 0.05, 0.18], ['triangle', 420, 260, 0.06, 0.12]],
    kill: [['lowpass', 1500, 300, 0.16, 0.55], ['sine', 240, 80, 0.16, 0.5]],
    wood: [['lowpass', 1100, 500, 0.08, 0.45], ['triangle', 190, 120, 0.1, 0.45]],
    stone: [['bandpass', 700, 380, 0.12, 0.6], ['sine', 96, 60, 0.13, 0.5]],
    crash: [['lowpass', 2400, 260, 0.48, 0.85], ['sine', 70, 38, 0.42, 0.7]],
    boom: [['lowpass', 900, 160, 0.42, 0.7], ['sine', 86, 34, 0.45, 0.85]],
    slam: [['lowpass', 700, 120, 0.6, 0.85], ['sine', 58, 26, 0.7, 1]],
    hurt: [['bandpass', 900, 500, 0.1, 0.35], ['square', 300, 150, 0.12, 0.12]],
    thud: [['lowpass', 500, 200, 0.18, 0.4], ['sine', 110, 55, 0.22, 0.6]],
    roar: [['lowpass', 600, 220, 1.3, 0.45], ['sawtooth', 92, 58, 1.3, 0.22]],
    // coins: a bright metal chink (inharmonic partials ring like a struck coin), and the purse taking them
    coin: [['highpass', 8000, 5000, 0.03, 0.14], ['sine', 3520, 3460, 0.2, 0.2], ['sine', 5280, 5200, 0.13, 0.1], ['sine', 2349, 2340, 0.09, 0.08]],
    gold: [['bandpass', 6000, 4000, 0.04, 0.12], ['sine', 1976, 1990, 0.24, 0.2], ['sine', 2637, 2650, 0.2, 0.14], ['sine', 3951, 3960, 0.12, 0.08]]
  };

  function noiseBuffer(context) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 1.4), context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1873;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    return buffer;
  }

  function play(orchestra, effect) {
    const shape = SHAPES[effect.kind];
    if (!shape || !orchestra) return;
    const context = orchestra.context, now = context.currentTime + 0.005;
    if (!orchestra.sfxBus) {
      orchestra.sfxBus = context.createGain();
      orchestra.sfxBus.gain.value = 0.55;
      orchestra.sfxBus.connect(orchestra.output);
      orchestra.sfxNoise = noiseBuffer(context);
    }
    let out = orchestra.sfxBus;
    if (context.createStereoPanner) {
      const pan = context.createStereoPanner();
      pan.pan.value = effect.pan || 0;
      pan.connect(out);
      out = pan;
    }
    const level = Math.max(0, Math.min(1.2, effect.level ?? 1));
    const [noise, ...tones] = shape;
    if (noise) {
      const [type, from, to, length, gain] = noise;
      const source = context.createBufferSource();
      source.buffer = orchestra.sfxNoise;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(from, now);
      filter.frequency.exponentialRampToValueAtTime(to, now + length);
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(gain * level, now);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + length);
      source.connect(filter).connect(envelope).connect(out);
      source.start(now, Math.random() * 0.3);
      source.stop(now + length + 0.02);
    }
    for (const tone of tones) {
      if (!tone) continue;
      const [wave, from, to, length, gain] = tone;
      const oscillator = context.createOscillator();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(from, now);
      oscillator.frequency.exponentialRampToValueAtTime(to, now + length);
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(gain * level, now + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + length);
      oscillator.connect(envelope).connect(out);
      oscillator.start(now);
      oscillator.stop(now + length + 0.02);
    }
  }

  root.LongNightSfx = { play, SHAPES };
})(globalThis);
