(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Night creatures, the black horse, the rune ruin and the dragon.
  // Each figure is built from simple shapes (balls, wedges, tapered limbs) on a
  // coarse cell grid, cel shaded from the upper left, outlined, cached per
  // animation frame and drawn at 2x so the pixels stay chunky.
  // Local coordinates: x grows forward (the creature faces right), y = 0 is the
  // ground line and up is negative.
  // ---------------------------------------------------------------------------
  const art = root.LastStandRealmArt;
  const { rect } = art;
  const INK = '#18131c';
  const CELL = 2;
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const R = (d, m, l, h = l) => ({ d, m, l, h });

  // --- raster kit ----------------------------------------------------------------
  function fill(c, x, y, color) { c.fillStyle = color; c.fillRect(x, y, 1, 1); }
  function ell(c, cx, cy, rx, ry, color) {
    if (rx <= 0 || ry <= 0) return;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) fill(c, x, y, color);
    }
  }
  function poly(c, pts, color) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      const px = x + 0.5, py = y + 0.5;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) fill(c, x, y, color);
    }
  }
  // tapered limb from (x1,y1) width w1 to (x2,y2) width w2
  function limb(c, x1, y1, x2, y2, w1, w2, color) {
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
    const pad = Math.max(w1, w2) / 2 + 1;
    for (let y = Math.floor(Math.min(y1, y2) - pad); y <= Math.ceil(Math.max(y1, y2) + pad); y++) {
      for (let x = Math.floor(Math.min(x1, x2) - pad); x <= Math.ceil(Math.max(x1, x2) + pad); x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = clamp01(((px - x1) * dx + (py - y1) * dy) / len2);
        const qx = x1 + dx * t - px, qy = y1 + dy * t - py;
        const w = (w1 + (w2 - w1) * t) / 2;
        if (qx * qx + qy * qy <= w * w) fill(c, x, y, color);
      }
    }
  }
  // a cel-shaded ball: dark base, mid body shifted up-left, small highlight
  function ball(c, cx, cy, rx, ry, r, { highlight = true } = {}) {
    ell(c, cx, cy, rx, ry, r.d);
    ell(c, cx - 0.45, cy - 0.55, rx - 0.6, ry - 0.7, r.m);
    if (highlight && rx > 2 && ry > 1.6) ell(c, cx - rx * 0.38, cy - ry * 0.42, rx * 0.38, ry * 0.3, r.l);
  }
  // the same shapes, inked: draw a one-cell dark rim first so a part reads in front of another
  const inked = {
    ball(c, cx, cy, rx, ry, r, o) { ell(c, cx, cy, rx + 1, ry + 1, INK); ball(c, cx, cy, rx, ry, r, o); },
    limb(c, x1, y1, x2, y2, w1, w2, color, shade) {
      limb(c, x1, y1, x2, y2, w1 + 2, w2 + 2, INK); limb(c, x1, y1, x2, y2, w1, w2, color);
      if (shade && Math.max(w1, w2) >= 2.5) limb(c, x1 + 0.6, y1 + 0.6, x2 + 0.6, y2 + 0.6, w1 * 0.4, w2 * 0.4, shade);
    }
  };
  const turn = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  // a two-bone leg: hip -> knee -> foot, knee pushed forward (bend > 0) or back (bend < 0)
  function joint(hx, hy, fx, fy, len, bend) {
    const mx = (hx + fx) / 2, my = (hy + fy) / 2;
    const dx = fx - hx, dy = fy - hy, d = Math.hypot(dx, dy) || 1;
    const out = Math.sqrt(Math.max(0, (len / 2) ** 2 - (d / 2) ** 2));
    return [mx + (dy / d) * out * bend, my - (dx / d) * out * bend];
  }

  // cache: one outlined bitmap per creature pose
  const cache = new Map();
  function bitmap(key, w, h, ax, ay, paint) {
    let entry = cache.get(key);
    if (entry !== undefined) return entry;
    entry = null;
    const surface = art.pixelCanvas ? art.pixelCanvas(w, h) : null;
    if (surface) {
      const ctx = surface.getContext('2d', { willReadFrequently: true });
      ctx.save(); ctx.translate(ax, ay); paint(ctx); ctx.restore();
      const image = ctx.getImageData(0, 0, w, h);
      ctx.putImageData(art.polishImage(image, { outline: INK, light: 0, shade: 0, grain: 0 }), 0, 0);
      entry = { canvas: surface, ax, ay };
    }
    if (cache.size > 1500) cache.clear();
    cache.set(key, entry);
    return entry;
  }
  function stamp(c, entry, dx = 0, dy = 0) {
    if (!entry) return;
    const smoothing = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    c.drawImage(entry.canvas, dx - entry.ax, dy - entry.ay);
    c.imageSmoothingEnabled = smoothing;
  }

  // --- palettes --------------------------------------------------------------------
  const P = {
    gruntSkin: R('#2c3d3c', '#4f6b60', '#7f9d86'), gruntCloak: R('#1c1726', '#33293f', '#4f4163'),
    eyeGold: '#ffd35c', eyeCore: '#fff6c4', teeth: '#ece4c8', mouth: '#3a1820',
    steel: R('#4d535c', '#8d959d', '#d2d8dc'), wood: R('#3f2b20', '#64452f', '#8d6643'),
    fur: R('#1f2236', '#383d64', '#5c6396'), bone: R('#8f8573', '#cdc3a8', '#efe7d0'), ember: '#ffad42',
    hide: R('#3a221f', '#76402f', '#a55f43'), belly: R('#7d5a40', '#b98d63', '#dcb383'), plate: R('#33363e', '#62666f', '#9a9fa8'),
    rock: R('#3f3f48', '#6f6e76', '#a3a1a3'), rope: '#cdb27b',
    robe: R('#1c1330', '#372555', '#57407f'), mask: R('#a99d84', '#ddd2b6', '#f6efdc'), sash: R('#5c1a26', '#8f2a38', '#c0434b'),
    curse: '#8dffb6', curseCore: '#eafff2',
    cap: R('#36441f', '#62782f', '#93ab45'), under: R('#2e2130', '#4f3a4a', '#6d5465'), root: R('#3a2a1f', '#5d4430', '#7e6045'),
    spot: '#e7e48a', sporeGlow: '#f8f5ac', stem: R('#9d9672', '#d6cfa2', '#f0ead0'),
    rag: R('#26252b', '#3e3c45', '#5c5965'), urn: R('#3e363d', '#645963', '#8d8290'),
    ghoul: R('#465150', '#788a80', '#a7b8a8'), grave: R('#241d1a', '#3d322b', '#5a4a3e'),
    coffin: R('#5a3e2c', '#8a6243', '#b5875d'), iron: R('#40434b', '#6c717b', '#a0a6af'),
    // stage looks for the night watchers: thorn-grown (stage 1) and dusk guard (stage 2)
    thornSkin: R('#2f3a2a', '#53664a', '#86a06e'), thorn: R('#3b2c1a', '#6e5a2c', '#b8ad62'), thornTip: '#e4dc9c',
    duskCloak: R('#1e1430', '#3d2860', '#62479a'), duskIron: R('#2c2a3a', '#545270', '#8f8db0'), duskSigil: '#d9a3ff'
  };

  // ============================== monsters ==========================================
  // Each painter gets f = { phase, gait, state, k (progress 0..1), lift } in cells.

  function grunt(c, f) {
    const { gait, state, k, tier = 0 } = f;
    const bob = Math.abs(gait) > 0.6 ? -1 : 0;
    const s = tier === 1 ? P.thornSkin : P.gruntSkin, cl = tier === 2 ? P.duskCloak : P.gruntCloak;
    const lean = state === 'slash' ? 1 : state === 'hurt' ? -1 : 0;
    // legs (back, then front later)
    const footB = -1.5 * gait, footF = 1.8 * gait;
    const legB = joint(-1, -6, -1 + footB, -0.8 - (gait < -0.5 ? 1 : 0), 6, 1);
    limb(c, -1, -6, legB[0], legB[1], 2.2, 1.8, s.d); limb(c, legB[0], legB[1], -1 + footB, -0.8 - (gait < -0.5 ? 1 : 0), 1.8, 1.6, s.d);
    ell(c, -0.5 + footB, -0.6 - (gait < -0.5 ? 1 : 0), 1.6, 0.8, s.d);
    // back arm
    limb(c, -1 + lean, -11 + bob, -3 + lean - gait, -6.5 + bob, 1.8, 1.5, s.d);
    // cloak hanging off the back
    poly(c, [[-3.5 + lean, -13.5 + bob], [2 + lean, -14 + bob], [2.5 + lean, -11 + bob], [0 + lean, -6 + bob], [-1.5, -3.5],
      [-2.6, -5], [-3.6, -3], [-4.6, -5.2], [-5.6, -4], [-5.3, -8 + bob]], cl.m);
    poly(c, [[-5.3, -8 + bob], [-4.6, -5.2], [-5.6, -4]], cl.d);
    limb(c, -3.6 + lean, -12.5 + bob, -4.8, -6 + bob, 1, 1, cl.l);
    // torso and loincloth
    ball(c, 0.6 + lean, -9 + bob, 3.4, 3.8, s);
    poly(c, [[-2.6, -6.6 + bob], [3.4, -6.6 + bob], [3, -3.8], [1.8, -4.8], [0.7, -3.2], [-0.5, -4.6], [-2, -3.6]], cl.d);
    // front leg
    const legF = joint(1.5, -6, 1.5 + footF, -0.8 - (gait > 0.5 ? 1 : 0), 6, 1);
    inked.limb(c, 1.5, -6 + bob, legF[0], legF[1], 2.2, 1.8, s.m);
    inked.limb(c, legF[0], legF[1], 1.5 + footF, -0.8 - (gait > 0.5 ? 1 : 0), 1.8, 1.6, s.m);
    ell(c, 2.3 + footF, -0.6 - (gait > 0.5 ? 1 : 0), 1.7, 0.8, s.d);
    // head: big, pushed forward, swept bat ears
    const hx = 3.2 + lean, hy = -14.8 + bob;
    poly(c, [[hx - 0.6, hy - 2.6], [hx - 6.6, hy - 6.2], [hx - 4.8, hy - 3.4], [hx - 1.4, hy - 0.6]], s.d);
    poly(c, [[hx - 2.2, hy - 1.2], [hx - 8.6, hy - 3], [hx - 6.8, hy - 1], [hx - 2.2, hy + 1.2]], s.m);
    poly(c, [[hx - 3, hy - 0.6], [hx - 7.2, hy - 2.2], [hx - 3, hy + 0.6]], '#8a5f70');
    ball(c, hx, hy, 4.2, 3.4, s);
    limb(c, hx + 0.4, hy - 1.8, hx + 4.2, hy - 1.4, 1, 1, s.d);
    for (const ex of [hx + 1, hx + 3.2]) { limb(c, ex, hy - 0.6, ex + 0.9, hy - 0.6, 1, 1, P.eyeGold); }
    fill(c, Math.floor(hx + 1), Math.floor(hy - 0.6), P.eyeCore); fill(c, Math.floor(hx + 3.2), Math.floor(hy - 0.6), P.eyeCore);
    limb(c, hx + 0.4, hy + 1.6, hx + 4.2, hy + 1.2, 1.2, 1.2, P.mouth);
    for (const x of [hx + 1, hx + 2.4, hx + 3.6]) fill(c, Math.floor(x), Math.floor(hy + 1.1), P.teeth);
    // front arm with a rusty sickle
    const swing = state === 'slash' ? [-2.5, -1.7, -0.3, 0.6][Math.min(3, Math.floor(k * 4))] : state === 'charge' ? -2.2 : 0.75 + gait * 0.15;
    const sx = 2.2 + lean, sy = -11 + bob;
    const hxA = sx + Math.cos(swing) * 4.2, hyA = sy + Math.sin(swing) * 4.2;
    const a = swing - 1.15;
    const tip = (u, v) => { const [x, y] = turn(u, v, a); return [hxA + x, hyA + y]; };
    const [g1x, g1y] = tip(4, 0);
    limb(c, hxA, hyA, g1x, g1y, 1, 1, P.wood.m);
    const blade = [tip(3.6, -0.6), tip(4.6, -1.4), tip(6.2, -1.5), tip(7.6, -0.4), tip(7.8, 1.2), tip(7, 2.4), tip(6.8, 0.6), tip(5.8, -0.2)];
    poly(c, blade, P.steel.m);
    limb(c, ...tip(4.6, -1.4), ...tip(7.4, -0.6), 0.9, 0.9, P.steel.l);
    inked.limb(c, sx, sy, hxA, hyA, 1.9, 1.6, s.m);
    ell(c, hxA, hyA, 1.2, 1.2, s.l);
    if (tier === 1) {
      // thorns sprouting from the back, shoulders and crown
      for (const [x, y, len, tilt] of [[-3.6, -12.5, 3, -2.3], [-4.8, -9, 2.6, -2.7], [-1, -13.4, 2.6, -1.9], [hx - 1.2, hy - 3, 2.4, -1.6], [hx + 1.6, hy - 3.2, 2, -1.3]]) {
        const bx = x + lean, by = y + bob, ex = bx + Math.cos(tilt) * len, ey = by + Math.sin(tilt) * len;
        poly(c, [[bx - 0.8, by], [bx + 0.8, by], [ex, ey]], P.thorn.m);
        fill(c, Math.floor(ex), Math.floor(ey), P.thornTip);
      }
      limb(c, -3 + lean, -8 + bob, 3 + lean, -10 + bob, 0.7, 0.7, P.thorn.d);
    }
    if (tier === 2) {
      // dusk guard: an iron cap over the head and a tall tower shield on the front arm
      poly(c, [[hx - 3.8, hy - 1.2], [hx - 2.6, hy - 4], [hx + 2.6, hy - 4.2], [hx + 4.2, hy - 1.4], [hx + 4.4, hy - 0.4], [hx - 3.8, hy - 0.2]], P.duskIron.m);
      limb(c, hx - 2.4, hy - 3.6, hx + 2.4, hy - 3.8, 0.8, 0.8, P.duskIron.l);
      const shx = 5.2 + lean, shy = -9.5 + bob;
      poly(c, [[shx - 1.6, shy - 5.5], [shx + 1.6, shy - 6], [shx + 2.1, shy + 4.5], [shx, shy + 6.4], [shx - 1.9, shy + 4.8]], P.duskIron.d);
      poly(c, [[shx - 1, shy - 4.6], [shx + 1.1, shy - 5], [shx + 1.4, shy + 4], [shx, shy + 5.3], [shx - 1.2, shy + 4.2]], P.duskIron.m);
      limb(c, shx + 0.1, shy - 3.6, shx + 0.2, shy + 3.4, 0.6, 0.6, P.duskIron.l);
      fill(c, Math.floor(shx), Math.floor(shy - 0.5), P.duskSigil); fill(c, Math.floor(shx), Math.floor(shy + 0.5), P.duskSigil);
    }
  }

  function hound(c, f) {
    const { phase, state, k, walking } = f;
    const fu = P.fur, bone = P.bone;
    const leap = state === 'dash', low = state === 'charge' || state === 'dodge', bite = state === 'slash';
    const run = walking && !leap;
    const tilt = leap ? -0.14 : low ? 0.06 : 0;
    // Legs are three bones, like a wolf's (2026-12-11 redraw; the old two-bone legs folded the wrong way
    // and met in a V under the belly). Angles are from straight down, + swings the foot forward.
    // Hind: thigh forward to the stifle, shin back to the hock, then a long foot.
    // Front: upper arm to the elbow, forearm, then the pastern; a lifted front paw folds back.
    const chain = (x, y, bones) => bones.reduce((pts, [len, a]) => {
      const [px, py] = pts[pts.length - 1];
      return [...pts, [px + Math.sin(a) * len, py + Math.cos(a) * len]];
    }, [[x, y]]);
    const hindBones = (a, flex) => [[3.5, a + 0.3 + flex * 0.35], [3.6, a - 0.3 - flex * 0.55], [2.4, a + 0.05 + flex * 0.25]];
    const frontBones = (a, flex) => [[4.2, a - 0.06 + flex * 0.45], [3.4, a + 0.02 - flex * 0.85], [1.2, a + 0.15 - flex * 0.6]];
    // a trot: the near-front and far-hind legs move together, then the other pair.
    // Each pose is [angle, flex]; a flexed leg is off the ground, swinging forward.
    const TROT = [[[0.4, 0], [-0.38, 0]], [[0, 0], [0.08, 0.75]], [[-0.4, 0], [0.4, 0]], [[0.08, 0.75], [0, 0]]];
    // [front angle, front flex, hind angle, hind flex] for one side
    const side = pair => {
      if (leap) return [1.05, 0.15, -1.0, 0.1];
      if (low) return [0.28, 0.3, -0.05, 0.55];
      if (bite) return [0.32, 0, -0.2, 0.1];
      if (!run) return [0.04, 0, -0.04, 0];
      const [fa, ff] = TROT[phase][pair], [ha, hf] = TROT[phase][1 - pair];
      return [fa, ff, ha, hf];
    };
    const near = side(0), far = side(1);
    const hips = { farHind: [-5, -9.6], farFront: [3.6, -9.4], nearHind: [-4.4, -9.2], nearFront: [4.4, -9] };
    const legs = {
      farHind: chain(...hips.farHind, hindBones(far[2], far[3])),
      farFront: chain(...hips.farFront, frontBones(far[0], far[1])),
      nearHind: chain(...hips.nearHind, hindBones(near[2], near[3])),
      nearFront: chain(...hips.nearFront, frontBones(near[0], near[1]))
    };
    // the body rides on whichever feet are down: lowest planted paw touches the ground (y = -0.7)
    const planted = leap ? [] : [[far[1], legs.farFront], [far[3], legs.farHind], [near[1], legs.nearFront], [near[3], legs.nearHind]]
      .filter(([flex]) => flex < 0.5).map(([, pts]) => pts[pts.length - 1][1]);
    const lift = leap ? -3 : -0.7 - Math.max(...planted);
    const body = (x, y) => { const [u, v] = turn(x, y + 10, tilt); return [u, v - 10 + lift]; };
    const drawLeg = (key, farSide) => {
      const pts = legs[key].map(([x, y]) => body(x, y));
      const col = farSide ? fu.d : fu.m;
      const hind = key.endsWith('Hind');
      const at = (i, t) => [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
      // a wolf's leg: heavy muscle high up (thigh and gaskin behind, shoulder and forearm in front),
      // then long lean cannon bones down to a broad paw. Widths run on from bone to bone, and the whole
      // leg is inked before it is filled, so no rim line cuts across a joint.
      const widths = hind ? [[4, 2.4], [2.3, 1.2], [1.2, 1.1]] : [[3.2, 2.1], [2, 1.2], [1.2, 1.1]];
      const muscles = hind ? [[0, 0.38, 2.4, 2], [1, 0.2, 1.3, 1.1]] : [[0, 0.28, 1.9, 1.6]];  // [bone, along, rx, ry]
      const pass = (grow, color) => {
        for (let i = 0; i < 3; i++) limb(c, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], widths[i][0] + grow, widths[i][1] + grow, color);
        for (const [i, t, rx, ry] of muscles) ell(c, ...at(i, t), rx + grow / 2, ry + grow / 2, color);
      };
      if (!farSide) pass(2, INK);
      pass(0, col);
      // light along the front of the big muscle, shadow down the back of the lean lower leg
      const [ux, uy] = at(0, 0.12), [vx, vy] = at(0, hind ? 0.62 : 0.55);
      limb(c, ux + 0.9, uy, vx + 0.8, vy, 1, 0.8, farSide ? fu.m : fu.l);
      if (!farSide) { const [sx, sy] = at(1, 0.35), [tx, ty] = pts[2]; limb(c, sx - 0.5, sy, tx - 0.4, ty, 0.8, 0.6, fu.d); }
      const [fx, fy] = pts[3];
      ell(c, fx + 0.7, fy + 0.1, 1.6, 0.7, farSide ? fu.d : '#2a2c40');
    };
    drawLeg('farHind', true);
    drawLeg('farFront', true);
    // bushy tail curling up and back
    const wag = run ? [0, 1, 0, -1][phase] : Math.round(Math.sin(f.clock * 4));
    poly(c, [body(-7.6, -12.4), body(-11, -15.4 - wag), body(-13.8, -16 - wag), body(-14.2, -14.2 - wag), body(-11.6, -12.6), body(-8, -10)], fu.m);
    limb(c, ...body(-10.6, -14.4 - wag), ...body(-13.4, -15.2 - wag), 1, 0.8, fu.l);
    // haunch, ribs, deep chest
    ball(c, ...body(-5.2, -11.2), 3.6, 3.5, fu);
    ell(c, ...body(-1.2, -11.8), 4.8, 2.8, fu.m);
    ell(c, ...body(-1.2, -12.8), 4, 1, fu.l);
    ball(c, ...body(3.6, -11.4), 4, 4.3, fu);
    // a ruff of dark fur on the neck and three bone spurs on the back
    poly(c, [body(1.4, -14.2), body(2.4, -16.4), body(3.4, -15), body(4.4, -17), body(5.2, -15), body(6.6, -15.8), body(6, -12), body(2, -12)], fu.d);
    for (const [x, h] of [[-4.4, 1.6], [-2.2, 2.2], [0, 1.8]]) {
      const [bx, by] = body(x, -13.8);
      poly(c, [[bx - 0.9, by + 0.8], [bx + 0.6, by - h], [bx + 1, by + 0.8]], bone.d);
      fill(c, Math.floor(bx + 0.3), Math.floor(by - h + 0.6), bone.l);
    }
    // head held high, long snout, tall ears
    const reach = bite ? Math.sin(k * Math.PI) * 2.2 : leap ? 1 : 0;
    const jaw = bite ? Math.round(Math.sin(k * Math.PI) * 2) : leap ? 1 : 0;
    const [hx, hy] = body(7.4 + reach, -15.2 + (low ? 1.6 : 0));
    poly(c, [body(3.6, -14.6), [hx - 0.6, hy - 2], [hx + 1.6, hy + 0.6], body(6.6, -10.6)], fu.m);
    poly(c, [[hx - 1.2, hy - 1.6], [hx - 1, hy - 5.2], [hx + 0.6, hy - 2]], fu.d);
    poly(c, [[hx + 0.2, hy - 2], [hx + 1.2, hy - 5], [hx + 2, hy - 1.6]], fu.m);
    fill(c, Math.floor(hx + 0.8), Math.floor(hy - 3), '#6b4a64');
    ball(c, hx, hy, 2.6, 2.2, fu);
    poly(c, [[hx + 0.8, hy - 1.2], [hx + 5, hy - 0.4], [hx + 5.2, hy + 0.8], [hx + 1, hy + 1.2]], fu.m);
    limb(c, hx + 1.2, hy - 0.9, hx + 4.4, hy - 0.4, 0.8, 0.8, fu.l);
    fill(c, Math.floor(hx + 5), Math.floor(hy - 0.4), INK);
    poly(c, [[hx + 0.8, hy + 1.2], [hx + 4.4, hy + 1.2 + jaw], [hx + 1.4, hy + 2.4 + jaw * 0.6]], fu.d);
    if (jaw) { limb(c, hx + 1.2, hy + 1.4, hx + 4.4, hy + 1.2 + jaw * 0.6, 1, 1, '#7a2432'); fill(c, Math.floor(hx + 3.6), Math.floor(hy + 1), P.teeth); fill(c, Math.floor(hx + 2.4), Math.floor(hy + 1.6 + jaw * 0.4), P.teeth); }
    fill(c, Math.floor(hx + 0.6), Math.floor(hy - 0.8), '#ffcf5a'); fill(c, Math.floor(hx + 1.4), Math.floor(hy - 0.8), '#ff8a3c');
    drawLeg('nearHind', false);
    drawLeg('nearFront', false);
  }

  function breaker(c, f) {
    const { gait, state, swing } = f;
    const h = P.hide, pl = P.plate;
    const lift = Math.abs(gait) > 0.6 ? -1 : 0;
    const lean = state === 'hurt' ? -1 : state === 'slash' ? 1.5 : 0;
    const stepB = -gait * 2.4, stepF = gait * 2.4;
    // back leg
    limb(c, -3.5, -10, -4 + stepB * 0.5, -5, 4, 3.4, h.d); limb(c, -4 + stepB * 0.5, -5, -3.6 + stepB, -1, 3.4, 3, h.d);
    ell(c, -2.8 + stepB, -1, 2.8, 1.2, pl.d);
    // back arm
    limb(c, -3 + lean, -19 + lift, -5.6 + lean, -13.4 + lift, 3.6, 3.2, h.d); limb(c, -5.6 + lean, -13.4 + lift, -4.6 + lean - gait, -8.8 + lift, 3.2, 3, h.d);
    ell(c, -4.4 + lean - gait, -8.4 + lift, 2.1, 1.9, h.d);
    // torso: broad chest tapering to the hips
    ball(c, -1 + lean, -21 + lift, 5.2, 3.6, h);
    ball(c, 0.6 + lean, -17.2 + lift, 6.4, 5.6, h, { highlight: false });
    ell(c, -1 + lean, -20.6 + lift, 3, 1.2, h.l);
    ball(c, 2 + lean, -12.4 + lift, 4.4, 3.6, P.belly);
    limb(c, -4 + lean, -9.8 + lift, 5.6 + lean, -9.2 + lift, 1.6, 1.6, P.wood.d); // belt
    poly(c, [[-3.6 + lean, -9.4 + lift], [5 + lean, -9 + lift], [4 + lean, -6], [1.6 + lean, -7.2], [0 + lean, -5.6], [-2 + lean, -7.2], [-3.8 + lean, -6.4]], P.wood.m);
    for (const [x, y, t] of [[-4.6, -23.2, 1.6], [-2, -24.4, 2.2], [0.6, -24, 1.6]]) poly(c, [[x - 1.1 + lean, y + 1.4 + lift], [x - 0.4 + lean, y - t + lift], [x + 1.1 + lean, y + 1.4 + lift]], P.bone.m);
    // front leg
    inked.limb(c, 3, -10 + lift, 3.4 + stepF * 0.5, -5, 4, 3.4, h.m, h.d);
    inked.limb(c, 3.4 + stepF * 0.5, -5, 3.8 + stepF, -1.2, 3.4, 3, h.m);
    ell(c, 4.4 + stepF, -1, 2.9, 1.3, pl.m);
    // head above the shoulders: curled horns, under-bite with tusks, ember eyes
    const hx = 5.4 + lean, hy = -23.4 + lift;
    limb(c, hx - 1.6, hy - 2, hx - 3.6, hy - 5.4, 1.8, 1.3, P.bone.d); limb(c, hx - 3.6, hy - 5.4, hx - 2.6, hy - 6.8, 1.3, 0.9, P.bone.m);
    ball(c, hx, hy, 3.2, 2.8, h);
    limb(c, hx + 0.8, hy - 2.4, hx + 2.2, hy - 5.4, 1.7, 1.2, P.bone.m); limb(c, hx + 2.2, hy - 5.4, hx + 3.6, hy - 6, 1.2, 0.9, P.bone.l);
    limb(c, hx + 0.6, hy - 1.2, hx + 3.2, hy - 1, 1, 1, h.d);
    fill(c, Math.floor(hx + 1.2), Math.floor(hy - 0.4), '#ffb04a'); fill(c, Math.floor(hx + 2.6), Math.floor(hy - 0.4), '#ffe08a');
    poly(c, [[hx - 0.6, hy + 1.2], [hx + 3.8, hy + 1], [hx + 3.6, hy + 2.8], [hx, hy + 2.8]], h.d);
    poly(c, [[hx + 2.4, hy + 1.4], [hx + 3.2, hy - 0.4], [hx + 3.6, hy + 1.4]], P.bone.l);
    poly(c, [[hx + 0.4, hy + 1.4], [hx + 1, hy + 0.2], [hx + 1.4, hy + 1.4]], P.bone.l);
    // stone pauldron on the leading shoulder
    ball(c, 4.4 + lean, -19.4 + lift, 3, 2.4, pl);
    fill(c, Math.floor(3.4 + lean), Math.floor(-20.4 + lift), pl.l);
    // front arm swinging a stone maul (angle comes from the strike wind-up)
    const sx = 4.6 + lean, sy = -18 + lift;
    const ex = sx + Math.cos(swing) * 5.4, ey = sy + Math.sin(swing) * 5.4;
    const da = swing + 0.48;
    const mx = ex + Math.cos(da) * 8.4, my = ey + Math.sin(da) * 8.4;
    inked.limb(c, ex - Math.cos(da) * 2, ey - Math.sin(da) * 2, mx, my, 1.5, 1.5, P.wood.m);
    inked.ball(c, mx, my, 3.6, 3.1, P.rock);
    limb(c, mx - Math.cos(da + 1.57) * 3, my - Math.sin(da + 1.57) * 3, mx + Math.cos(da + 1.57) * 3, my + Math.sin(da + 1.57) * 3, 1, 1, P.rope);
    for (const t of [-1, 1]) { const [u, v] = turn(0, t * 3.4, da); fill(c, Math.floor(mx + u), Math.floor(my + v), P.rock.l); }
    inked.limb(c, sx, sy, ex, ey, 3.4, 3, h.m, h.d);
    inked.ball(c, ex, ey, 2, 1.8, h);
  }

  function cultist(c, f) {
    const { state, k, clock } = f;
    const r = P.robe;
    const float = Math.round(Math.sin(clock * 2.4));
    const raised = state === 'bless' || state === 'cast';
    const y0 = -1 + float * 0.5;
    // ragged robe
    poly(c, [[-3, -15], [3.2, -15], [5.2, -5], [6.2, y0 - 0.2], [4, y0 - 1.6], [2.6, y0], [1, y0 - 1.4], [-0.8, y0], [-2.4, y0 - 1.6], [-4.4, y0 - 0.2], [-4.6, -6]], r.m);
    poly(c, [[-3, -15], [-1, -15], [-2.6, y0 - 1], [-4.4, y0 - 0.2], [-4.6, -6]], r.l);
    poly(c, [[2.4, -14], [3.2, -15], [5.2, -5], [6.2, y0 - 0.2], [4, y0 - 1.6]], r.d);
    for (const [x, w] of [[-4.2, 2.2], [-1.4, 2.4], [1.8, 2.2], [4.6, 2]]) limb(c, x, y0 - 0.9, x + w * 0.5, y0 - 0.9, 0.8, 0.8, P.mask.d);
    limb(c, 0.6, -14, 1, y0 - 1, 1.6, 1.8, P.sash.m); // stole
    limb(c, -3.6, -9.6, 4.6, -9.2, 1.1, 1.1, P.sash.d); // cord belt
    for (const [x, len] of [[-2.6, 3], [3.2, 2.4]]) { limb(c, x, -9, x - 0.2, -9 + len, 0.7, 0.7, P.mask.d); fill(c, Math.floor(x - 0.4), Math.floor(-9 + len), P.curse); }
    // hood with a horned skull mask
    ball(c, 0.4, -17.2, 4.2, 3.8, r);
    poly(c, [[-2.4, -19.6], [-1.2, -24.4], [1.4, -20.4]], r.m);
    limb(c, 1.4, -19.2, -1.6, -22.4, 1.4, 1, P.mask.m); limb(c, -1.6, -22.4, -3.2, -21.6, 1, 0.8, P.mask.l);
    limb(c, 3.8, -19.2, 6, -22, 1.4, 1, P.mask.m); limb(c, 6, -22, 7.2, -21, 1, 0.8, P.mask.l);
    ball(c, 2.9, -16.6, 2.4, 2.6, P.mask);
    limb(c, 3.4, -14.6, 5, -14.4, 1, 1, P.mask.d);
    fill(c, 2, -17, '#120e16'); fill(c, 4, -17, '#120e16');
    const glow = Math.floor(clock * 5) % 4 ? P.curse : P.curseCore;
    fill(c, 2, -17, glow); fill(c, 4, -17, glow);
    // sleeve and staff
    const lift = raised ? -3 - Math.round(Math.sin(k * Math.PI) * 2) : 0;
    const hx = 5.6, hy = -10 + lift;
    inked.limb(c, 2, -13, hx - 0.6, hy, 2.4, 2, r.m, r.d);
    inked.limb(c, hx + 0.6, -0.5 + lift, hx + 0.4, -19.5 + lift, 1.1, 1.1, P.wood.m);
    limb(c, hx - 0.8, -19.6 + lift, hx + 1.8, -19.6 + lift, 0.9, 0.9, P.bone.m);
    for (const dx of [-1, 2]) limb(c, hx + dx * 0.9, -19.6 + lift, hx + dx * 0.4 + 0.3, -23.4 + lift, 0.8, 0.8, P.bone.d);
    ell(c, hx + 0.5, -21.4 + lift, raised ? 1.6 : 1.2, raised ? 1.9 : 1.5, P.curse);
    fill(c, Math.floor(hx + 0.4), Math.floor(-21.6 + lift), P.curseCore);
    ell(c, hx - 0.4, hy + 0.2, 1, 1, '#5d6e57');
  }

  function seeder(c, f) {
    const { phase, walking, state, k, clock } = f;
    const rooting = state === 'charge';
    const lunge = state === 'slash' ? Math.sin(k * Math.PI) * 1.6 : 0;
    const sink = rooting ? 1 : 0;
    const bob = walking ? [0, -0.8, 0, -0.8][phase] : 0;
    // four stubby root legs
    for (const [i, x] of [-4.4, -1.6, 1.8, 4.4].entries()) {
      const up = walking && phase % 2 === i % 2;
      const front = i % 2 === 1;
      const fx = x * (rooting ? 1.35 : 1.1) + (walking ? (up ? 0.8 : -0.4) : 0);
      (front ? inked.limb : limb)(c, x + lunge * 0.5, -3.8 + sink + bob, fx + lunge * 0.5, -0.7 - (up ? 0.8 : 0), 2.2, 1.6, front ? P.root.m : P.root.d);
      if (rooting) { limb(c, fx, -0.6, fx - 1.2, 0.4, 0.8, 0.6, P.root.d); limb(c, fx, -0.6, fx + 1.2, 0.4, 0.8, 0.6, P.root.d); }
    }
    const cx = lunge, cy = -7 + sink + bob;
    // fleshy body with a wide toothy mouth
    ball(c, cx + 1, cy, 6.2, 4.2, P.under);
    ell(c, cx + 3.6, cy + 1.4, 2.6, 1.4, '#2a1720');
    limb(c, cx + 1.4, cy + 1.8, cx + 6.2, cy + 1.2, 1.4, 1.2, '#2a1720');
    for (const x of [1.8, 3.2, 4.6, 5.8]) fill(c, Math.floor(cx + x), Math.floor(cy + 0.8 + (x > 4 ? 0 : 0.4)), P.teeth);
    // a spotted fungal cap draped over the back, pulsing while it roots
    const pulse = rooting ? Math.floor(clock * 6) % 2 : 0;
    ball(c, cx - 2.2, cy - 4.4, 6 + pulse * 0.4, 4.4 + pulse * 0.3, P.cap);
    limb(c, cx - 7.6, cy - 2, cx + 3, cy - 2.6, 1.2, 1.2, P.cap.d);
    for (const [x, y, r] of [[-5, -6.2, 1.3], [-1.8, -7.4, 1.5], [1.4, -5.6, 1.1], [-3.4, -4.2, 0.9], [-7, -4, 0.8]]) {
      ell(c, cx + x, cy + y, r, r * 0.85, P.spot);
      if (r > 1.2) fill(c, Math.floor(cx + x - 0.4), Math.floor(cy + y - 0.5), P.sporeGlow);
    }
    // glowing eyes peeking from under the cap
    ell(c, cx + 4.2, cy - 1.4, 1.2, 1.1, '#1e1419'); ell(c, cx + 6.4, cy - 1, 1.1, 1, '#1e1419');
    fill(c, Math.floor(cx + 4.2), Math.floor(cy - 1.6), P.sporeGlow); fill(c, Math.floor(cx + 6.2), Math.floor(cy - 1.2), P.sporeGlow);
  }

  function whelp(c, f) {
    const { phase, walking, state, k } = f;
    const hop = walking ? [0, -1.4, -0.6, 0][phase] : 0;
    const lunge = state === 'slash' ? Math.sin(k * Math.PI) * 1.4 : 0;
    const step = walking ? [1, 0, -1, 0][phase] : 0;
    limb(c, -1 + step * -0.6, -2.6 + hop, -1.2 - step * 0.6, -0.6 + Math.min(0, hop + 0.6), 1.3, 1.1, P.stem.d);
    inked.limb(c, 1 + step * 0.6, -2.6 + hop, 1.4 + step * 0.6, -0.6 + Math.min(0, hop + 0.6), 1.3, 1.1, P.stem.m);
    ball(c, 0.2 + lunge, -4.2 + hop, 2.5, 2.4, P.stem);
    fill(c, Math.floor(1 + lunge), Math.floor(-4.6 + hop), '#2a1e22'); fill(c, Math.floor(2.4 + lunge), Math.floor(-4.6 + hop), '#2a1e22');
    fill(c, Math.floor(1.6 + lunge), Math.floor(-3.4 + hop), '#6b4a4a');
    ball(c, 0 + lunge, -7.6 + hop, 4.4, 2.7, P.cap);
    limb(c, -4 + lunge, -6.2 + hop, 4.2 + lunge, -6.2 + hop, 0.9, 0.9, P.cap.d);
    for (const [x, y] of [[-2, -8.6], [1.4, -9], [2.8, -7.6]]) fill(c, Math.floor(x + lunge), Math.floor(y + hop), P.spot);
    limb(c, 0 + lunge, -10 + hop, 0.6 + lunge, -11.6 + hop, 0.8, 0.8, '#5b8a39');
    ell(c, 1.8 + lunge, -12 + hop, 1.3, 0.7, '#93c75a');
  }

  function ashThrower(c, f) {
    const { gait, state, k, clock } = f;
    const b = P.bone, rg = P.rag;
    const bob = Math.abs(gait) > 0.6 ? -1 : 0;
    const throwing = state === 'cast';
    const footB = -1.6 * gait, footF = 1.8 * gait;
    limb(c, -1, -7, -1.4 + footB * 0.5, -3.6, 1.2, 1, b.d); limb(c, -1.4 + footB * 0.5, -3.6, -1 + footB, -0.8, 1, 1, b.d);
    ell(c, -0.4 + footB, -0.6, 1.4, 0.6, b.d);
    // ragged hooded mantle
    poly(c, [[-3.4, -15 + bob], [2.2, -16 + bob], [3.2, -12 + bob], [1, -8 + bob], [-0.6, -6], [-1.8, -7.4], [-3, -5.6], [-4.2, -7.6], [-5, -6.4], [-4.8, -11 + bob]], rg.m);
    limb(c, -3.2, -14 + bob, -4.4, -8 + bob, 1, 1, rg.l);
    // ribcage and spine
    ball(c, 0.6, -10.4 + bob, 2.6, 2.6, b, { highlight: false });
    for (let y = -11.6; y <= -9; y += 1.3) limb(c, -1.2, y + bob, 2.6, y + bob, 0.6, 0.6, '#3a3238');
    limb(c, 0.2, -8 + bob, 0.4, -6.6, 1, 1, b.d);
    ell(c, 0.4, -6.4, 1.8, 0.9, b.m);
    inked.limb(c, 1.2, -7, 1.4 + footF * 0.5, -3.6, 1.2, 1, b.m); inked.limb(c, 1.4 + footF * 0.5, -3.6, 1.6 + footF, -0.8, 1, 1, b.m);
    ell(c, 2.2 + footF, -0.6, 1.5, 0.6, b.d);
    // skull under the hood
    poly(c, [[-2.8, -16.6 + bob], [1.6, -18.6 + bob], [4, -16.4 + bob], [3.2, -13.6 + bob], [-2.4, -12.8 + bob]], rg.d);
    ball(c, 1.8, -14.8 + bob, 2.6, 2.3, b);
    fill(c, 1, Math.floor(-15.4 + bob), '#140e12'); fill(c, 3, Math.floor(-15.4 + bob), '#140e12');
    const flick = Math.floor(clock * 8) % 3 ? P.ember : '#ffe08a';
    fill(c, 1, Math.floor(-15.4 + bob), flick); fill(c, 3, Math.floor(-15.4 + bob), flick);
    limb(c, 1.4, -12.8 + bob, 3.8, -12.8 + bob, 0.9, 0.9, '#3a3238'); fill(c, 2, Math.floor(-13.2 + bob), b.l); fill(c, 3, Math.floor(-13.2 + bob), b.l);
    // throwing arm and smoking urn
    const angle = throwing ? [-2.6, -2.2, -1, 0.1][Math.min(3, Math.floor(k * 4))] : 0.8;
    const sx = 2, sy = -11.6 + bob;
    const hx = sx + Math.cos(angle) * 3.8, hy = sy + Math.sin(angle) * 3.8;
    const released = throwing && k > 0.7;
    if (!released) {
      inked.ball(c, hx + 0.6, hy - 1.2, 1.8, 1.7, P.urn);
      fill(c, Math.floor(hx + 0.4), Math.floor(hy - 3), P.ember);
    }
    inked.limb(c, sx, sy, hx, hy, 1.1, 1, b.m);
  }

  function coffinBearer(c, f) {
    const { gait, state, k, carrying } = f;
    const s = P.ghoul, g = P.grave;
    const bob = Math.abs(gait) > 0.6 ? -1 : 0;
    const footB = -2 * gait, footF = 2 * gait;
    const planting = state === 'build';
    limb(c, -2.4, -8, -3 + footB * 0.5, -4.2, 2.6, 2.2, s.d); limb(c, -3 + footB * 0.5, -4.2, -2.4 + footB, -0.8, 2.2, 1.8, s.d);
    ell(c, -1.6 + footB, -0.7, 2, 0.8, g.d);
    // coffin strapped to the back
    if (carrying) {
      const tilt = planting ? -0.1 + k * 0.4 : -0.42;
      const cx = -6 + (planting ? k * 1.5 : 0), cy = -18 + bob + (planting ? k * 3 : 0);
      const shape = [[-2.6, -9], [2.6, -9], [3.8, -5], [3, 9], [-3, 9], [-3.8, -5]].map(([x, y]) => { const [u, v] = turn(x, y, tilt); return [cx + u, cy + v]; });
      poly(c, shape, P.coffin.m);
      poly(c, shape.slice(0, 3).concat([[cx, cy]]), P.coffin.l);
      const line = (x1, y1, x2, y2, col, w = 1) => { const [a, b2] = turn(x1, y1, tilt), [c2, d] = turn(x2, y2, tilt); limb(c, cx + a, cy + b2, cx + c2, cy + d, w, w, col); };
      line(0, -6, 0, 3, '#e3cf9f'); line(-2, -3.2, 2, -3.2, '#e3cf9f');
      line(-3.6, -7.2, 3.6, -7.2, P.iron.l); line(-3.2, 6.4, 3.2, 6.4, P.iron.l);
    }
    // hunched torso and rags
    ball(c, -0.6, -15 + bob, 6, 5, s);
    ball(c, 0.8, -10.8 + bob, 4.6, 3.6, g, { highlight: false });
    poly(c, [[-4, -9 + bob], [4.6, -9 + bob], [4, -5.6], [2.4, -6.8], [0.8, -5], [-0.8, -6.6], [-2.6, -5.2], [-4.2, -6.4]], g.m);
    if (carrying) { limb(c, -3.6, -19 + bob, 3.6, -11 + bob, 1.2, 1.2, P.iron.d); limb(c, -4.6, -12 + bob, 3, -17.6 + bob, 1, 1, P.iron.m); }
    inked.limb(c, 1.6, -8, 2 + footF * 0.5, -4.2, 2.6, 2.2, s.m, s.d); inked.limb(c, 2 + footF * 0.5, -4.2, 2.4 + footF, -0.8, 2.2, 1.8, s.m);
    ell(c, 3.2 + footF, -0.7, 2.1, 0.8, g.d);
    // head hanging low and forward, stringy hair
    const hx = 4.6, hy = -14.6 + bob;
    ball(c, hx, hy, 2.8, 2.5, s);
    for (const x of [-1.6, -0.4, 0.8]) limb(c, hx + x, hy - 2, hx + x - 0.6, hy + 1.4, 0.8, 0.6, '#2c2a2a');
    fill(c, Math.floor(hx + 1.2), Math.floor(hy - 0.2), '#ffb36b'); fill(c, Math.floor(hx + 2.4), Math.floor(hy - 0.2), '#ffb36b');
    limb(c, hx + 0.6, hy + 1.6, hx + 2.6, hy + 1.4, 0.8, 0.8, P.mouth);
    // long arm, claws dragging low (swipes on attack)
    const swing = state === 'slash' ? [-2, -1.2, 0, 0.8][Math.min(3, Math.floor(k * 4))] : 1.15 - gait * 0.1;
    const sx = 2.6, sy = -15 + bob;
    const ex = sx + Math.cos(swing) * 4.6, ey = sy + Math.sin(swing) * 4.6;
    const wx = ex + Math.cos(swing + 0.4) * 4.4, wy = ey + Math.sin(swing + 0.4) * 4.4;
    inked.limb(c, sx, sy, ex, ey, 2.6, 2.2, s.m, s.d);
    inked.limb(c, ex, ey, wx, wy, 2.2, 1.8, s.m);
    for (const d of [-0.6, 0, 0.6]) { const a = swing + 0.4 + d; fill(c, Math.floor(wx + Math.cos(a) * 1.8), Math.floor(wy + Math.sin(a) * 1.8), P.bone.l); }
  }

  // --- monster dispatcher ------------------------------------------------------------
  const MONSTERS = {
    grunt: { paint: grunt, w: 30, h: 30, ax: 14, ay: 26, height: 42 },
    scout: { paint: hound, w: 40, h: 28, ax: 18, ay: 24, height: 38 },
    breaker: { paint: breaker, w: 52, h: 44, ax: 22, ay: 40, height: 62 },
    priest: { paint: cultist, w: 26, h: 32, ax: 11, ay: 28, height: 50 },
    seeder: { paint: seeder, w: 26, h: 24, ax: 12, ay: 21, height: 40 },
    whelp: { paint: whelp, w: 16, h: 18, ax: 8, ay: 15, height: 28 },
    ash: { paint: ashThrower, w: 26, h: 28, ax: 12, ay: 24, height: 40 },
    coffin: { paint: coffinBearer, w: 34, h: 36, ax: 17, ay: 32, height: 54 }
  };

  function badge(c, p, entity, height) {
    if (entity.threatTier) {
      const top = p.y - height - 5;
      rect(c, p.x - 5, top - 1, 10, 4, INK);
      rect(c, p.x - 4, top, 8, 2, entity.threatTier === 2 ? '#f5c88a' : '#c67d77');
    }
    if (entity.maxHp && entity.hp < entity.maxHp) {
      rect(c, p.x - 16, p.y - height - 12, 32, 5, INK);
      rect(c, p.x - 15, p.y - height - 11, 30, 3, '#4a2630');
      rect(c, p.x - 15, p.y - height - 11, 30 * clamp01(entity.hp / entity.maxHp), 3, '#dc726b');
    }
  }

  function monster(c, p, entity, clock, state, step, progress) {
    if (entity.kind === 'wanderer') return root.LastStandRealmArt.wanderer(c, p, entity, clock, state, step, progress);
    const spec = MONSTERS[entity.kind];
    if (!spec) return false;
    const walking = state === 'walk' || (!!entity.walking && state !== 'hurt');
    const phase = Math.floor((entity.stride || 0) * 0.42) % 4;
    const gait = walking ? [0, 1, 0, -1][phase] : 0;
    const k = Math.min(3, Math.floor(progress * 4)) / 3 + 0.01;
    let swing = 0;
    if (entity.kind === 'breaker') {
      const rules = root.LastStandThreats?.BREAKER;
      const warmup = rules && entity.clubStrike ? 1 - entity.clubStrike.left / rules.strikeWindup :
        rules && entity.wallCharge ? entity.wallCharge / rules.wallWindup : progress;
      swing = state === 'charge' ? -0.75 - clamp01(warmup) * 1.9 : state === 'slash' ? -2.65 + Math.min(1, progress * 2.1) * 3.1 : 0.45;
      swing = Math.round(swing * 4) / 4;
    }
    const idle = Math.floor(clock * 2.2) % 2;
    const live = entity.kind === 'priest' || entity.kind === 'ash';
    const carrying = entity.kind !== 'coffin' || !(entity.cover?.hp > 0);
    const tier = entity.kind === 'grunt' ? Math.min(2, entity.threatTier || 0) : 0;
    const f = { phase, gait, walking, state, k, swing, carrying, tier, clock: live ? Math.floor(clock * 6) / 6 : idle * 0.5 };
    const key = entity.kind + tier + '|' + state + '|' + (walking ? phase : 'i' + idle) + '|' + Math.round(k * 3) + '|' + swing + '|' + carrying +
      (live ? '|' + Math.floor(clock * 6) % 24 : '');
    const entry = bitmap(key, spec.w, spec.h, spec.ax, spec.ay, ctx => spec.paint(ctx, f));
    c.save();
    // flip only on a clear left or right heading, so a monster walking up or down does not flicker
    const heading = Math.cos(entity.angle || 0);
    if (entity.faceLeft === undefined || Math.abs(heading) > 0.3) entity.faceLeft = heading < 0;
    // a strike lunges a step toward the target and ducks; a hit knocks the body back
    const lunge = state === 'slash' ? Math.round(Math.sin(Math.min(1, progress * 1.6) * Math.PI) * 4) :
      state === 'charge' ? -1 : state === 'hurt' ? -Math.round((1 - progress) * 2) : 0;
    const dip = state === 'slash' && progress < 0.6 ? 1 : 0;
    c.translate(Math.round(p.x) + (entity.faceLeft ? -lunge : lunge), Math.round(p.y) + dip);
    if (entity.faceLeft) c.scale(-1, 1);
    c.scale(CELL, CELL);
    stamp(c, entry);
    if (state === 'hurt') {
      const alpha = c.globalAlpha;
      c.globalAlpha = alpha * 0.5; c.globalCompositeOperation = 'lighter';
      stamp(c, entry);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = alpha;
    }
    // live sparks: spores, embers, curse motes
    if (entity.kind === 'seeder' && (state === 'charge' || Math.floor(clock * 3) % 5 === 0)) {
      for (let i = 0; i < 3; i++) { const t = (clock * 1.4 + i / 3) % 1; rect(c, -4 + i * 4 + Math.sin(t * 6 + i) * 1.5, -16 - t * 8, 1, 1, t < 0.7 ? P.sporeGlow : '#f8f5ac80'); }
    }
    if (entity.kind === 'priest' && (state === 'bless' || state === 'cast')) {
      for (let i = 0; i < 5; i++) { const t = (clock * 2 + i / 5) % 1; rect(c, 6 + Math.cos(i * 1.3 + clock * 3) * 4 * t, -24 - t * 6, 1, 1, i % 2 ? P.curse : P.curseCore); }
    }
    if (entity.kind === 'ash') {
      const t = (clock * 1.6) % 1;
      rect(c, 3 + Math.sin(clock * 5) * 0.8, -15 - t * 5, 1, 1, t < 0.5 ? '#8a8088a0' : '#8a808850');
    }
    c.restore();
    badge(c, p, entity, spec.height);
    return true;
  }

  function monsterHeight(kind) { return MONSTERS[kind]?.height || 40; }

  Object.assign(art, { monster, monsterHeight, creatureKit: { ell, poly, limb, ball, inked, bitmap, stamp, joint, turn, R, INK } });
})(globalThis);
