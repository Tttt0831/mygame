(function (root) {
  'use strict';

  // The black horse: long legs, an arched neck, a flowing mane and tail.
  // Built with the creature kit on a coarse grid and drawn at 2x.
  const art = root.LastStandRealmArt;
  const { actor } = art;
  const { ell, poly, limb, ball, inked, bitmap, stamp, joint, turn, R, INK } = art.creatureKit;
  const CELL = 2;

  const COAT = R('#232739', '#3f4862', '#6b789e', '#97a6c8');
  const MANE = R('#0e0f17', '#23273a', '#4c5578', '#7480a8');
  const HOOF = R('#2a2a2e', '#4a4a50', '#77767a');
  const TACK = { leather: R('#2c1b14', '#4d3122', '#6f4a32'), blanket: R('#5a1822', '#912c37', '#c24b4e'), gold: '#e1b35c', goldLight: '#fbe39a' };

  // [stride, lift] per frame for each leg family, in cells
  const WALK = [[-3, 0], [-2, 1.5], [0, 2.5], [2.5, 2], [3.5, 0], [2, 0], [0, 0], [-1.5, 0]];
  const FORE_GALLOP = [[-4, 3.5], [-1, 5.5], [3.5, 5], [7, 2], [6, 0], [3.5, 0], [0, 0], [-3, 0.5]];
  const HIND_GALLOP = [[2.5, 0], [0.5, 0], [-3.5, 0], [-6, 1], [-4.5, 3.5], [-1.5, 5], [2.5, 3.5], [4.5, 1]];

  function paintHorse(c, o) {
    const { phase, moving, galloping, saddled, grazing, nod, flick } = o;
    const bob = moving ? (galloping ? [0, -1, -2, -2, -1, 0, 1, 0][phase] : [0, 0, -1, 0, 0, 0, -1, 0][phase]) : 0;
    // Legs follow horse anatomy: a forearm and cannon that stay straight while the hoof is
    // planted (the knee only folds forward when lifted), a gaskin that slopes back to the
    // hock, then a short sloping pastern and a neat hoof.
    const leg = (x, offset, hind, far) => {
      const gait = galloping ? (hind ? HIND_GALLOP : FORE_GALLOP) : WALK;
      const [stride, lift] = moving ? gait[(phase + offset) % 8] : [far ? -0.8 : 0.6, 0];
      const top = [x, (hind ? -16.6 : -16.2) + bob];
      const hoof = [x + stride * 1.1 + (hind ? -0.4 : 0.6), -0.7 - lift];
      const raised = lift > 0.8;
      const fet = raised ? [hoof[0] + (hind ? -0.2 : 1.4), hoof[1] - 1.7] : [hoof[0] - 0.9, hoof[1] - 1.9];
      const reach = Math.hypot(fet[0] - top[0], fet[1] - top[1]);
      const len = hind ? 14.6 : 13.7;
      const mid = joint(top[0], top[1], fet[0], fet[1], Math.max(len, reach + 0.05), hind ? -1 : 1);
      const col = far ? COAT.d : COAT.m;
      const draw = limb;
      if (hind) draw(c, x + 1.6, top[1] - 4.4, top[0], top[1], 6.2, 3.8, col); // thigh into the stifle
      draw(c, top[0], top[1], mid[0], mid[1], hind ? 3.4 : 3, 1.8, col);
      draw(c, mid[0], mid[1], fet[0], fet[1], 1.6, 1.4, col);
      draw(c, fet[0], fet[1], hoof[0], hoof[1] - 0.5, 1.5, 1.4, col);
      ell(c, mid[0], mid[1], 1.1, 1.1, col); // knee / hock
      ell(c, fet[0], fet[1], 1, 0.9, col); // fetlock
      const H = far ? HOOF.d : HOOF.m;
      if (raised) ell(c, hoof[0] - 0.2, hoof[1], 1.1, 0.9, H);
      else poly(c, [[hoof[0] - 1.4, hoof[1] - 1.1], [hoof[0] + 1, hoof[1] - 1.1], [hoof[0] + 1.9, hoof[1] + 0.7], [hoof[0] - 1.4, hoof[1] + 0.7]], H);
      if (!far) {
        limb(c, top[0] - 0.6, top[1] + 0.4, mid[0] - 0.4, mid[1], hind ? 0.9 : 0.7, 0.5, COAT.l);
      }
    };
    leg(-8.2, 4, true, true);
    leg(9.4, 4, false, true);
    // tail
    const sway = moving ? (galloping ? 0 : [0, 1, 0, -1][phase % 4]) : flick ? 2 : 0;
    // a high-set tail that arcs out and falls in long strands; it streams out behind at a gallop
    const streaming = galloping && moving;
    for (const i of [0, 4, 2, 1, 3]) {
      const spread = i - 2;
      const pts = streaming
        ? [[-12.2, -24.6 + bob], [-17, -25.4 + bob + spread * 0.4], [-22, -24.6 + bob + spread * 0.8 + (phase + i) % 2], [-26, -23.4 + bob + spread]]
        : [[-12.2, -24.6 + bob], [-15.2 + spread * 0.2, -24 + bob], [-16.8 - sway * 0.5 + spread * 0.6, -18 + bob], [-16.8 - sway + spread * 0.9, -10.6 + Math.abs(spread) * 0.6]];
      for (const q of pts) q[0] -= 1.6;
      const col = i === 1 ? MANE.l : i === 3 ? MANE.h : i % 2 ? MANE.m : MANE.d;
      for (let j = 0; j < pts.length - 1; j++) {
        const full = streaming ? 0 : 0.6;
        limb(c, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1], 2.2 + full - j * 0.4 - (i % 2) * 1.2, 1.8 + full - j * 0.4 - (i % 2) * 1.1, col);
      }
    }
    // hindquarters, barrel, chest
    ball(c, -9.6, -21.8 + bob, 5.6, 5.4, COAT);
    ball(c, -0.6, -21.6 + bob, 10.6, 4.7, COAT, { highlight: false });
    ball(c, 7.8, -22 + bob, 5, 5.2, COAT);
    // belly tucked up toward the flank
    poly(c, [[-6.4, -17.8 + bob], [6, -17 + bob], [4, -16.4 + bob], [-4.8, -17.2 + bob]], COAT.d);
    limb(c, -11, -26.4 + bob, 6.6, -25.6 + bob, 1, 1, COAT.l);
    limb(c, -12, -25.6 + bob, -8, -26.8 + bob, 0.8, 0.8, COAT.h);
    limb(c, 6, -24.6 + bob, 9.6, -22 + bob, 0.8, 0.8, COAT.l); // shoulder line
    // neck and head, pivoting at the withers to graze or nod
    const neckAngle = grazing ? 1.3 : nod ? 0.12 : 0;
    const pivot = [6.4, -24.4 + bob];
    const N = (x, y) => { const [u, v] = turn(x - pivot[0], y + bob - pivot[1], neckAngle); return [pivot[0] + u, pivot[1] + v]; };
    poly(c, [N(5, -26.2), N(8.6, -32), N(12, -36.4), N(15, -37.2), N(15.2, -33.4), N(13, -29), N(11.4, -21), N(8, -19.4)], COAT.m);
    limb(c, ...N(6, -26.6), ...N(9.4, -32.4), 1.1, 1, COAT.l);
    limb(c, ...N(9.4, -32.4), ...N(13.4, -36.6), 1, 0.9, COAT.l);
    poly(c, [N(13.2, -37.6), N(16.2, -38), N(21.8, -31.4), N(21.6, -29.6), N(19.8, -29), N(17.6, -30.2), N(14, -32.4)], COAT.m);
    limb(c, ...N(15, -37.4), ...N(21, -31.4), 0.9, 0.8, COAT.l);
    ell(c, ...N(15.8, -33.4), 2, 1.8, COAT.d);
    limb(c, ...N(18.2, -30.4), ...N(21.2, -29.8), 0.6, 0.6, COAT.d); // jaw line
    poly(c, [N(13.6, -37), N(13.6, -40.4), N(15, -37.6)], COAT.m);
    poly(c, [N(14.8, -37.4), N(15.4, -40), N(16.2, -37.6)], COAT.d);
    const eye = N(17, -35);
    ell(c, eye[0], eye[1], 0.7, 0.6, '#d3a363');
    const nostril = N(21, -30.6);
    ell(c, nostril[0], nostril[1], 0.5, 0.5, '#0a0a0f');
    // mane: strands falling back from the crest, streaming when galloping
    const wave = moving ? phase % 4 : 0;
    for (const pass of [0, 1]) for (let i = 0; i <= 7; i++) {
      if ((pass === 1) !== (i % 2 === 0)) continue;
      const t = i / 7;
      const [x, y] = N(14 - t * 8.6, -37.4 + t * 11);
      const len = (galloping && moving ? 5 : 3.2) + ((i + wave) % 3) * 0.9;
      limb(c, x, y, x - len, y + (galloping && moving ? 0.8 : 3), 1.9, 0.8, i % 2 ? MANE.m : MANE.d);
      if (i % 2 === 0) limb(c, x - 0.3, y - 0.2, x - len * 0.7, y + (galloping && moving ? 0.6 : 1.8), 0.7, 0.6, i % 4 ? MANE.l : MANE.h);
    }
    limb(c, ...N(14.4, -37.6), ...N(16.8, -35.6), 1.2, 0.8, MANE.d); // forelock
    if (saddled) {
      limb(c, ...N(15.6, -36.6), ...N(18.4, -30), 0.7, 0.7, TACK.leather.l);
      limb(c, ...N(18, -32), ...N(21.4, -31.2), 0.7, 0.7, TACK.leather.l);
      const bit = N(19.8, -29.6);
      ell(c, bit[0], bit[1], 0.6, 0.6, TACK.gold);
      limb(c, bit[0], bit[1], 3.6, -28.2 + bob, 0.6, 0.6, TACK.leather.m);
      poly(c, [[-5, -26.4 + bob], [3.8, -26.4 + bob], [4.6, -20.8 + bob], [-5.8, -20.8 + bob]], TACK.blanket.m);
      limb(c, -5.8, -21 + bob, 4.6, -21 + bob, 0.8, 0.8, TACK.gold);
      limb(c, -5, -26 + bob, -5.8, -21.4 + bob, 0.8, 0.8, TACK.blanket.l);
      ball(c, -0.8, -26.8 + bob, 4.2, 1.7, TACK.leather);
      ell(c, 2.8, -28 + bob, 1, 1.2, TACK.leather.m);
      ell(c, -4.4, -27.8 + bob, 1, 1, TACK.leather.m);
      limb(c, 0.6, -25.4 + bob, 1, -18.6 + bob, 0.6, 0.6, TACK.leather.d);
      ell(c, 1, -18.2 + bob, 0.9, 0.6, TACK.gold);
    }
    leg(-10.2, 0, true, false);
    leg(7.8, galloping ? 2 : 6, false, false);
  }

  function horseState(horse, clock, galloping, saddled) {
    const moving = !!horse.walking;
    const phase = Math.floor((horse.stride || 0) * (galloping ? 0.43 : 0.63)) % 8;
    const grazing = !saddled && !moving && Math.floor(clock * 0.65) % 4 === 3;
    const nod = moving ? phase >= 4 && phase <= 6 : Math.floor(clock * 1.3) % 5 === 4;
    const flick = !moving && Math.floor(clock * 2) % 11 === 10;
    const bob = moving ? (galloping ? [0, -1, -2, -2, -1, 0, 1, 0][phase] : [0, 0, -1, 0, 0, 0, -1, 0][phase]) : 0;
    return { phase: moving ? phase : 0, moving, galloping: galloping && moving, saddled, grazing, nod, flick, bob };
  }

  function drawHorse(c, p, horse, clock, galloping = false, saddled = false) {
    const o = horseState(horse, clock, galloping, saddled);
    const direction = Math.cos(horse.mountAngle ?? horse.angle ?? 0) >= 0 ? 1 : -1;
    const key = 'horse|' + o.phase + '|' + o.moving + '|' + o.galloping + '|' + saddled + '|' + o.grazing + '|' + o.nod + '|' + o.flick;
    const entry = bitmap(key, 64, 50, 31, 46, ctx => paintHorse(ctx, o));
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    c.scale(direction * CELL, CELL);
    if (horse.invuln > 0) c.globalAlpha *= 0.84;
    if (o.galloping) { // kicked-up dust
      art.rect(c, -22 - o.phase, 0, 3, 1, '#b9a08275');
      art.rect(c, -27 - o.phase * 0.5, -1, 2, 1, '#b9a08252');
    }
    stamp(c, entry);
    c.restore();
    return { direction, bob: o.bob * CELL, moving: o.moving };
  }

  function mountedKing(c, p, king, clock, galloping = false) {
    const { direction, bob } = drawHorse(c, p, king, clock, galloping, true);
    actor(c, { x: p.x + direction * -3, y: p.y - 47 + bob }, { ...king, mounted: true, walking: false }, 'player', clock);
  }

  Object.assign(art, { mountedKing, horse: drawHorse });
})(globalThis);
