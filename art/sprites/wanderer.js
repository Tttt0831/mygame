(function (root) {
  'use strict';

  const art = root.LastStandRealmArt;
  const { rect, sprite } = art;
  const ink = { k: '#19191d', d: '#33242c', m: '#563846', l: '#80515b', p: '#9f7070',
    f: '#533d36', b: '#b99778', h: '#e0b68b', e: '#ffb477' };
  const cloak = [
    '..........kkkk....',
    '........kkllmmk...',
    '.......klpmddmk...',
    '......klpmkdddkk..',
    '......kmmkkkbfbk..',
    '.....kmddkkbehbkk.',
    '....kllmdkkfbbfk..',
    '...klpmmdfkkffk...',
    '...kmmlddmbhkk....',
    '..klmmdmmfbdk.....',
    '..klmldmmfbdk.....',
    '..kmlmdmldmdk.....',
    '.kldmdddmlddk.....',
    '.kmdmlddmmddk.....',
    '.klmdlmddmkdk.....',
    'kmmddmddmkk.k.....',
    'kmddkddkk.........',
    '.kkk.kk...........'
  ];
  const blade = [
    '......kkk.',
    '....kkhbk.',
    '...khhbfk.',
    '..khbfkk..',
    '.khbfk....',
    '.kbfk.....',
    'kbfk......',
    'kfkk......',
    '.k........'
  ];

  art.wanderer = function (c, p, enemy, clock, state, step, progress) {
    const gait = state === 'walk' || enemy.walking && state !== 'hurt' ? Math.round(step * 4) : 0;
    const swing = state === 'slash' ? Math.min(3, Math.floor(progress * 4)) : -1;
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    if (Math.cos(enemy.angle || 0) < 0) c.scale(-1, 1);
    for (const side of [-1, 1]) {
      const x = side * (4 + gait) - 2;
      const y = -10 - Math.max(0, gait * side);
      rect(c, x, y, 7, 10, ink.k);
      rect(c, x + 2, y + 1, 3, 7, ink.m);
      rect(c, x + 2, y + 7, 8, 3, ink.f);
      rect(c, x + 7, y + 7, 3, 2, ink.b);
    }
    const bob = Math.abs(gait) >= 3 ? 1 : 0;
    c.translate(state === 'hurt' ? -3 : Math.max(0, swing), -bob);
    sprite(c, cloak, -22, -44, 2, ink, false, true);

    const armX = swing < 0 ? 8 : [7, 13, 19, 13][swing];
    const armY = swing < 0 ? -20 : [-28, -27, -19, -15][swing];
    rect(c, 2, -23, armX + 1, 6, ink.k);
    rect(c, 4, -22, armX - 1, 3, ink.l);
    sprite(c, blade, armX - 2, armY - 15, 2, ink, false, true);
    rect(c, armX, armY - 1, 6, 5, ink.k);
    rect(c, armX + 1, armY, 3, 2, ink.b);

    const lampX = -15 + Math.sign(gait);
    rect(c, lampX + 2, -19, 4, 5, ink.b);
    rect(c, lampX - 1, -15, 9, 11, ink.k);
    rect(c, lampX, -13, 7, 7, '#487674');
    rect(c, lampX + 2, -12, 3, 5, Math.floor(clock * 3) % 2 ? '#b7e1ba' : '#88cbaa');
    rect(c, lampX, -7, 7, 2, ink.b);
    c.restore();

    if (enemy.hp < enemy.maxHp) {
      rect(c, p.x - 15, p.y - 56, 30, 5, ink.k);
      rect(c, p.x - 14, p.y - 55, 28, 3, '#4a2630');
      rect(c, p.x - 14, p.y - 55, 28 * Math.max(0, enemy.hp / enemy.maxHp), 3, '#dc726b');
    }
    return true;
  };
})(globalThis);
