(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Bosses and the cyclops elite, on the same 2px creature grid as the night
  // monsters (creatures.js): shapes are cel shaded from the upper left,
  // outlined, cached per pose and stamped. Local cells: x grows toward the
  // face, y = 0 is the ground, up is negative.
  // ---------------------------------------------------------------------------
  const art = root.LastStandRealmArt;
  const { rect } = art;
  const CELL = 2;
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const mixPt = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  const polar = (p, deg, len) => [p[0] + Math.cos(deg * Math.PI / 180) * len, p[1] + Math.sin(deg * Math.PI / 180) * len];
  const kit = () => art.creatureKit;
  const R = (d, m, l, h = l) => ({ d, m, l, h });

  const C = {
    stone: R('#2f2f3a', '#575663', '#878591', '#b3b0b4'), stoneFar: R('#1f1f28', '#363542', '#4f4e5c'),
    moss: R('#2c4628', '#4c7838', '#7ca452'), lava: '#ff8a3a', lavaHot: '#ffd27a', lavaDark: '#8a2f1c',
    skin: R('#5b3a2c', '#93603f', '#c4875a', '#e3ab7c'), skinFar: R('#3c261e', '#5e3d2b', '#7d5239'),
    fur: R('#33261f', '#5a4333', '#86684c'), iron: R('#33363f', '#5f6570', '#9aa1ab', '#c9ced4'),
    wood: R('#3f2b20', '#6a4a32', '#93704c'), bone: R('#8f8573', '#cdc3a8', '#efe7d0'),
    eyeWhite: '#f4ead2', eyeRed: '#e8402c', eyeHot: '#ffd36a',
    feather: R('#1b1830', '#332d58', '#554b85', '#7c72af'), featherFar: R('#120f22', '#221d3d', '#352e5a'),
    breast: R('#4a3a5a', '#7b6690', '#ac98bc'), dusk: R('#7a2e34', '#c45a3e', '#f0a05c'),
    talon: R('#7a5a26', '#c49440', '#efcd78'), hunterEye: '#7ff5e6',
    robe: R('#18231d', '#2d4134', '#4a6650', '#6b8a64'), rag: R('#141a17', '#24302a', '#34463a'),
    rot: R('#5b6a2a', '#8fa23e', '#c4d86a'), gold: R('#6e5a24', '#a78a3a', '#d6bc62'),
    curse: '#b8f26a', curseCore: '#f2ffd0'
  };

  function pose(c, key, size, paint, dx = 0, dy = 0, hurt = false) {
    const k = kit();
    if (!k) return null;
    const entry = k.bitmap('boss|' + key, size[0], size[1], size[2], size[3], ctx => paint(ctx, k));
    c.save();
    c.scale(CELL, CELL);
    k.stamp(c, entry, dx, dy);
    if (hurt) {
      const alpha = c.globalAlpha;
      c.globalAlpha = alpha * 0.5; c.globalCompositeOperation = 'lighter';
      k.stamp(c, entry, dx, dy);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = alpha;
    }
    c.restore();
    return entry;
  }
  const cell = (c, x, y, w, h, color) => rect(c, Math.round(x) * CELL, Math.round(y) * CELL, w * CELL, h * CELL, color);
  const gaitOf = step => Math.round(step * 2) / 2;

  // a chiselled boulder: an irregular polygon with a dark underside, a mid face and a lit
  // upper-left facet, so every block reads as cut stone rather than a pebble
  function rock(c, k, cx, cy, rx, ry, S, jag, ink = false) {
    const n = jag.length;
    const pts = jag.map((r, i) => {
      const a = i / n * Math.PI * 2 - Math.PI / 2 + 0.25;
      return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
    });
    if (ink) k.poly(c, pts.map(([x, y]) => [cx + (x - cx) * (1 + 1.2 / rx), cy + (y - cy) * (1 + 1.2 / ry)]), '#18131c');
    k.poly(c, pts, S.d);
    const mid = pts.map(([x, y]) => [cx + (x - cx) * 0.84 - 0.5, cy + (y - cy) * 0.8 - 0.8]);
    k.poly(c, mid, S.m);
    const centre = [cx - rx * 0.1, cy - ry * 0.05];
    const lit = mid.filter(([x, y]) => (x - cx) * 0.5 + (y - cy) < -ry * 0.15);
    if (lit.length >= 2) {
      k.poly(c, [centre, ...lit], S.l);
      for (let i = 0; i < lit.length - 1; i++) k.limb(c, ...lit[i], ...lit[i + 1], 0.8, 0.8, S.h);
    }
    return pts;
  }
  // a squared-off stone limb: a quad with flat ends and a lit edge
  function slab(c, k, a, b, w1, w2, S, ink = false) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d, ny = dx / d;
    const quad = (e) => [[a[0] + nx * (w1 / 2 + e), a[1] + ny * (w1 / 2 + e)], [b[0] + nx * (w2 / 2 + e), b[1] + ny * (w2 / 2 + e)],
      [b[0] - nx * (w2 / 2 + e), b[1] - ny * (w2 / 2 + e)], [a[0] - nx * (w1 / 2 + e), a[1] - ny * (w1 / 2 + e)]];
    if (ink) k.poly(c, quad(1), '#18131c');
    k.poly(c, quad(0), S.m);
    // the lit side faces up/left
    const side = ny < 0 || (ny === 0 && nx < 0) ? 1 : -1;
    const edge = t => [a[0] + dx * t + nx * side * (mix(w1, w2, t) / 2 - 0.7), a[1] + dy * t + ny * side * (mix(w1, w2, t) / 2 - 0.7)];
    k.limb(c, ...edge(0.05), ...edge(0.95), 1.2, 1.2, S.l);
    const shade = t => [a[0] + dx * t - nx * side * (mix(w1, w2, t) / 2 - 0.6), a[1] + dy * t - ny * side * (mix(w1, w2, t) / 2 - 0.6)];
    k.limb(c, ...shade(0.05), ...shade(0.95), 1.2, 1.2, S.d);
  }

  // ============================ 裂岩巨兽 rock giant ================================
  // A golem of split, chiselled blocks with molten seams, a back of jagged shards, a
  // wedge head with a jutting jaw and one enormous faceted fist. charge: the fist rises
  // over its head; slash: the fist slams the ground in front.
  function paintGiant(c, k, f) {
    const { ell, poly, limb, joint } = k;
    const { g, w, s, hurt } = f;
    const S = C.stone, F = C.stoneFar, M = C.moss;
    const lean = hurt ? -1.5 : s > 0 ? 2 * s : -w * 1.5;
    const by = w * 2 - Math.abs(g) * 0.5;
    const glow = w > 0 || s > 0;
    const L = (x, y) => [x + lean, y + by];
    const lava = (pts, hot) => {
      for (let i = 0; i < pts.length - 1; i++) limb(c, ...pts[i], ...pts[i + 1], 2, 2, C.lavaDark);
      for (let i = 0; i < pts.length - 1; i++) limb(c, ...pts[i], ...pts[i + 1], 0.9, 0.9, hot ? C.lavaHot : C.lava);
    };
    // far arm, its blocky fist dragging
    const backFist = [-11 + lean - g * 2, -9 + by];
    slab(c, k, L(-8, -31), [backFist[0] + 1, backFist[1] - 3], 6, 5, F);
    rock(c, k, backFist[0], backFist[1], 5, 4.4, F, [1, 0.8, 1, 0.9, 1, 0.85]);
    // legs: squat stone pillars on slab feet
    for (const [x, side, far] of [[-4, -1, true], [5, 1, false]]) {
      const fx = x + g * 3 * side, up = g * side < -0.4 ? 1.5 : 0;
      const ramp = far ? F : S;
      slab(c, k, [x + lean * 0.3, -15 + by], [fx, -3 - up], 8, 7, ramp, !far);
      poly(c, [[fx - 4, -4.2 - up], [fx + 4.6, -4.4 - up], [fx + 5.6, -0.4 - up], [fx - 4.4, -0.4 - up]], ramp.d);
      poly(c, [[fx - 3.4, -4.2 - up], [fx + 4, -4.4 - up], [fx + 4.4, -2.6 - up], [fx - 3.6, -2.4 - up]], ramp.m);
      limb(c, fx - 3, -4 - up, fx + 3.6, -4.2 - up, 0.8, 0.8, ramp.l);
    }
    // jagged shards along the back, lava glowing in their cracks
    for (const [x, y, h, a] of [[-13, -26, 8, -2.75], [-11.4, -32, 10, -2.4], [-6, -36, 8, -2.05], [-1, -37, 5, -1.8]]) {
      const base = L(x, y), tip = polar(base, a * 57.3, h);
      const side = polar(base, a * 57.3 + 90, 2.6);
      poly(c, [[base[0] - 2.6, base[1] + 1.4], tip, [base[0] + 2.6, base[1] + 1.4]], S.d);
      poly(c, [[base[0] - 2, base[1] + 1], tip, side], S.l);
      limb(c, ...mixPt(base, tip, 0.55), ...tip, 1, 0.6, glow ? C.lavaHot : C.lava);
    }
    // body: a squared hip block and a great split chest boulder
    rock(c, k, ...L(-1, -18), 10.4, 7, S, [0.95, 1, 0.9, 1, 0.92, 1, 0.88, 1]);
    rock(c, k, ...L(0, -27), 13.4, 10.6, S, [1, 0.88, 1, 0.92, 0.84, 1, 0.9, 1, 0.86]);
    lava([L(3, -36), L(6, -30), L(3.4, -25), L(6.8, -20), L(4, -15)], glow);
    lava([L(6, -30), L(10, -29)], glow);
    lava([L(-6, -21), L(-2, -19), L(-3, -16)], glow);
    ell(c, ...L(5.2, -27), 1.6, 1.6, glow ? C.lavaHot : C.lava);
    // far shoulder block, moss on its top face
    rock(c, k, ...L(-8, -34), 6.4, 5.4, S, [1, 0.8, 1, 0.9, 1, 0.85, 0.95]);
    poly(c, [L(-13, -37.4), L(-9.6, -40), L(-4.4, -39.2), L(-3.2, -37.6), L(-8, -37)], M.m);
    poly(c, [L(-11.6, -38.4), L(-9.4, -39.6), L(-6.4, -39.2), L(-8.4, -38.2)], M.l);
    // near shoulder block
    const sh = L(5, -29);
    rock(c, k, sh[0], sh[1], 6.6, 6, S, [1, 0.86, 1, 0.9, 0.95, 0.85, 1], true);
    poly(c, [[sh[0] - 5.4, sh[1] - 4.6], [sh[0] - 1, sh[1] - 6.8], [sh[0] + 3.6, sh[1] - 5.6], [sh[0] - 1.6, sh[1] - 4.4]], M.m);
    // the fist: idle low, raised overhead on wind-up, slammed forward on strike
    const idle = [16 + lean + g * 2, -10 + by];
    let fist = mixPt(idle, [5, -50], w);
    if (s > 0) fist = mixPt(idle, [25, -6], s);
    const elbow = joint(sh[0], sh[1], fist[0], fist[1], 24, w > 0.4 ? -1 : 1);
    slab(c, k, sh, elbow, 8, 7, S, true);
    rock(c, k, elbow[0], elbow[1], 3.8, 3.6, S, [1, 0.8, 1, 0.85, 1, 0.8]);
    slab(c, k, elbow, fist, 7, 8, S, true);
    rock(c, k, fist[0], fist[1], 6.6, 6, S, [1, 0.9, 1, 0.82, 1, 0.92, 0.86], true);
    for (let i = -1; i <= 1; i++) limb(c, fist[0] + 2.2, fist[1] + i * 2.2 - 0.2, fist[0] + 5.4, fist[1] + i * 2.2 - 0.2, 0.8, 0.8, S.d);
    if (glow) lava([[fist[0] - 3.4, fist[1] - 2.4], [fist[0] + 0.6, fist[1] + 0.6], [fist[0], fist[1] + 4]], true);
    // the wedge head thrust forward, a brow like a lintel and a jutting stone jaw
    const hx = 12 + lean + s, hy = -35 + by + s;
    const HS = R(S.m, S.l, S.h, '#d6d3d2');
    poly(c, [[hx - 5.8, hy - 4.4], [hx + 1, hy - 6], [hx + 6.6, hy - 3.6], [hx + 7.4, hy + 1.2], [hx + 7, hy + 5.4], [hx - 1.4, hy + 5.6], [hx - 6, hy + 1.4]], '#18131c');
    poly(c, [[hx - 4.8, hy - 3.6], [hx + 1, hy - 5], [hx + 5.8, hy - 2.8], [hx + 6.4, hy + 1], [hx - 0.6, hy + 1.4], [hx - 5, hy + 0.6]], HS.d);
    poly(c, [[hx - 4.4, hy - 3.6], [hx + 1, hy - 4.8], [hx + 5, hy - 2.8], [hx + 0.4, hy - 1.6], [hx - 4, hy - 0.6]], HS.m);
    limb(c, hx - 3.6, hy - 3.6, hx + 1, hy - 4.6, 0.8, 0.8, HS.l);
    poly(c, [[hx - 1.4, hy - 2], [hx + 6.6, hy - 1.6], [hx + 6.6, hy - 0.2], [hx - 1, hy - 0.4]], S.d); // brow
    ell(c, hx + 3.6, hy + 0.2, 1.4, 0.8, C.lava); ell(c, hx + 3.8, hy + 0.1, 0.6, 0.5, C.lavaHot);
    ell(c, hx + 0.6, hy + 0.2, 0.8, 0.6, C.lavaDark);
    poly(c, [[hx - 1.8, hy + 1.4], [hx + 7.2, hy + 0.8], [hx + 6.8, hy + 4.8], [hx - 0.8, hy + 4.8]], HS.d);
    poly(c, [[hx - 1.2, hy + 1.6], [hx + 6.6, hy + 1.2], [hx + 6.2, hy + 3], [hx - 0.6, hy + 3.2]], HS.m);
    for (const x of [1.4, 3.6, 5.6]) poly(c, [[hx + x, hy + 1.8], [hx + x + 1.2, hy + 1.8], [hx + x + 0.6, hy - 0.2]], C.bone.l);
  }

  function rockGiant(c, entity, state, clock, step) {
    const g = gaitOf(step);
    const charge = state === 'charge' ? clamp01((entity.wallCharge || 1.25) / 1.9) : 0;
    const strike = state === 'slash' ? 1 - Math.min(1, (clock - (entity.motion?.starts ?? clock)) / 0.38) : 0;
    const w = Math.round(charge * 4) / 4, s = Math.round(strike * 3) / 3;
    const hurt = state === 'hurt';
    pose(c, `giant|${g}|${w}|${s}|${hurt}`, [70, 64, 30, 58], (ctx, k) => paintGiant(ctx, k, { g, w, s, hurt }), 0, 0, hurt);
    // embers around the raised fist, dust where it lands
    if (w > 0) for (let i = 0; i < 5; i++) {
      const t = (clock * 1.8 + i / 5) % 1;
      cell(c, mix(17, 5, w) + Math.sin(i * 2.1 + clock * 4) * 6, mix(-11, -50, w) + 4 - t * 12 + w * 2, 1, 1, t < 0.6 ? C.lavaHot : C.lava);
    }
    if (s > 0) for (let i = 0; i < 6; i++) {
      const d = (1 - s) * 10 + i * 1.6;
      cell(c, 25 + (i % 2 ? d : -d * 0.7), -1 - (i % 3) * 1.4 - (1 - s) * 3, 2, 1, i % 2 ? '#d8b48a' : '#a78a72');
    }
  }

  // ============================ 独眼巨人 cyclops ===================================
  // A pot-bellied giant in a fur kilt with a single great eye under a heavy brow
  // and an iron-bound stone maul. The eye stays narrowed until the maul lands and the
  // giant is stunned (eyeOpen), then it bulges open and glows: the weak point.
  function paintCyclops(c, k, f) {
    const { ell, poly, limb, ball, inked, joint } = k;
    const { g, mode, eye, hurt } = f; // mode: idle | lift | raised | strike
    const S = C.skin, SF = C.skinFar, Fu = C.fur, I = C.iron, W = C.wood;
    const lean = hurt ? -1.5 : mode === 'strike' ? 2.5 : mode === 'raised' ? -2 : 0;
    const by = mode === 'strike' ? 2 : mode === 'raised' ? -1 : Math.abs(g) > 0.6 ? 1 : 0;
    // far arm hanging
    limb(c, -7 + lean, -42 + by, -12 + lean - g * 2, -30 + by, 6, 5, SF.m);
    limb(c, -12 + lean - g * 2, -30 + by, -12 + lean - g * 3, -21 + by, 5, 4.6, SF.m);
    ball(c, -12 + lean - g * 3, -19 + by, 3.4, 3.2, SF);
    // legs: thick thighs into fur-wrapped shins
    for (const [x, side, far] of [[-6, -1, true], [5, 1, false]]) {
      const fx = x + g * 4 * side, up = g * side < -0.4 ? 2 : 0;
      const hip = [x + lean * 0.4, -22 + by], foot = [fx, -1.5 - up];
      const knee = joint(hip[0], hip[1], foot[0], foot[1], 22, 1);
      const col = far ? SF : S;
      (far ? limb : inked.limb)(c, hip[0], hip[1], knee[0], knee[1], 10, 8, col.m);
      (far ? limb : inked.limb)(c, knee[0], knee[1], foot[0], foot[1], 8, 7, far ? C.fur.d : C.fur.m);
      if (!far) for (let i = 1; i < 4; i++) { const p = mixPt(knee, foot, i / 4); limb(c, p[0] - 3.4, p[1], p[0] + 3.4, p[1] + 0.6, 0.7, 0.7, C.wood.d); }
      ell(c, foot[0] + 1.6, foot[1], 5, 2.2, far ? SF.d : S.d);
      ell(c, foot[0] + 1.2, foot[1] - 0.6, 4.2, 1.4, far ? SF.m : S.m);
    }
    // belly and chest
    ball(c, lean, -31 + by, 13, 12, S);
    ball(c, 2 + lean, -41 + by, 11.6, 8.6, S, { highlight: false });
    ell(c, 6 + lean, -42 + by, 5, 3, S.l);
    limb(c, 3 + lean, -38 + by, 9 + lean, -38.4 + by, 0.8, 0.8, S.d); // pec line
    ell(c, 7 + lean, -29 + by, 0.8, 0.8, S.d); // navel
    limb(c, -6 + lean, -34 + by, -2 + lean, -26 + by, 0.8, 0.8, S.d);
    // fur kilt and iron-studded belt
    poly(c, [[-13 + lean, -24 + by], [13 + lean, -24 + by], [14 + lean, -14 + by], [10, -12.6 + by], [8, -14.6 + by], [4, -12.4 + by],
      [1, -14.4 + by], [-3, -12.2 + by], [-6, -14.4 + by], [-10, -12.6 + by], [-14 + lean, -15 + by]], Fu.m);
    for (const x of [-9, -4, 1, 6, 11]) limb(c, x + lean, -21 + by, x - 1 + lean * 0.5, -15 + by, 0.8, 0.8, Fu.d);
    for (const x of [-7, 0, 7]) limb(c, x + lean, -22 + by, x - 0.6 + lean * 0.5, -17 + by, 0.7, 0.7, Fu.l);
    limb(c, -13 + lean, -24.4 + by, 13.6 + lean, -24.4 + by, 2.6, 2.6, W.d);
    for (const x of [-8, -1, 6, 12]) ell(c, x + lean, -24.6 + by, 0.8, 0.8, I.h);
    // the head: one great eye, a heavy brow, tusks and a stub horn
    const hx = 6 + lean, hy = -56 + by;
    ell(c, hx - 1, hy + 6.4, 5, 3, S.d); // neck
    inked.ball(c, hx, hy, 7.6, 7, S);
    poly(c, [[hx - 2, hy - 6.4], [hx - 0.6, hy - 11.6], [hx + 1.8, hy - 6.6]], C.bone.m);
    limb(c, hx - 0.8, hy - 7, hx - 0.6, hy - 10.6, 0.8, 0.6, C.bone.h);
    ell(c, hx - 6.4, hy + 0.4, 1.8, 2.4, S.d); ell(c, hx - 6.6, hy, 1, 1.4, S.m); // ear
    // mouth and tusks
    poly(c, [[hx + 0.6, hy + 3.6], [hx + 8, hy + 3], [hx + 7.4, hy + 5.6], [hx + 1, hy + 6]], C.mouth || '#3a1820');
    for (const x of [2.4, 6]) poly(c, [[hx + x, hy + 5.4], [hx + x + 1.4, hy + 5.4], [hx + x + 0.6, hy + 2.4]], C.bone.h);
    // the eye
    const ex = hx + 3, ey = hy - 1.6;
    if (eye) {
      ell(c, ex, ey, 4, 3.6, '#2a0d10');
      ell(c, ex, ey, 3.4, 3, C.eyeWhite);
      ell(c, ex + 0.8, ey + 0.2, 2.2, 2.2, C.eyeRed);
      ell(c, ex + 1, ey, 1, 1, '#2a0d10');
      ell(c, ex - 0.4, ey - 1.2, 0.7, 0.6, '#ffffff');
      limb(c, ex - 3.6, ey - 3.6, ex + 3.6, ey - 3.4, 1.6, 1.4, S.d); // brow lifted
    } else {
      ell(c, ex, ey + 0.4, 3.8, 1.8, '#2a0d10');
      limb(c, ex - 2.4, ey + 0.4, ex + 2.6, ey + 0.5, 1, 1, C.eyeRed);
      ell(c, ex + 0.6, ey + 0.4, 0.7, 0.6, C.eyeHot);
      poly(c, [[ex - 4.6, ey - 2.6], [ex + 4.6, ey - 2], [ex + 4, ey - 0.4], [ex - 4, ey - 0.4]], S.d); // heavy brow
      limb(c, ex - 4, ey - 2.6, ex + 3.6, ey - 2.2, 0.8, 0.8, S.m);
    }
    // the maul: shoulder -> hand, haft through the hand, iron-bound stone head
    const sh = [9 + lean, -42 + by];
    const hands = { idle: [17 + lean, -30 + by + g], lift: [14 + lean, -48 + by], raised: [3 + lean, -63 + by], strike: [21 + lean, -27 + by] };
    const heads = { idle: [27, -11 + g], lift: [22, -66], raised: [-13, -66], strike: [34, -6] };
    const hand = hands[mode], head = heads[mode];
    const elbow = joint(sh[0], sh[1], hand[0], hand[1], 24, mode === 'raised' ? -1 : 1);
    const ang = Math.atan2(head[1] - hand[1], head[0] - hand[0]);
    const butt = [hand[0] - Math.cos(ang) * 5, hand[1] - Math.sin(ang) * 5];
    inked.limb(c, butt[0], butt[1], head[0], head[1], 2.4, 2.4, W.m);
    limb(c, butt[0], butt[1] - 0.4, head[0], head[1] - 0.4, 0.7, 0.7, W.l);
    const along = d => [Math.cos(ang) * d, Math.sin(ang) * d], across = d => [-Math.sin(ang) * d, Math.cos(ang) * d];
    const corner = (a, b) => { const [ax, ay] = along(a), [bx, bly] = across(b); return [head[0] + ax + bx, head[1] + ay + bly]; };
    poly(c, [corner(-4.6, -7), corner(4.6, -7), corner(4.6, 7), corner(-4.6, 7)], C.stone.d);
    poly(c, [corner(-3.8, -6.2), corner(3.6, -6.2), corner(3.6, 6), corner(-3.8, 6)], C.stone.m);
    poly(c, [corner(-3.8, -6.2), corner(-1.4, -6.2), corner(-1.4, 6), corner(-3.8, 6)], C.stone.l);
    for (const b of [-4.4, 4.4]) poly(c, [corner(-4.8, b - 1), corner(4.8, b - 1), corner(4.8, b + 1), corner(-4.8, b + 1)], I.m);
    for (const b of [-4.4, 4.4]) ell(c, ...corner(-3.4, b), 0.7, 0.7, I.h);
    // the arm over the haft
    inked.limb(c, sh[0], sh[1], elbow[0], elbow[1], 7.6, 6.6, S.m, S.d);
    inked.limb(c, elbow[0], elbow[1], hand[0], hand[1], 6.6, 6, S.m, S.d);
    inked.ball(c, hand[0], hand[1], 3.6, 3.4, S);
    limb(c, elbow[0] - 1, elbow[1], hand[0] - 1, hand[1], 1.6, 1.6, I.m); // bracer
    inked.ball(c, sh[0], sh[1] + 0.6, 4.6, 4.4, S);
  }

  function cyclops(c, entity, state, clock, step) {
    const g = gaitOf(step);
    const windup = !!entity.smash || state === 'charge';
    const raised = windup && (entity.smash?.left ?? 0.3) < 1.15;
    const striking = !windup && state === 'slash';
    const mode = raised ? 'raised' : windup ? 'lift' : striking ? 'strike' : 'idle';
    const eye = entity.eyeOpen > 0 || striking;
    const hurt = state === 'hurt';
    pose(c, `cyclops|${mode === 'idle' ? g : 0}|${mode}|${eye}|${hurt}`, [92, 82, 40, 76], (ctx, k) => paintCyclops(ctx, k, { g: mode === 'idle' ? g : 0, mode, eye, hurt }), 0, 0, hurt);
    const by = mode === 'strike' ? 2 : mode === 'raised' ? -1 : 0;
    if (eye) {
      const pulse = 0.5 + Math.sin(clock * 8) * 0.5;
      const x = (9 + (hurt ? -1.5 : mode === 'strike' ? 2.5 : 0)) * CELL, y = (-53.6 + by) * CELL;
      const halo = c.createRadialGradient(x, y, 1, x, y, 16 + pulse * 6);
      halo.addColorStop(0, '#ffcf6a66'); halo.addColorStop(1, '#ff8a3a00');
      c.fillStyle = halo; c.fillRect(x - 24, y - 24, 48, 48);
    }
    if (striking) {
      const t = Math.min(1, (clock - (entity.motion?.starts ?? clock)) / 0.32);
      for (let i = 0; i < 7; i++) {
        const d = 3 + t * 12 + (i % 3) * 2;
        cell(c, 34 + (i % 2 ? d : -d * 0.8), -1 - (i % 3) * 1.5 - t * 4, 2, 1, i % 2 ? '#e6c39a' : '#a98c74');
      }
    }
  }

  // ============================ 暮翼猎主 duskwing ==================================
  // A great dusk owl-raptor: indigo plumage, a barred breast, ear tufts, hooked beak,
  // glowing teal eyes and wide wings whose flight feathers burn sunset orange.
  // charge: crouched with both wings raised; dash: wings swept back, lunging.
  function featherWing(c, k, S, a, spread, far) {
    const { poly, limb, ell } = k;
    const P = far ? C.featherFar : C.feather;
    const wrist = polar(S, a, 11);
    const tips = [];
    for (let i = 0; i < 6; i++) {
      const fa = a - 18 - i * (14 + spread * 10);
      tips.push(polar(wrist, fa, 16 - i * 1.4 + spread * 3));
    }
    const back = polar(S, a - 150, 5);
    poly(c, [S, wrist, ...tips, back], P.m);
    // flight feathers, tips glowing dusk orange
    for (let i = tips.length - 1; i >= 0; i--) {
      const base = mixPt(wrist, S, i / 7);
      limb(c, base[0], base[1], tips[i][0], tips[i][1], 2.6, 1.2, far ? P.d : P.m);
      const mid = mixPt(base, tips[i], 0.55);
      limb(c, mid[0], mid[1], tips[i][0], tips[i][1], 1.8, 1, far ? C.dusk.d : i % 2 ? C.dusk.m : C.dusk.l);
      if (!far) limb(c, base[0], base[1], mid[0], mid[1], 0.6, 0.6, P.d);
    }
    // coverts along the arm
    limb(c, S[0], S[1], wrist[0], wrist[1], 4.4, 3, P.l === P.h ? P.l : P.l);
    if (!far) {
      limb(c, S[0], S[1] - 0.6, wrist[0], wrist[1] - 0.6, 1.4, 1, P.h);
      for (let i = 1; i < 4; i++) { const p = mixPt(S, wrist, i / 4); ell(c, p[0] - 1, p[1] + 1.6, 1.4, 1, P.d); }
    }
  }

  function paintDuskwing(c, k, f) {
    const { ell, poly, limb, ball, inked, joint, turn } = k;
    const { g, mode, flap, hurt } = f; // mode: idle | coil | dash
    const P = C.feather, B = C.breast, T = C.talon;
    const lean = hurt ? -1.5 : mode === 'dash' ? 3 : mode === 'coil' ? -1 : 0;
    const by = mode === 'coil' ? 4 : mode === 'dash' ? -3 : 0;
    const tilt = mode === 'dash' ? 0.35 : mode === 'coil' ? -0.15 : 0.05;
    const B0 = (x, y) => { const [rx, ry] = turn(x, y, tilt); return [rx + lean, ry - 26 + by]; };
    // wing angles: idle beats slowly, coil holds both high, dash sweeps them back
    const a = mode === 'coil' ? -112 : mode === 'dash' ? -168 : -130 - flap * 22;
    const spread = mode === 'dash' ? 0.1 : mode === 'coil' ? 1 : 0.6 + flap * 0.3;
    featherWing(c, k, B0(1, -6), a + 12, spread, true);
    // tail fan
    for (let i = 0; i < 4; i++) {
      const base = B0(-8, 2), tip = B0(-19 - i * 0.4, 1 + i * 2.6);
      limb(c, base[0], base[1], tip[0], tip[1], 3, 2.4, i % 2 ? P.m : P.d);
      const end = mixPt(base, tip, 0.75);
      limb(c, end[0], end[1], tip[0], tip[1], 2.4, 2, C.dusk.m);
    }
    // legs: feathered thighs, scaled shanks, hooked talons
    for (const [x, side, far] of [[-2, -1, true], [2, 1, false]]) {
      const tuck = mode === 'dash';
      const hip = B0(x, 6);
      const foot = tuck ? [hip[0] - 8 + side, hip[1] + 7] : [x + 2 + g * 4 * side + lean * 0.5, -1 - (g * side < -0.4 ? 1.5 : 0)];
      const knee = joint(hip[0], hip[1], foot[0], foot[1], tuck ? 12 : 13 + by * 0.3, -1);
      ball(c, hip[0], hip[1], 3.6, 3.4, far ? C.featherFar : P);
      limb(c, knee[0], knee[1], foot[0], foot[1], 1.8, 1.6, far ? T.d : T.m);
      limb(c, hip[0], hip[1], knee[0], knee[1], 4.4, 2.6, far ? C.featherFar.m : P.m);
      for (const d of [2.4, 1, -1.4]) limb(c, foot[0], foot[1], foot[0] + d, foot[1] + 0.8, 1, 0.8, far ? T.d : T.l);
      ell(c, foot[0] + 2.8, foot[1] + 0.4, 0.6, 0.8, '#2a2018');
    }
    // body: an egg of plumage, breast barred with chevrons
    const body = B0(0, 0);
    ball(c, body[0], body[1], 9, 9.4, P);
    const br = B0(4, 1);
    ell(c, br[0], br[1], 5, 7.6, B.d); ell(c, br[0] - 0.3, br[1] - 0.4, 4.2, 6.8, B.m);
    for (let i = -2; i <= 2; i++) {
      const p = B0(4, 1 + i * 2.4);
      poly(c, [[p[0] - 2.4, p[1] - 0.6], [p[0], p[1] + 0.8], [p[0] + 2.4, p[1] - 0.6], [p[0], p[1] + 0.2]], B.d);
    }
    ell(c, br[0] - 1.6, br[1] - 4.4, 1.6, 1.4, B.l);
    // head: round, facial disc, ear tufts, hooked beak, two glowing eyes
    const head = B0(6.6, -11);
    poly(c, [[head[0] - 4, head[1] - 4], [head[0] - 6.4, head[1] - 10], [head[0] - 1.4, head[1] - 5]], P.d);
    poly(c, [[head[0] + 0.4, head[1] - 5], [head[0] + 0.6, head[1] - 10.4], [head[0] + 3, head[1] - 4.4]], P.m);
    inked.ball(c, head[0], head[1], 5.8, 5.2, P);
    ell(c, head[0] + 2.2, head[1] + 0.4, 3.4, 3.6, B.m);
    ell(c, head[0] + 2.4, head[1] + 0.6, 2.6, 2.8, B.d);
    poly(c, [[head[0] + 3.6, head[1] - 0.2], [head[0] + 7.6, head[1] + 0.4], [head[0] + 6.4, head[1] + 3.6], [head[0] + 4.6, head[1] + 2.4]], T.m);
    limb(c, head[0] + 4, head[1], head[0] + 7, head[1] + 0.6, 0.6, 0.6, T.l);
    ell(c, head[0] + 2.4, head[1] - 1.2, 1.4, 1.3, C.hunterEye);
    ell(c, head[0] + 2.8, head[1] - 1.2, 0.5, 0.5, '#e8fffb');
    ell(c, head[0] - 0.6, head[1] - 1.4, 1, 1, '#3fb7aa');
    // near wing
    featherWing(c, k, B0(-1, -5), a, spread, false);
  }

  function duskwing(c, entity, state, clock, step) {
    const g = gaitOf(step);
    const mode = state === 'charge' ? 'coil' : state === 'dash' ? 'dash' : 'idle';
    const frame = Math.floor(clock * 4) % 4;
    const flap = mode === 'idle' ? [1, 0.3, -0.6, 0.3][frame] : 0;
    const hurt = state === 'hurt';
    const lift = mode === 'idle' && frame === 2 ? -1 : 0;
    pose(c, `dusk|${mode === 'idle' ? g : 0}|${mode}|${flap}|${hurt}`, [84, 70, 40, 64], (ctx, k) => paintDuskwing(ctx, k, { g: mode === 'idle' ? g : 0, mode, flap, hurt }), 0, lift, hurt);
    if (mode === 'coil') {
      cell(c, 13, -35, 2, 1, '#e8fffb'); cell(c, 15, -36, 1, 1, C.hunterEye);
    }
    if (mode === 'dash') for (let i = 0; i < 6; i++) {
      const trail = (clock * 50 + i * 4) % 19;
      cell(c, -14 - trail, -34 + i * 4, 4 + i % 3 * 2, 1, i % 2 ? '#a6c9ca69' : '#f0a05c55');
    }
  }

  // ============================ 腐冠祭司 rot crown ==================================
  // A levitating lich in rotting green robes, a skull under a crown of branching
  // antlers grown with moss, a hook staff hanging a caged witch-light lantern.
  // bless / cast / charge: the staff is raised and the lantern blazes.
  function paintRotCrown(c, k, f) {
    const { ell, poly, limb, ball, inked } = k;
    const { channel, sway, hurt } = f;
    const Rb = C.robe, Rg = C.rag, Bn = C.bone, Rt = C.rot;
    const lean = hurt ? -1.5 : 0;
    // a torn cape streaming behind
    poly(c, [[-5 + lean, -38], [-9 + sway * 0.4, -28], [-12 + sway, -16], [-15 + sway, -8], [-12 + sway, -9.6], [-11 + sway, -6],
      [-8 + sway * 0.5, -8.4], [-6, -5], [-4, -12]], Rg.m);
    limb(c, -7 + lean, -33, -11 + sway, -12, 0.8, 0.8, Rg.d);
    // the far arm: a skeletal hand from a ragged sleeve
    const farHand = channel ? [-9 + lean, -38] : [-9 + lean, -24];
    limb(c, -3 + lean, -36, farHand[0] + 1, farHand[1] + 2, 4.4, 3.4, Rg.m);
    for (const d of [-1.4, 0, 1.4]) limb(c, farHand[0], farHand[1], farHand[0] - 1.4 + d * 0.4, farHand[1] - 2.4 + Math.abs(d) * 0.4, 0.8, 0.6, Bn.d);
    // robe: a tattered bell that fades into wisps
    const hem = [[-12, -6], [-10, -3], [-8, -6], [-5, -2], [-2, -5.6], [1, -1.6], [4, -5.4], [7, -2.4], [10, -6], [12, -4]];
    poly(c, [[-6 + lean, -38], [6 + lean, -38], [11, -12], [12, -4], ...hem.slice().reverse()], Rb.m);
    poly(c, [[-6 + lean, -38], [-1 + lean, -38], [-4, -6], [-8, -6], [-10, -3], [-12, -6], [-11, -14]], Rb.l);
    poly(c, [[3 + lean, -36], [6 + lean, -38], [11, -12], [12, -4], [10, -6], [7, -2.4], [6, -12]], Rb.d);
    for (const x of [-4, 2]) limb(c, x + lean, -34, x * 1.6, -7, 0.8, 0.8, Rb.d);
    // rot growing up the hem
    for (const [x, y, r] of [[-7, -7, 2], [3, -6, 2.4], [9, -8, 1.6]]) { ell(c, x, y, r, r * 0.7, Rt.d); ell(c, x - 0.4, y - 0.4, r * 0.6, r * 0.4, Rt.m); }
    // rope belt with a hanging charm
    limb(c, -7 + lean, -24, 7 + lean, -23, 1.2, 1.2, C.gold.d);
    limb(c, 3 + lean, -23, 4 + lean, -18, 0.8, 0.8, C.gold.d);
    ell(c, 4 + lean, -17, 1.2, 1.2, Bn.m);
    // bone mantle: a dark shawl, a skull-plate pauldron and three ribs over the chest
    poly(c, [[-8 + lean, -38], [8 + lean, -38.6], [9 + lean, -33], [2 + lean, -30], [-8.6 + lean, -33]], Rg.d);
    ball(c, -4 + lean, -36.6, 3.8, 2.8, Bn);
    for (let i = 0; i < 3; i++) {
      const y = -35.4 + i * 1.8;
      limb(c, 1 + lean, y, 7 + lean - i * 0.6, y + 1.4, 1, 0.8, Bn.m);
    }
    limb(c, 1 + lean, -36, 1 + lean, -31, 1.2, 1, Bn.d); // sternum
    // hood and skull
    const hx = 2 + lean, hy = -43;
    poly(c, [[hx - 6, hy + 5], [hx - 6.4, hy - 2], [hx - 3, hy - 6.6], [hx + 3, hy - 6.4], [hx + 5.6, hy - 1], [hx + 5, hy + 5]], Rb.d);
    ball(c, hx + 1, hy, 4.2, 4.8, Bn);
    ell(c, hx + 2.6, hy - 0.4, 1.4, 1.4, '#0f1a10');
    ell(c, hx + 2.6, hy - 0.4, 0.8, 0.8, channel ? C.curseCore : C.curse);
    ell(c, hx - 0.4, hy - 0.4, 1, 1.2, '#0f1a10');
    limb(c, hx + 3.6, hy + 1.6, hx + 4.4, hy + 2.6, 0.8, 0.6, '#0f1a10');
    poly(c, [[hx - 1, hy + 3.4], [hx + 4.6, hy + 3.2], [hx + 4, hy + 6], [hx, hy + 6]], Bn.d);
    for (const x of [0.6, 2, 3.4]) limb(c, hx + x, hy + 3.6, hx + x, hy + 5.4, 0.5, 0.5, Bn.h);
    // the crown: a rotten gold circlet sprouting antlers
    limb(c, hx - 4, hy - 3.6, hx + 5, hy - 3.6, 1.6, 1.6, C.gold.m);
    for (const x of [-2, 1, 4]) ell(c, hx + x, hy - 3.8, 0.6, 0.6, C.gold.h);
    const antler = (bx, dir, tall, col) => {
      const top = [hx + bx + dir * 3, hy - 4 - tall];
      limb(c, hx + bx, hy - 4, top[0], top[1], 1.6, 0.8, col);
      const m1 = mixPt([hx + bx, hy - 4], top, 0.45), m2 = mixPt([hx + bx, hy - 4], top, 0.75);
      limb(c, m1[0], m1[1], m1[0] + dir * 3.4, m1[1] - 2.4, 1, 0.6, col);
      limb(c, m2[0], m2[1], m2[0] - dir * 2.6, m2[1] - 2.6, 1, 0.6, col);
    };
    antler(-3, -1, 9, Bn.d);
    antler(3, 1, 10, Bn.m);
    antler(0.4, 0.2, 7, Bn.l);
    ell(c, hx - 4.4, hy - 9, 1.6, 1, Rt.m); ell(c, hx + 5, hy - 8, 1.4, 0.9, Rt.l);
    limb(c, hx + 5.4, hy - 4, hx + 5.6, hy - 1, 0.6, 0.6, Rt.m); // dripping rot
    // the staff and lantern hand
    const hand = channel ? [12 + lean, -42] : [10 + lean, -28];
    const top = [hand[0] + (channel ? 2 : 1), hand[1] - (channel ? 16 : 22)];
    const foot = [hand[0] - (channel ? 2.4 : 1.4), hand[1] + (channel ? 22 : 20)];
    inked.limb(c, foot[0], foot[1], top[0], top[1], 1.6, 1.8, C.wood.m);
    limb(c, top[0], top[1], top[0] + 3.4, top[1] - 1.6, 1.4, 1, C.wood.m); // hook
    limb(c, top[0] + 3.4, top[1] - 1.6, top[0] + 4.4, top[1] + 1, 1, 0.8, C.wood.m);
    // lantern hangs from the hook
    const lx = top[0] + 4.4, ly = top[1] + 5.4;
    limb(c, lx, top[1] + 1, lx, ly - 3, 0.5, 0.5, C.iron.l);
    poly(c, [[lx - 2.4, ly - 3], [lx + 2.4, ly - 3], [lx + 2.8, ly + 2.6], [lx - 2.8, ly + 2.6]], C.iron.d);
    ell(c, lx, ly, 1.8, 2.2, channel ? C.curseCore : C.curse);
    limb(c, lx, ly - 3, lx, ly + 2.6, 0.5, 0.5, C.iron.m);
    limb(c, lx - 3, ly - 3.2, lx + 3, ly - 3.2, 0.8, 0.8, C.iron.m);
    limb(c, lx - 3, ly + 2.8, lx + 3, ly + 2.8, 0.8, 0.8, C.iron.m);
    // sleeve and bony hand on the staff
    limb(c, 5 + lean, -36, hand[0] - 1, hand[1] + 1, 4.6, 3.6, Rb.m);
    limb(c, 5 + lean, -37, hand[0] - 1.2, hand[1], 1, 0.8, Rb.l);
    ball(c, hand[0], hand[1], 1.6, 1.6, Bn);
  }

  function rotCrown(c, entity, state, clock, step) {
    const channel = state === 'bless' || state === 'cast' || state === 'charge';
    const hurt = state === 'hurt';
    const sway = Math.round(Math.sin(clock * 2.4) * 1.5);
    const float = Math.round(Math.sin(clock * 1.6) + Math.abs(step)) - 2;
    pose(c, `rot|${channel}|${sway}|${hurt}`, [52, 70, 24, 64], (ctx, k) => paintRotCrown(ctx, k, { channel, sway, hurt }), 0, float, hurt);
    // the lantern's light and the curse it spreads
    const lx = (channel ? 18.4 : 15.4) + (hurt ? -1.5 : 0), ly = (channel ? -52.6 : -44.6) + float;
    const flare = channel ? Math.sin(clock * 5.5) : 0;
    const glow = c.createRadialGradient(lx * CELL, ly * CELL, 1, lx * CELL, ly * CELL, channel ? 40 + flare * 3 : 18);
    glow.addColorStop(0, channel ? '#b8f26a70' : '#a8c66c42');
    glow.addColorStop(1, '#b5d76500');
    c.fillStyle = glow;
    c.fillRect(lx * CELL - 44, ly * CELL - 44, 88, 88);
    if (channel) {
      art.ellipse(c, 0, -6, 33 + flare, 9 + flare * 0.4, null, '#a0c96885');
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI * 2 / 8 + clock * 2;
        cell(c, lx + Math.cos(a) * (9 + flare), ly + Math.sin(a) * (5 + flare * 0.5), 1, 1, i % 2 ? C.curse : '#eee6ae');
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const rise = (clock * 6 + i * 3) % 10;
        cell(c, -6 + i * 4, -2 - rise, 1, 1, '#b6c98a75');
      }
    }
  }

  const BOSS_ART = {
    breaker: { draw: rockGiant, label: 104, floorShadow: 84 },
    scout: { draw: duskwing, label: 108, floorShadow: 67 },
    priest: { draw: rotCrown, label: 138, floorShadow: 58 },
    cyclops: { draw: cyclops, label: 152, floorShadow: 86 }
  };

  function bossProfile(entity) { return BOSS_ART[entity.kind] || BOSS_ART.breaker; }

  function boss(c, p, entity, clock, state) {
    const profile = bossProfile(entity);
    const step = entity.walking ? Math.sin((entity.stride || 0) * 0.42) : 0;
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    // flip only on a clear left or right heading, so a giant walking up or down does not flicker
    const heading = Math.cos(entity.angle || 0);
    if (entity.faceLeft === undefined || Math.abs(heading) > 0.3) entity.faceLeft = heading < 0;
    if (entity.faceLeft) c.scale(-1, 1);
    profile.draw(c, entity, state, clock, step);
    c.restore();
    if (entity.maxHp > 0) {
      const y = p.y - profile.label + 12;
      rect(c, p.x - 23, y, 46, 5, '#30252a');
      rect(c, p.x - 23, y + 1, 46 * clamp01(entity.hp / entity.maxHp), 3, '#d3876b');
    }
  }

  Object.assign(art, { boss, bossProfile });
})(globalThis);
