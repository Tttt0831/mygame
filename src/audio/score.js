(function (root) {
  'use strict';

  // The first note is the cello bass. The remaining four are open lute voicings.
  const chords = {
    Dm: [38, 50, 57, 62, 65], D: [38, 50, 57, 62, 66],
    F:  [41, 53, 57, 60, 65], C: [36, 48, 55, 60, 64],
    G:  [43, 50, 55, 59, 62], Gm: [43, 50, 55, 58, 62],
    Am: [45, 52, 57, 60, 64], A: [45, 52, 57, 61, 64],
    Bb: [34, 53, 58, 62, 65], Eb: [39, 51, 58, 63, 67],
    Bm: [35, 50, 54, 59, 62], Em: [40, 52, 55, 59, 64],
    Dsus: [38, 50, 57, 62, 67], Asus: [45, 52, 57, 62, 64]
  };

  // 6/8, one measure per string. Durations count eighth notes. A dash is a rest.
  function phrase(harmony, lines) {
    return harmony.split(' ').map((chord, index) => {
      const melody = [];
      let beat = 0;
      for (const token of lines[index].split(' ')) {
        const [name, duration = '1'] = token.split(':');
        const length = Number(duration);
        if (name !== '-') {
          const [, letter, accidental, octave] = /^([A-G])([b#]?)(\d)$/.exec(name);
          const key = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter];
          const pitch = (Number(octave) + 1) * 12 + key + ({ b: -1, '#': 1, '': 0 })[accidental];
          melody.push({ beat, pitch, length });
        }
        beat += length;
      }
      if (beat !== 6) throw new Error('Invalid measure: ' + lines[index]);
      return { chord: chords[chord], melody };
    });
  }

  // The hearth call rises a fourth, falls through F and rests on the open D.
  const hearth = phrase('Dm C G Dm F C Gm Dm', [
    'A4:2 D5 C5:2 A4', 'G4:3 E4:2 -', 'G4:2 A4 B4:2 G4', 'A4:4 -:2',
    'A4:2 D5 F5:2 E5', 'C5:3 - G4 A4', 'Bb4:2 A4 G4 F4 E4', 'D4:5 -'
  ]);
  const coast = phrase('F C Dm Am Bb F G Asus', [
    '-:2 C5 A4:2 G4', 'E4:3 G4:2 C5', 'D5:3 A4:2 F4', 'E4:4 -:2',
    'F4 G4 A4 D5:2 C5', 'A4:3 -:2 F4', 'G4:2 D5 B4:2 A4', 'E5:3 D5:2 -'
  ]);
  const road = phrase('Dm G Dm C F G Am Dm', [
    '- A4 D5 E5:2 D5', 'B4:2 G4 A4 B4 D5', 'A4:3 F4:2 E4', 'G4:4 -:2',
    'C5:2 A4 G4 A4 C5', 'B4:2 A4 G4:2 D4', 'E4:2 G4 A4 C5 E5', 'D5:4 -:2'
  ]);
  const field = phrase('G Am F C G Dm C Dm', [
    'B4:3 -:2 A4', 'E4:4 -:2', '-:2 F4 A4:2 C5', 'G4:5 -',
    '-:3 D4 E4 G4', 'F4:4 E4:2', 'C4:3 E4:2 G4', 'D4:5 -'
  ]);
  const dusk = phrase('Dm Bb Gm Am Dm C Bb Asus', [
    'A4:3 -:2 F4', 'D4:4 -:2', 'G4:2 F4 D4:3', 'E4:3 -:3',
    '-:2 A4 D5:2 A4', 'G4:3 E4:2 -', 'F4:3 D4:2 C4', 'E4:5 -'
  ]);
  const watch = phrase('Dm Dm Bb Gm Dm F Eb A', [
    'D4:3 A4:2 -', '-:2 F4 E4:2 D4', 'F4:4 -:2', 'G4:2 D4 Bb3:3',
    'D4:2 A4 D5:2 C5', 'A4:4 -:2', 'G4:2 Eb4 D4:2 Bb3', 'C#4:3 -:3'
  ]);
  const breach = phrase('Dm Eb Dm C Bb Gm Eb A', [
    'D4:2 D4 A4:2 G4', 'Eb4:3 Bb4:2 G4', 'A4:2 F4 D4:2 A3', 'C4:2 G4 E4:3',
    'F4:2 Bb4 D5:2 C5', 'Bb4:2 A4 G4:3', 'Eb4:2 G4 Bb4:2 G4', 'A4:3 C#5:2 -'
  ]);
  const march = phrase('Dm F C Gm Bb Dm Asus A', [
    'D5:2 A4 F4:2 A4', 'C5:3 A4:2 F4', 'G4:2 C5 E5:2 D5', 'Bb4:3 G4:2 -',
    'F4 G4 Bb4 D5:2 C5', 'A4:2 D5 F5:2 E5', 'D5:3 - A4 D5', 'C#5:3 A4:2 -'
  ]);
  const wings = phrase('D A G D Bm G A D', [
    'A4:2 D5 E5:2 F#5', 'E5:3 C#5:2 A4', 'B4:2 G4 D5:2 B4', 'A4:4 -:2',
    'F#4:2 A4 D5:2 E5', 'G5:3 F#5 E5 D5', 'C#5:2 A4 E5:2 C#5', 'D5:5 -'
  ]);
  const haven = phrase('G D Em Bm G D Asus D', [
    'B4:3 - A4 G4', 'F#4:3 D4:2 -', 'G4:2 B4 E5:2 D5', 'B4:4 -:2',
    'G4:2 A4 B4:2 D5', 'A4:3 F#4:2 -', 'E4:3 A4:2 E4', 'D4:5 -'
  ]);
  const ashes = phrase('Bb Gm Dsus Dm', [
    'A4:2 D5 C5:2 A4', 'G4:3 F4:2 D4', 'E4:4 -:2', 'D4:5 -'
  ]);

  // Each entry in the arrangement lasts a phrase. Instrumental passages let the
  // melody fall away while the lute and low strings carry the harmony.
  function section(phrase, lead, pattern, drums = 0) {
    return phrase.map(bar => ({ ...bar, lead, pattern, drums }));
  }

  const arrangements = {
    title: { pulse: .39, bars: [
      ...section(hearth, 'flute', 'rocking'), ...section(coast, 'harp', 'open'),
      ...section(road, 'flute', 'flow'), ...section(field, null, 'rocking')
    ] },
    day: { pulse: .39, bars: [
      ...section(road, 'harp', 'open'), ...section(field, 'flute', 'rocking'),
      ...section(coast, null, 'flow'), ...section(hearth, 'harp', 'open'),
      ...section(field, null, 'open'), ...section(road, 'flute', 'flow'),
      ...section(coast, 'harp', 'rocking'), ...section(dusk, 'flute', 'open')
    ] },
    night: { pulse: .32, bars: [
      ...section(watch, 'horn', 'shadow', 1), ...section(dusk, null, 'tread', 1),
      ...section(breach, 'harp', 'shadow', 2), ...section(watch, null, 'tread', 1),
      ...section(march, 'flute', 'tread', 2), ...section(dusk, 'harp', 'shadow', 1)
    ] },
    blood: { pulse: .265, bars: [
      ...section(breach, 'horn', 'tread', 3), ...section(watch, 'harp', 'rush', 2),
      ...section(march, 'horn', 'rush', 3), ...section(dusk, null, 'tread', 1),
      ...section(watch, 'flute', 'shadow', 2), ...section(breach, null, 'rush', 3),
      ...section(march, 'horn', 'tread', 3), ...section(breach, 'harp', 'shadow', 2)
    ] },
    final: { pulse: .245, bars: [
      ...section(march, 'horn', 'rush', 3), ...section(breach, 'harp', 'tread', 3),
      ...section(watch, 'horn', 'shadow', 2), ...section(dusk, null, 'rush', 2),
      ...section(hearth, 'flute', 'tread', 2), ...section(march, 'harp', 'rush', 3),
      ...section(breach, 'horn', 'rush', 3), ...section(watch, null, 'shadow', 1),
      ...section(march, 'flute', 'tread', 3), ...section(breach, 'horn', 'rush', 3)
    ] },
    homeward: { pulse: .342, bars: [
      ...section(wings, 'flute', 'flow'), ...section(haven, 'harp', 'open'),
      ...section(wings, 'harp', 'rocking'), ...section(haven, 'flute', 'open')
    ] },
    lost: { pulse: .46, bars: section(ashes, 'harp', 'open'), once: true }
  };

  root.LongNightScore = arrangements;
})(globalThis);
