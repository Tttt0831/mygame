(function (root) {
  'use strict';

  function sceneFor(game) {
    if (game.state === 'lost') return 'lost';
    if (game.state === 'safe' || game.state === 'won') return 'homeward';
    if (game.state !== 'playing') return 'title';
    if (game.dragon) return 'homeward';
    if (game.raid?.final && root.LongNightExpedition.active(game, game.raid.target)) return 'final';
    if (root.LongNightDoom?.active(game)) return 'final';
    if (game.phase === 'blood') return 'blood';
    return game.phase === 'night' ? 'night' : 'day';
  }

  // Indices into the four treble strings in each chord. Zero lets the strings ring.
  const picking = {
    open:    [1, 0, 2, 0, 3, 0],
    rocking: [1, 2, 0, 4, 3, 0],
    flow:    [1, 2, 3, 4, 0, 2],
    shadow:  [1, 0, 0, 2, 0, 0],
    tread:   [1, 0, 2, 1, 0, 3],
    rush:    [1, 2, 1, 3, 2, 4]
  };
  const drumHits = [
    [0, 0, 0, 0, 0, 0],
    [1, 0, 0, .45, 0, 0],
    [1, 0, .3, .72, 0, 0],
    [1, 0, .4, .8, 0, .45]
  ];
  const spectra = {
    cello: [1, .48, .22, .12, .07, .04, .02],
    strings: [1, .42, .26, .14, .08, .05, .03, .02],
    flute: [1, .11, .075, .017, .012],
    horn: [1, .64, .44, .26, .14, .065, .032],
    harp: [1, .32, .1, .04],
    pick: [.08, .7, 1, .5, .38, .17, .09, .12],
    drum: [1, .22, .13]
  };

  function noise(context, duration, channels, decay) {
    const buffer = context.createBuffer(channels, Math.ceil(context.sampleRate * duration), context.sampleRate);
    // Keep the audio independent of the simulation's random draws.
    let seed = 79421;
    for (let channel = 0; channel < channels; channel++) {
      const data = buffer.getChannelData(channel);
      let previous = 0;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        previous = .55 * previous + .45 * (seed / 2147483648 - 1);
        data[i] = previous * (1 - i / data.length) ** decay;
      }
    }
    return buffer;
  }

  class Orchestra {
    constructor(context) {
      this.context = context;
      this.output = context.createGain();
      this.output.gain.value = 0;
      this.output.connect(context.destination);
      this.mix = context.createGain();
      this.mix.connect(this.output);
      const room = context.createConvolver();
      room.buffer = noise(context, 2.1, 2, 3.4);
      const reflection = context.createGain();
      reflection.gain.value = .26;
      this.mix.connect(room).connect(reflection).connect(this.output);
      this.drumSkin = noise(context, .17, 1, 4);
      this.waves = {};
      for (const [name, spectrum] of Object.entries(spectra)) {
        this.waves[name] = context.createPeriodicWave(new Float32Array(spectrum.length + 1), [0, ...spectrum]);
      }
    }

    start(scene, at, openingBar) {
      const bus = this.context.createGain();
      bus.connect(this.mix);
      bus.gain.setValueAtTime(0, at);
      bus.gain.setTargetAtTime(1, at, .22);
      const pan = position => {
        const channel = this.context.createStereoPanner();
        channel.pan.value = position;
        channel.connect(bus);
        return channel;
      };
      return {
        scene, bus, center: bus, left: pan(-.36), right: pan(.31),
        bar: openingBar, beat: 0, nextAt: at, ended: false
      };
    }

    tone(channel, voice, pitch, at, level, attack, hold, tail, cents = 0) {
      const oscillator = this.context.createOscillator();
      oscillator.setPeriodicWave(this.waves[voice]);
      const hz = 440 * 2 ** ((pitch - 69) / 12);
      oscillator.frequency.setValueAtTime(hz, at);
      oscillator.detune.value = cents;
      if (voice === 'drum') oscillator.frequency.exponentialRampToValueAtTime(hz * .47, at + .105);
      if (voice === 'flute' || voice === 'horn') {
        oscillator.detune.setValueAtTime(-15, at);
        oscillator.detune.linearRampToValueAtTime(0, at + attack);
        // Gentle vibrato on held notes only.
        for (let t = .23; t < hold; t += .2) {
          oscillator.detune.linearRampToValueAtTime(5, at + t);
          oscillator.detune.linearRampToValueAtTime(-5, at + t + .1);
        }
      }
      const gain = this.context.createGain();
      const end = at + hold + tail;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level, at + attack);
      if (hold > attack) gain.gain.linearRampToValueAtTime(level * .76, at + hold);
      gain.gain.exponentialRampToValueAtTime(.00005, end);
      oscillator.connect(gain).connect(channel);
      oscillator.start(at);
      oscillator.stop(end + .01);
    }

    pluck(channel, pitch, at, level) {
      // The bright attack dies away much sooner than the body of the string.
      this.tone(channel, 'harp', pitch, at, level, .008, .01, 2.45, -3);
      this.tone(channel, 'pick', pitch, at, level * .39, .004, .005, .43, 5);
    }

    drum(channel, at, level, downbeat) {
      this.tone(channel, 'drum', downbeat ? 48 : 55, at, level, .006, .014, .81);
      const strike = this.context.createBufferSource();
      strike.buffer = this.drumSkin;
      const gain = this.context.createGain();
      gain.gain.value = level * .47;
      strike.connect(gain).connect(channel);
      strike.start(at);
    }

    cue(kind) {
      const now = this.context.currentTime + .015;
      if (kind === 'task' || kind === 'coin') {
        this.pluck(this.mix, 81, now, .11);
        this.pluck(this.mix, kind === 'coin' ? 93 : 88, now + .11, .085);
      } else if (kind === 'dawn') {
        for (const delay of [0, .19, .54, 1.3, 1.46]) {
          const at = now + delay;
          const bird = this.context.createOscillator();
          const envelope = this.context.createGain();
          bird.frequency.setValueAtTime(1610, at);
          bird.frequency.exponentialRampToValueAtTime(2380, at + .054);
          bird.frequency.exponentialRampToValueAtTime(1850, at + .125);
          envelope.gain.setValueAtTime(0, at);
          envelope.gain.linearRampToValueAtTime(.024, at + .016);
          envelope.gain.exponentialRampToValueAtTime(.0001, at + .15);
          bird.connect(envelope).connect(this.mix);
          bird.start(at);
          bird.stop(at + .16);
        }
      } else if (kind === 'dusk') {
        this.tone(this.mix, 'horn', 50, now, .122, .16, .84, .65);
        this.tone(this.mix, 'horn', 57, now + .91, .114, .18, 1.9, 1.2);
      } else {
        this.drum(this.mix, now, .18, true);
        if (kind !== 'night') this.drum(this.mix, now + .32, .16, true);
      }
    }

    playPulse(track, score) {
      const { center, left, right, bar, beat, nextAt: at } = track;
      const { chord, melody, lead, pattern, drums } = score.bars[bar];
      const { pulse } = score;
      if (!beat) {
        this.tone(center, 'cello', chord[0], at, .104, .1, pulse * 4.4, .86);
        // Split bows across the room, with a small difference in tuning and attack.
        const harmony = chord[3];
        this.tone(left, 'strings', harmony, at, .031, .37, pulse * 5.3, 1.02, -6);
        this.tone(right, 'strings', harmony, at + .036, .031, .45, pulse * 5.3, .98, 6);
        if (drums >= 2) this.tone(center, 'cello', chord[0] + 12, at + pulse * 3, .064, .04, pulse * 1.3, .45);
      }
      const string = picking[pattern][beat];
      if (string) {
        const level = [1, .64, .72, .86, .68, .57][beat];
        this.pluck(left, chord[string], at + .014, (lead ? .091 : .13) * level);
      }
      const hit = drumHits[drums][beat];
      if (hit) this.drum(center, at, hit * (.095 + drums * .028), beat === 0);
      if (drums && bar % 8 === 7 && beat === 4) this.drum(center, at, .062, false);

      if (!lead) return;
      for (const note of melody) {
        if (note.beat !== beat) continue;
        const pitch = note.pitch;
        if (lead === 'harp') {
          this.pluck(right, pitch, at, .162);
        } else {
          const length = pulse * note.length;
          const level = lead === 'horn' ? .115 : .092;
          this.tone(right, lead, pitch, at, level, Math.min(.105, length * .26), length * .81, .34);
        }
      }
    }
  }

  class Music {
    constructor() {
      this.AudioContext = root.AudioContext || root.webkitAudioContext;
      this.scene = 'title';
      this.day = 1;
      this.volume = .45;
      this.ducking = false;
      this.visible = true;
      this.track = null;
      this.timer = null;
    }

    async unlock() {
      if (!this.AudioContext || !this.volume || !this.visible) return;
      if (!this.context) {
        const context = new this.AudioContext();
        this.orchestra = new Orchestra(context);
        this.context = context;
        context.addEventListener('statechange', () => this.refresh());
      }
      if (this.context.state !== 'running') await this.context.resume();
      this.refresh();
    }

    setScene(scene, day, ducking, dusk = false) {
      this.day = day || 1;
      if (scene === this.scene && ducking === this.ducking && dusk === this.dusk) return;
      this.dusk = dusk;
      this.scene = scene;
      this.ducking = ducking;
      this.refresh();
    }

    refresh() {
      if (!this.context) return;
      const now = this.context.currentTime;
      const volume = this.visible ? this.volume : 0;
      this.orchestra.output.gain.setTargetAtTime(1.5 * volume ** 1.35 * (this.ducking ? .3 : 1) * (this.dusk ? .48 : 1), now, .045);
      if (!volume || this.context.state !== 'running') {
        root.clearInterval(this.timer);
        this.timer = null;
        return;
      }
      if (this.track?.scene !== this.scene) {
        if (this.track) {
          const { bus } = this.track;
          bus.gain.setTargetAtTime(0, now, .19);
          root.setTimeout(() => bus.disconnect(), 1600);
        }
        const firstBar = this.scene === 'day' ? [0, 8, 40][(this.day - 1) % 3] : 0;
        this.track = this.orchestra.start(this.scene, now + .045, firstBar);
      }
      if (this.timer === null && !this.track.ended) {
        this.timer = root.setInterval(() => this.schedule(), 85);
      }
      this.schedule();
    }

    schedule() {
      const track = this.track;
      const now = this.context.currentTime;
      const score = root.LongNightScore[track.scene];
      if (track.nextAt < now) track.nextAt = now + .035;
      while (!track.ended && track.nextAt < now + .32) {
        this.orchestra.playPulse(track, score);
        track.nextAt += score.pulse;
        if (++track.beat < 6) continue;
        track.beat = 0;
        if (++track.bar < score.bars.length) continue;
        track.bar = 0;
        if (score.once) {
          track.ended = true;
          root.clearInterval(this.timer);
          this.timer = null;
        }
      }
    }
  }

  root.LongNightMusic = { Music, sceneFor };
})(globalThis);
