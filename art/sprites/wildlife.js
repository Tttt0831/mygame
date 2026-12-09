(function (root) {
  'use strict';

  const { rect, shadow, sprite } = root.LastStandRealmArt;
  const { line } = root.LastStandArena;

  const RABBIT = [
    '..........KKK.',
    '.........KSFK.',
    '.......KKSFFK.',
    '......KSSLFFK.',
    '...KKKSSSHKK..',
    '..KSSSSLSSHK..',
    'KKHSSSLLSLK...',
    'KGHSSLLLHK....',
    'KKHSSLLLHK....',
    '..KHHHFFK.....',
    '...KKKKK......',
  ];

  const DEER_BODY = [
    '..KKKKKKKKKKK......',
    '.KLLLLLLLLLLLKK....',
    'KLLLGLLLGLLLDHHK...',
    'KLLGLLGLLLLDDDSK...',
    'KLLLLLLLDDDLLHHSK..',
    'KDLLLDDHHHHHHHHSK..',
    '.KDHDDHHHSSSSSHK...',
    '..KHHHSSSSHHKKK....',
    '...KKKKKKKKK.......',
  ];

  const DEER_HEAD = [
    'KSK..........',
    'KSLK..KKK....',
    '.KKK.KLLLK...',
    '..KKKLLLGK...',
    '..KLLLDDSKK..',
    '..KLLLSFFFSK.',
    '..KLLHSSSDFK.',
    '..KLHSSSKKK..',
    '..KHHSSK.....',
    '...KHSK......',
    '....KK.......',
  ];

  const BEAR_BODY = [
    '.......KKKKKKKKK......',
    '.....KKLLLLLLLHHKK....',
    '...KKLLLLHHLLLLLHHK...',
    '..KLLLLHHHHLLHHHLDHK..',
    '.KLLHHHHHLHHHHHHDHHHK.',
    'KLLHHHHHHDHHHHDHHHHHHK',
    'KHHHHHHHHHHHHDHHHHHDHK',
    'KHHHHHHHDHHHHHHHHDHHHK',
    '.KHHHHHHHHDDHHDHHHHHK.',
    '..KDDHDHDDDDDDHHHHK...',
    '...KKDDDDDDDKKKKKK....',
    '.....KKKKKKK..........',
  ];

  const BEAR_HEAD = [
    '.........KKK.......',
    '..KKK...KHLHK......',
    '.KHLHK..KLLHK......',
    '.KLLHKKKLLHKK......',
    '..KLLLHHLLHHK......',
    '..KLHHHHLLDHK......',
    '..KHHHHLLLSSKK.....',
    '..KHHHLLSSSSFFK....',
    '...KHHLLSSSSSLK....',
    '....KHDDSSFFLKK....',
    '.....KKKKKKKK......',
  ];

  const HARE = { K: '#3f3433', S: '#aca296', L: '#cebdac', H: '#78695e', F: '#f5ded1', G: '#e8dacf' };
  const FAWN = { K: '#44322f', L: '#b9834f', H: '#9b663f', D: '#895743', G: '#eec890', S: '#d0ab7d', F: '#393032' };
  const BRUIN = { K: '#38292b', L: '#9c7159', H: '#775243', D: '#573e36', S: '#c09b78', F: '#473432' };
  const TAU = Math.PI * 2;

  function stroke(c, x, y, u, v, color, width) {
    line(c, { x: Math.round(x), y: Math.round(y) }, { x: Math.round(u), y: Math.round(v) }, color, width);
  }

  function rabbit(c, animal, time, phase, hurt) {
    const hop = animal.walking ? Math.pow(Math.max(0, Math.sin(phase)), 1.25) : 0;
    const forward = Math.round(hop * 3) - (hurt ? 2 : 0);
    const lift = Math.round(hop * 5);
    const ear = animal.walking ? Math.round(hop * 2) : time % 7 > 6.7 ? 1 : 0;
    c.translate(forward, -lift);
    rect(c, -8 - hop * 3, -2, 7, 3, HARE.H);
    rect(c, 1 + hop * 5, -2 + hop, 5, 2, HARE.H);
    sprite(c, RABBIT, -13, -18, 1.8, HARE);
    rect(c, 5 - ear, -21, 3, 7, HARE.H);
    rect(c, 6 - ear, -20, 2, 5, '#c79589');
    rect(c, 8 - ear, -23, 3, 7, HARE.K);
    rect(c, 9 - ear, -22, 1, 5, '#e3afa7');
    rect(c, 8, -9, 2, 2, '#38292c');
    if (time % 6.8 < 6.6) rect(c, 8, -9, 1, 1, '#fff0d8');
    rect(c, 11, -5, 2, 1, '#91665d');
  }

  function deerHoof(c, x, y, reach, lift, rear) {
    const color = rear ? '#765443' : '#aa7954';
    const heel = x + reach, floor = -lift;
    stroke(c, x, y, x + reach * 0.65 - 2, -7 - lift, color, 3);
    stroke(c, x + reach * 0.65 - 2, -7 - lift, heel, floor - 1, color, 2);
    rect(c, heel - 1, floor - 1, 4, 2, '#493431');
  }

  function deer(c, animal, time, phase, hurt) {
    const moving = animal.walking;
    const fleeing = moving && animal.alarm > 0;
    const reach = moving ? fleeing ? 10 : 4 : 0;
    const bound = moving ? Math.round((Math.sin(phase) + 1) * (fleeing ? 1.8 : 0.45)) : 0;
    const grazing = !moving && !hurt && time % 10 > 8.6;
    c.translate(hurt ? -3 : 0, -bound);
    for (const [x, offset] of [[-11, 2.7], [10, 0.6]]) {
      const wave = phase + offset;
      deerHoof(c, x, -17, Math.round(Math.sin(wave) * reach), reach * Math.max(0, Math.cos(wave)) * 0.45, true);
    }
    sprite(c, DEER_BODY, -19, -26, 1.9, FAWN);
    for (const [x, offset] of [[-10, 0], [11, 3.25]]) {
      const wave = phase + offset;
      deerHoof(c, x, -15, Math.round(Math.sin(wave) * reach), reach * Math.max(0, Math.cos(wave)) * 0.55, false);
    }
    const neckY = grazing ? -23 : fleeing ? -32 : -37;
    const neckX = fleeing || grazing ? 11 : 9;
    stroke(c, 9, -19, neckX + 9, neckY + 10, FAWN.K, 8);
    stroke(c, 10, -20, neckX + 9, neckY + 11, FAWN.L, 5);
    sprite(c, DEER_HEAD, neckX, neckY, 1.65, FAWN);
    const antler = '#dbba87';
    const hornX = neckX + 11, hornY = neckY + 5;
    stroke(c, hornX, hornY, hornX - 5, hornY - 13, '#735741', 3);
    stroke(c, hornX, hornY - 1, hornX - 5, hornY - 13, antler, 1.5);
    stroke(c, hornX - 2, hornY - 5, hornX - 9, hornY - 10, antler, 1.5);
    stroke(c, hornX - 3, hornY - 9, hornX - 1, hornY - 14, antler, 1.5);
    stroke(c, hornX + 4, hornY, hornX + 3, hornY - 11, '#b38c63', 1.5);
    stroke(c, hornX + 3, hornY - 6, hornX + 7, hornY - 9, '#b38c63', 1.5);
    rect(c, neckX + 12, neckY + 9, 2, 1, '#fbdea8');
    rect(c, -20, -21 - (fleeing ? 3 : 0), 5, 4, '#e6ceac');
    if (fleeing && Math.sin(phase) > 0.55) for (let i = 0; i < 2; i++) {
      const trail = (time * 13 + i * 6) % 16;
      rect(c, -24 - trail, 2 + i, 4, 1, '#ddbe845d');
    }
  }

  function bear(c, animal, time, phase, hurt) {
    const swiping = animal.motion?.kind === 'slash' && animal.motion.until > time;
    const raised = swiping ? Math.max(0, Math.min(1, (animal.motion.until - time) / 0.3)) : 0;
    const stride = animal.walking && !swiping ? Math.round(Math.sin(phase) * (animal.alarm > 0 ? 5 : 3)) : 0;
    const bob = animal.walking && !swiping ? Math.round(Math.sin(phase)) : 0;
    c.translate(hurt ? -3 : 0, swiping ? -Math.round(raised * 5) : -bob);
    for (const [x, direction] of [[-17, -1], [12, 1]]) {
      const shift = direction * stride;
      rect(c, x + shift - 4, -12, 8, 13, BRUIN.K);
      rect(c, x + shift - 2, -10, 5, 9, direction > 0 ? BRUIN.H : BRUIN.D);
      rect(c, x + shift - 4, -2, 10, 3, BRUIN.D);
    }
    sprite(c, BEAR_BODY, -26, -31, 2.2, BRUIN);
    sprite(c, BEAR_HEAD, 3 + raised * 6, -32 - raised * 3, 1.95, BRUIN);
    rect(c, 23 + raised * 6, -21 - raised * 3, 2, 2, '#e7ae72');
    rect(c, 24 + raised * 6, -21 - raised * 3, 1, 2, '#342729');
    const x = swiping ? 18 + (1 - raised) * 20 : 13 - stride;
    const y = swiping ? -14 - raised * 8 : -2;
    stroke(c, 13, -17, x, y, BRUIN.K, 9);
    stroke(c, 14, -16, x, y, BRUIN.H, 6);
    rect(c, x - 3, y - 2, 11, 5, BRUIN.D);
    for (let i = 0; i < 3; i++) rect(c, x + 5 + i, y - 2 + i * 2, 2, 1, '#cfb698');
    if (swiping) {
      for (let i = 0; i < 3; i++) stroke(c, x + 8 + i * 3, y - 3 - i, x + 18 + i * 3, y + 4 + i, '#f3cba788', 2);
    }
  }

  const WILDLIFE = {
    rabbit: { draw: rabbit, shade: 21, pulse: 0.8 },
    deer: { draw: deer, shade: 34, pulse: 0.43 },
    bear: { draw: bear, shade: 50, pulse: 0.29 }
  };

  function animal(c, p, entity, clock = 0) {
    const form = WILDLIFE[entity.kind];
    if (!form) return;
    const hurt = (entity.hurtUntil || 0) > clock;
    const phase = ((entity.stride || 0) * form.pulse) % TAU;
    shadow(c, p, form.shade, entity.kind === 'bear' ? 10 : 6);
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    if (Math.cos(entity.angle || 0) < 0) c.scale(-1, 1);
    form.draw(c, entity, clock, phase, hurt);
    if (hurt) {
      rect(c, -8, -25, 2, 2, '#f2c095');
      rect(c, -12, -22, 2, 1, '#cf916a');
    }
    c.restore();
  }

  Object.assign(root.LastStandRealmArt, { animal });
})(globalThis);
