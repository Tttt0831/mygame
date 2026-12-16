(function (root) {
  'use strict';

  const { PARTS, WORKSHOPS, RIDING, SPELLS, CRYSTAL_PICKUP_RADIUS, CRYSTAL_PICKUP_FLIGHT, CRYSTAL_PICKUP_FLASH, COIN_SETTLE,
    residentMaxHp, residentName, residentIdentity } = root.LongNightRules;
  const { GOLD, TEXT, CAMP_NAMES, PART_ICONS } = root.LongNightTheme;
  const threats = root.LastStandThreats;
  const { COLS, SIZE, index, cell, center, clamp, distance } = root.LastStandMap;
  const { plane, line, project } = root.LastStandArena;
  const art = root.LastStandRealmArt;
  const groundStyles = new WeakMap();
  const wetFootsteps = new WeakMap();
  const CORRUPTED = { biome: 4, fill: '#53546c' };
  const reducedMotion = root.matchMedia?.('(prefers-reduced-motion: reduce)');

  function pathAt(game, point) {
    return Number(Math.abs(point.x - game.camp.x) < 22) + 2 * Number(Math.abs(point.y - game.camp.y) < 22);
  }

  function circle(game, point, radius, edge, fill = null, inner = 0) {
    const c = game.ctx;
    c.strokeStyle = edge; c.lineWidth = 1.35; c.beginPath();
    for (const ring of inner ? [radius, inner] : [radius]) {
      for (let i = 0; i < 40; i++) {
        const a = i * Math.PI / 20;
        const p = game.screen({ x: point.x + Math.cos(a) * ring, y: point.y + Math.sin(a) * ring });
        if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
      }
      c.closePath();
    }
    if (fill) { c.fillStyle = fill; c.fill('evenodd'); }
    c.stroke();
  }

  function raidZone(game, zone, impact) {
    if (!game.exploration.has(zone) && !(zone.end && game.exploration.has(zone.end))) return;
    const edge = impact ? '#ffc18e' : '#f19b83', fill = impact ? '#f17c6470' : '#d75c524f';
    if (!zone.end) return circle(game, zone, zone.size, edge, fill, zone.inner);
    const c = game.ctx, a = game.screen(zone), b = game.screen(zone.end);
    c.save();
    c.lineCap = 'round';
    const width = zone.size * 1.62;
    line(c, a, b, edge + '8c', width + 2);
    line(c, a, b, fill, width);
    c.restore();
  }

  function spellPoint(game, zone, angle, radius, height = 0) {
    return game.screen({ x: zone.x + Math.cos(angle) * radius, y: zone.y + Math.sin(angle) * radius }, height);
  }

  function spellSquare(game, zone, half, edge, fill) {
    const at = game.local(zone);
    plane(game.ctx, at.x - half, at.y - half, half * 2, half * 2, 0, fill, edge);
  }

  function spellGround(game, zone, spell) {
    const c = game.ctx;
    if (zone.key === 'KeyE') {
      circle(game, zone, spell.radius, '#9adbd69c', '#57a99f16');
      return;
    }
    if (zone.key === 'groundFire') {
      const half = spell.half;
      spellSquare(game, zone, half, '#ffab74c9', '#a74e3459');
      for (let i = 0; i < 24; i++) {
        const x = ((i * 37 % 97) / 48 - 1) * (half - 7);
        const y = ((i * 61 % 97) / 48 - 1) * (half - 7);
        const height = reducedMotion?.matches ? i % 7 : (Math.floor(game.clock * 16) + i * 7) % 14;
        const p = game.screen({ x: zone.x + x, y: zone.y + y }, height);
        art.rect(c, p.x - 3, p.y - 1, 6, 5 + i % 4, '#c85e45');
        art.rect(c, p.x - 1, p.y - 3, 3, 5, i % 3 ? '#f29758' : '#ffd38d');
      }
      return;
    }
    if (zone.key === 'blessing' || zone.key === 'starSeal') {
      c.save();
      c.globalAlpha = clamp(zone.time / 0.55, 0, 1);
      const edge = SPELLS[zone.key].color;
      circle(game, zone, spell.radius, edge, edge + '30');
      for (let i = 0; i < 8; i++) {
        const p = spellPoint(game, zone, i * Math.PI / 4, spell.radius * 0.87, 4);
        art.rect(c, p.x - 4, p.y, 9, 2, edge);
        art.rect(c, p.x, p.y - 3, 2, 8, edge);
      }
      c.restore();
      return;
    }
    c.save();
    if (zone.flashed) {
      const light = clamp(zone.time / SPELLS.KeyQ.afterglow, 0, 1);
      c.globalAlpha = light;
      circle(game, zone, spell.radius, '#f4c183b3', light > 0.66 ? '#ffd18152' : '#d08f4826');
      const wave = 1 - light ** 2;
      circle(game, zone, spell.innerRadius * 0.4 + (spell.radius - spell.innerRadius * 0.4) * wave, '#ffe2a7');
    } else {
      const charge = clamp(1 - zone.time / spell.duration, 0, 1);
      circle(game, zone, spell.radius, '#efc07dcd', '#ce902921');
      circle(game, zone, spell.innerRadius, '#ffd88bbc', '#f2ac4739');
      c.globalAlpha = 0.48 + charge * 0.42;
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const reach = spell.radius * (0.92 - charge * 0.34);
        const a = spellPoint(game, zone, angle, reach), b = spellPoint(game, zone, angle, reach - 9);
        line(c, a, b, '#ffe5a7', 2);
      }
    }
    c.restore();
  }

  function trace(c, points, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(points[0].x, points[0].y);
    for (const p of points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
  }

  function drawLightning(game, zone, spell) {
    if (!zone.flashed) return;
    const c = game.ctx, p = game.screen(zone);
    const light = clamp(zone.time / SPELLS.KeyQ.afterglow, 0, 1);
    const age = 1 - light, flip = Math.floor(zone.x / SIZE + zone.y / SIZE) % 2 ? 1 : -1;
    const height = 150 + (zone.rank || 1) * 16;
    const bolt = [[18, height], [-12, height * 0.68], [9, height * 0.49], [-17, height * 0.23], [0, 0]]
      .map(([x, y]) => ({ x: p.x + x * flip, y: p.y - y }));
    c.save();
    c.lineJoin = 'miter';
    c.globalAlpha = Math.min(1, light * 2.5);
    if (age < 0.48) {
      trace(c, bolt, '#e4a24870', 13);
      trace(c, bolt, '#ffd58f', 6);
      trace(c, bolt, '#fff8db', 2.6);
      for (const [joint, sign] of [[1, -1], [2, 1]]) {
        const b = bolt[joint];
        trace(c, [b, { x: b.x + sign * 19 * flip, y: b.y + 16 },
          { x: b.x + sign * 32 * flip, y: b.y + 41 }], '#ffc874', 2);
      }
    }
    c.globalAlpha = light;
    const count = reducedMotion?.matches ? 6 : 14;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399, radius = (0.38 + (i % 5) * 0.13) * spell.radius * (0.18 + age * 0.82);
      const spark = spellPoint(game, zone, angle, radius, Math.sin(age * Math.PI) * (9 + i % 4 * 7));
      art.rect(c, spark.x - 1, spark.y - 1, 2 + i % 3, 2, i % 3 ? '#ffc782' : '#fff6c9');
    }
    c.restore();
  }

  function drawWhirlwind(game, zone, spell) {
    const c = game.ctx;
    const elapsed = Math.max(0, spell.duration - zone.time);
    const rise = clamp(elapsed / 0.32, 0, 1), close = clamp(zone.time / 0.48, 0, 1);
    const quiet = reducedMotion?.matches;
    const spin = elapsed * (quiet ? 1.6 : 5.4);
    c.save();
    c.globalAlpha = (0.18 + rise * 0.65) * close;
    c.lineCap = 'round';
    for (let band = 0; band < 3; band++) {
      const points = [];
      for (let step = 0; step <= 20; step++) {
        const t = step / 20, angle = spin + band * 2.094 + t * 3.6;
        const radius = spell.radius * (0.86 - t * 0.55) * (0.7 + close * 0.3);
        const height = (4 + t * (40 + (zone.rank || 1) * 5)) * rise * close;
        points.push(spellPoint(game, zone, angle, radius, height));
      }
      trace(c, points, '#4d9d9d65', 4.5);
      trace(c, points.slice(4, 17), band === 1 ? '#8ad9cd' : '#b4edde', 1.7);
    }
    const count = quiet ? 7 : 18;
    for (let i = 0; i < count; i++) {
      const t = (elapsed * (quiet ? 0.44 : 0.86) + i * 0.37) % 1;
      const angle = spin * 0.72 + i * 2.399 + t * 2.9;
      const radius = spell.radius * (0.89 - t * 0.79) * (0.7 + close * 0.3);
      const p = spellPoint(game, zone, angle, radius, (3 + (i % 5) * 6 + t * 25) * rise * close);
      art.rect(c, p.x, p.y, i % 3 === 0 ? 4 : 2, 2, i % 2 ? '#d7eee2' : '#81c7b7');
    }
    c.restore();
  }

  // ---- coins (2026-12-14, second pass): small round pixel coins that glow, flip, bounce and glitter ----
  // shape of a face-on coin in 2-px rows, top to bottom, with the shade of each row
  const COIN_ROWS = [[3, '#fff7c8'], [5, '#ffe066'], [6, '#ffcf3a'], [6, '#ffc02a'], [5, '#f0a01e'], [3, '#c27412']];
  const coinRand = (seed, k) => { const v = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const coinSeed = item => item.seed ?? (item.x * 0.37 + item.y * 0.71);
  const coinCount = amount => clamp(Math.round(amount) || 1, 1, 8);

  // a soft additive halo, so coins read as light even in daylight
  function coinGlow(c, x, y, radius, strength) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(x, y, 0, x, y, radius);
    halo.addColorStop(0, 'rgba(255,214,96,' + (0.5 * strength) + ')');
    halo.addColorStop(0.45, 'rgba(255,170,40,' + (0.18 * strength) + ')');
    halo.addColorStop(1, 'rgba(255,150,30,0)');
    c.fillStyle = halo;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    c.restore();
  }

  // a four-point twinkle
  function coinSparkle(c, x, y, size, color = '#fffbe6') {
    const s = Math.max(1, Math.round(size));
    art.rect(c, Math.round(x) - 1, Math.round(y) - 1, 2, 2, '#ffffff');
    art.rect(c, Math.round(x) - s, Math.round(y), s * 2, 1, color);
    art.rect(c, Math.round(x), Math.round(y) - s, 1, s * 2, color);
  }

  // one coin centred on (x, y); `spin` flips it edge-on and back
  function coinSprite(c, x, y, spin = 0, unit = 2, glow = 1) {
    if (glow) coinGlow(c, x, y, 9 * unit, glow);
    const face = Math.abs(Math.cos(spin)), top = Math.round(y - COIN_ROWS.length * unit / 2);
    COIN_ROWS.forEach(([width, color], row) => {
      const w = Math.max(1, Math.round(width * face));
      const left = Math.round(x - w * unit / 2);
      art.rect(c, left, top + row * unit, w * unit, unit, face < 0.3 ? '#fff3b0' : color);
      if (face > 0.55 && row > 0 && row < 3) art.rect(c, left, top + row * unit, unit, unit, '#fffbe6');
    });
  }

  // where coin i of a spill is `time` seconds after the kill: thrown up and out, two bounces, then still
  function coinFlight(seed, i, time) {
    const a = seed + i * 2.39996 + coinRand(seed, i) * 0.8, speed = 38 + coinRand(seed, i + 9) * 46;
    let x = 0, y = 0, z = 14, vx = Math.cos(a) * speed, vy = Math.sin(a) * speed * 0.45;
    let vz = 200 + coinRand(seed, i + 17) * 80, bounces = 0, rest = false;
    for (let s = 0; s < time && !rest; s += 1 / 60) {
      vz -= 900 / 60; x += vx / 60; y += vy / 60; z += vz / 60;
      if (z > 0) continue;
      z = 0;
      if (vz > -70 || bounces >= 2) rest = true;
      else { vz = -vz * 0.42; vx *= 0.55; vy *= 0.55; bounces++; }
    }
    return { x, y, z, rest };
  }

  // a coin lying where it landed: a pool of light, a slow shimmer and now and then a twinkle
  function groundCoin(game, c, ground, seed, i, dx, dy) {
    const x = ground.x + dx, y = ground.y + dy;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.5;
    art.ellipse(c, x, y + 1, 9, 3, '#ffcc5a40');
    c.restore();
    coinSprite(c, x, y - 6, 0.25 + Math.sin(game.clock * 2.2 + i * 1.7 + seed) * 0.3, 2, 0.8);
    const phase = (game.clock * 0.8 + coinRand(seed, i + 31) * 3) % 3;
    if (phase < 0.32) coinSparkle(c, x + 3, y - 10, 1 + Math.sin(phase / 0.32 * Math.PI) * 5);
  }

  // rest spots of a spill, cached per pile
  const coinSpots = new WeakMap();
  function restSpots(item) {
    let spots = coinSpots.get(item);
    if (!spots) {
      const seed = coinSeed(item);
      spots = Array.from({ length: coinCount(item.amount) }, (_, i) => coinFlight(seed, i, 2));
      coinSpots.set(item, spots);
    }
    return spots;
  }

  // crystals and coins drawn in by the king. Crystals: a trail, a ring and the amount.
  // Coins hop in one after another and the king glints; no numbers.
  function drawCrystalPickups(game) {
    const c = game.ctx, king = game.screen(game.player, game.hasMount ? 53 : 28);
    let count = 0, flash = 0, gleam = 0;
    for (const pickup of game.crystalPickups) {
      if (pickup.kind === 'coins') {
        const spots = restSpots(pickup), ground = game.screen(pickup), n = spots.length;
        const each = 0.26, gap = n > 1 ? (CRYSTAL_PICKUP_FLIGHT - each) / (n - 1) : 0;
        spots.forEach((spot, i) => {
          const k = (pickup.age - i * gap) / each;
          if (k >= 1) { gleam = Math.max(gleam, 1 - (k - 1) * each / CRYSTAL_PICKUP_FLASH); return; }
          const start = { x: ground.x + spot.x, y: ground.y + spot.y - 6 };
          if (k <= 0) return coinSprite(c, start.x, start.y, 0.25, 2, 0.8);
          const pull = k ** 1.6, x = start.x + (king.x - start.x) * pull, y = start.y + (king.y - start.y) * pull - 34 * Math.sin(k * Math.PI);
          coinSprite(c, x, y, game.clock * 16 + i, 2, 1);
          if (k > 0.15) art.rect(c, Math.round(x - (king.x - start.x) * 0.06), Math.round(y + 5), 2, 2, '#fff3b0');
        });
        continue;
      }
      if (pickup.age >= CRYSTAL_PICKUP_FLIGHT) {
        count += pickup.amount;
        flash = Math.max(flash, 1 - (pickup.age - CRYSTAL_PICKUP_FLIGHT) / CRYSTAL_PICKUP_FLASH);
        continue;
      }
      const start = game.screen(pickup, 25);
      function trail(t) {
        const pull = t ** 1.5;
        return { x: start.x + (king.x - start.x) * pull,
          y: start.y + (king.y - start.y) * pull - 24 * Math.sin(t * Math.PI) };
      }
      const t = pickup.age / CRYSTAL_PICKUP_FLIGHT, head = trail(t);
      line(c, trail(Math.max(0, t - 0.17)), head, '#b487eea0', 2.2);
      art.rect(c, head.x - 4, head.y - 2, 8, 4, '#b887ef');
      art.rect(c, head.x - 2, head.y - 5, 4, 10, '#d3a4fc');
      art.rect(c, head.x - 1, head.y - 2, 2, 4, '#fff1ff');
    }
    if (gleam > 0) {
      // the coins land in the king's purse: a warm pulse and a few twinkles, no text
      coinGlow(c, king.x, king.y + 4, 22 + (1 - gleam) * 10, gleam);
      for (const [dx, dy] of [[-12, -8], [11, -12], [14, 4], [-9, 8]]) {
        coinSparkle(c, king.x + dx * (1.4 - gleam * 0.4), king.y + dy * (1.4 - gleam * 0.4), 1 + gleam * 4);
      }
    }
    if (!count) return;
    c.save();
    c.globalAlpha = flash;
    const spread = 11 + (1 - flash) * 21;
    art.ellipse(c, king.x, king.y, spread, spread * 0.64, '#ba8afd25', '#debaff');
    for (const [dx, dy] of [[-1, -0.5], [0, -0.9], [1, -0.5], [0.9, 0.5], [-0.9, 0.5]]) {
      art.rect(c, king.x + dx * spread, king.y + dy * spread, 3, 3, '#f6d7ff');
    }
    game.text('+' + count, king.x + 29, king.y - 23 + flash * 8, 13, '#f4cfff', 'center', '800');
    c.restore();
  }

  // ---- weapon effects (2026-12-13): arrows fly as arrows, blades leave a swept arc, hits spark ----
  const px = (c, x, y, size, color) => art.rect(c, Math.round(x - size / 2), Math.round(y - size / 2), size, size, color);

  // a pixel arrow from screen point `tail` to `head`: wooden shaft, pale steel head, coloured fletching
  function arrowSprite(c, tail, head, fletch) {
    const dx = head.x - tail.x, dy = head.y - tail.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    line(c, tail, head, '#2a2230', 3.2);
    line(c, tail, head, '#d6b07a', 1.6);
    px(c, head.x + ux, head.y + uy, 3, '#2a2230');
    px(c, head.x + ux * 1.5, head.y + uy * 1.5, 2, '#f2f5f0');
    for (const side of [-1, 1]) px(c, tail.x - uy * side * 1.8 + ux, tail.y + ux * side * 1.8 + uy, 2, fletch);
  }

  // an arrow in flight rides a low arc to the point it was loosed at, then drops; its shadow stays on the ground
  function drawArrow(game, shot) {
    const c = game.ctx, base = shot.wallPass === undefined ? 20 : 35;
    const speed = Math.hypot(shot.vx, shot.vy) || 1, peak = Math.min(22, shot.flight * speed * 0.11);
    const height = t => base + peak * Math.sin(clamp(t / shot.flight, 0, 1) * Math.PI) - Math.max(0, t - shot.flight) * 60;
    const at = back => game.screen({ x: shot.x - shot.vx * back, y: shot.y - shot.vy * back }, height(shot.age - back));
    const head = at(0), tail = at(Math.min(shot.age, 0.032)), trail = at(Math.min(shot.age, 0.09));
    const ground = game.screen(shot, 0);
    art.rect(c, Math.round(ground.x) - 2, Math.round(ground.y), 4, 1, '#0d141238');
    c.save(); c.globalAlpha *= 0.35; line(c, trail, tail, '#f4ecd6', 1); c.restore();
    arrowSprite(c, tail, head, shot.color);
  }

  // a struck monster flashes bright and jolts back along the blow for a moment (2026-12-14 hit feel)
  function struck(game, actor, p, draw) {
    const left = (actor.hurtUntil || 0) - game.clock;
    if (!(left > 0)) return draw(p);
    const k = Math.min(1, left / 0.22), a = actor.hitFrom;
    const at = Number.isFinite(a) ? { ...p, x: p.x + Math.round(Math.cos(a) * 3 * k), y: p.y + Math.round(Math.sin(a) * 2 * k) } : p;
    draw(at);
    const c = game.ctx;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha *= 0.8 * k;
    draw(at);
    c.restore();
  }

  // the lair's core, dropped by the marching lord: a dark heart in a violet shell, beating faster as it weakens
  function drawCore(game, p, heart) {
    const c = game.ctx, hurt = 1 - heart.hp / heart.maxHp, beat = Math.sin(game.clock * (4 + hurt * 6));
    const s = 2, swell = beat > 0.6 ? 1 : 0, x = Math.round(p.x), y = Math.round(p.y);
    art.ellipse(c, x, y + 2, 22, 8, '#1c0f2466');
    const rows = [
      '....AAAA....', '..AABBBBAA..', '.ABBCCCCBBA.', 'ABBCCDDCCBBA', 'ABCCDEEDCCBA', 'ABCDEEEEDCBA',
      'ABCCDEEDCCBA', 'ABBCCDDCCBBA', '.ABBCCCCBBA.', '..AABBBBAA..', '....AAAA....'];
    const colors = { A: '#2a1638', B: '#5b2f7f', C: '#9a4fc4', D: hurt > 0.6 ? '#ff8fd2' : '#d98cff', E: beat > 0.3 ? '#fff0ff' : '#f3c6ff' };
    const w = rows[0].length * s, h = rows.length * s, left = x - w / 2 - swell, top = y - 30 - h / 2 - swell;
    for (let r = 0; r < rows.length; r++) for (let k = 0; k < rows[r].length; k++) {
      const key = rows[r][k];
      if (key !== '.') art.rect(c, left + k * (s + swell * 0.17), top + r * (s + swell * 0.17), s, s, colors[key]);
    }
    for (let i = 0; i < 6; i++) {
      const a = game.clock * 1.7 + i * Math.PI / 3, r = 17 + Math.sin(game.clock * 3 + i) * 3;
      art.rect(c, Math.round(x + Math.cos(a) * r) - 1, Math.round(y - 30 + Math.sin(a) * r * 0.6) - 1, 2, 2, i % 2 ? '#e3a3ff' : '#8c55c9');
    }
    art.rect(c, x - 20, y - 58, 40, 4, '#2c2230');
    art.rect(c, x - 20, y - 58, 40 * clamp(heart.hp / heart.maxHp, 0, 1), 4, '#e58cff');
    caption(game, p, '巢心 · ' + Math.ceil(heart.hp), '#f0c4ff', 70);
  }

  const STRIKES = {
    // prey falls (2026-12-14): its coins spill out, flip and bounce. The king's come to rest where they land
    // and the ground pile takes over; an archer's are snatched out of the air into the archer's pouch.
    coinBurst(game, e, t) {
      const c = game.ctx, ground = game.screen(e.to), age = t * e.duration, n = coinCount(e.amount);
      const target = e.collector && e.collector.hp > 0 ? game.screen(e.collector, 22) : null;
      if (age < 0.12) coinSparkle(c, ground.x, ground.y - 14, 3 + (1 - age / 0.12) * 7);
      for (let i = 0; i < n; i++) {
        const f = coinFlight(e.seed, i, target ? Math.min(age, 0.32) : age);
        let x = ground.x + f.x, y = ground.y + f.y - 6 - f.z;
        if (!target && f.rest) { groundCoin(game, c, ground, e.seed, i, f.x, f.y); continue; }
        if (target) {
          const k = clamp((age - 0.3 - i * 0.04) / 0.38, 0, 1);
          if (k >= 1) continue;
          const pull = k * k;
          x += (target.x - x) * pull;
          y += (target.y - y) * pull - 26 * Math.sin(k * Math.PI);
        }
        else art.ellipse(c, ground.x + f.x, ground.y + f.y + 1, Math.max(2, 5 - f.z / 12), 2, '#00000038');
        coinSprite(c, x, y, game.clock * 15 + i * 1.9, 2, 1);
      }
    },
    // a monster falls: a flash, a ring of dust and chips thrown away from the killing blow
    burst(game, e, t) {
      const c = game.ctx, at = game.screen(e.to, 10), big = e.big ? 1.7 : 1;
      c.save(); c.globalAlpha *= 1 - t;
      if (t < 0.16) px(c, at.x, at.y - 4, Math.round(10 * big), '#fff6e0');
      const r = (4 + t * 16) * big;
      art.ellipse(c, at.x, at.y + 4, r, r * 0.45, null, e.color);
      for (let i = 0; i < 8; i++) {
        const a = e.angle + (i - 3.5) * 0.7, d = (3 + t * 20) * big;
        px(c, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d * 0.6 - t * 12 + t * t * 20, i % 3 ? 3 : 2, i % 2 ? e.color : '#2b2430');
      }
      c.restore();
    },
    // a sword sweep: a bright crescent swung across the target
    slash(game, e, t) {
      const c = game.ctx, at = game.screen(e.to, 16), sweep = Math.min(1, t * 1.8);
      const point = k => { const a = e.angle - 1.2 + 2.4 * k, r = 16 - Math.abs(k - 0.5) * 5; return { x: at.x - Math.cos(e.angle) * 5 + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.6 }; };
      c.save(); c.globalAlpha *= 1 - t * 0.75;
      for (let i = 0; i < 8 && (i + 1) / 8 <= sweep + 0.01; i++) {
        const a = point(i / 8), b = point((i + 1) / 8), lead = (i + 1) / 8 > sweep - 0.25;
        line(c, a, b, '#2a223088', 5);
        line(c, a, b, lead ? '#fffaf0' : e.color, 3);
      }
      c.restore();
    },
    // assassin: two quick crossing cuts in red
    rend(game, e, t) {
      const c = game.ctx, at = game.screen(e.to, 13), grow = Math.min(1, t * 2.2);
      c.save(); c.globalAlpha *= 1 - t * 0.7;
      for (const turn of [0.8, -0.8]) {
        const a = e.angle + Math.PI / 2 + turn, r = 10 * grow;
        line(c, { x: at.x - Math.cos(a) * r, y: at.y - Math.sin(a) * r * 0.7 }, { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.7 }, e.color, 2);
      }
      if (t > 0.3) for (let i = 0; i < 3; i++) px(c, at.x + (i - 1) * 4, at.y + 3 + t * 9 + i % 2 * 2, 2, '#b8323e');
      c.restore();
    },
    // shield bash: a shock ring and a flash on the struck side
    bash(game, e, t) {
      const c = game.ctx, at = game.screen(e.to, 8), r = 5 + t * 13;
      c.save(); c.globalAlpha *= 1 - t;
      art.ellipse(c, at.x, at.y, r, r * 0.55, null, '#f6e3b8');
      art.ellipse(c, at.x, at.y, r * 0.6, r * 0.33, null, e.color);
      for (let i = 0; i < 4; i++) { const a = e.angle - 0.9 + i * 0.6; px(c, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.55, 2, '#fffaf0'); }
      c.restore();
    },
    // an arrow strike: a white flash, then a few sparks thrown back along the shot
    spark(game, e, t) {
      const c = game.ctx, at = game.screen(e.to, 12);
      c.save(); c.globalAlpha *= 1 - t;
      if (t < 0.35) px(c, at.x, at.y, 5, '#fffaf0');
      for (let i = 0; i < 5; i++) {
        const a = e.angle + Math.PI + (i - 2) * 0.55, r = 3 + t * 10;
        px(c, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.7 - t * 3, 2, i % 2 ? e.color : '#ffe8a8');
      }
      c.restore();
    },
    // a tower bolt or a shot at a nest: an arrow crossing quickly from shooter to target
    dart(game, e, t) {
      const c = game.ctx, from = game.screen(e.from, 26), to = game.screen(e.to, 12);
      if (t < 0.8) {
        const k = t / 0.8, head = lerp(from, to, k), tail = lerp(from, to, Math.max(0, k - 0.12));
        head.y -= Math.sin(k * Math.PI) * 6; tail.y -= Math.sin(Math.max(0, k - 0.12) * Math.PI) * 6;
        arrowSprite(c, tail, head, e.color);
      } else STRIKES.spark(game, e, (t - 0.8) / 0.2);
    },
    // dark flame: a violet orb with a tail, bursting on the target
    hex(game, e, t) {
      const c = game.ctx, from = game.screen(e.from, 22), to = game.screen(e.to, 13);
      if (t < 0.55) {
        const k = t / 0.55, head = lerp(from, to, k), tail = lerp(from, to, Math.max(0, k - 0.25));
        line(c, tail, head, '#6c3fae', 3);
        px(c, head.x, head.y, 6, '#7d4cc4'); px(c, head.x, head.y, 3, '#f0dcff');
      } else {
        const k = (t - 0.55) / 0.45, r = 4 + k * 14;
        c.save(); c.globalAlpha *= 1 - k;
        art.ellipse(c, to.x, to.y, r, r * 0.6, '#a776ed30', e.color);
        for (let i = 0; i < 6; i++) { const a = i * 1.05 + k; px(c, to.x + Math.cos(a) * r, to.y + Math.sin(a) * r * 0.6, 2, '#e6d0ff'); }
        c.restore();
      }
    },
    // the ward priest's holy bolt (2026-12-16): a pale-gold mote, then a small cross of light on the monster
    holy(game, e, t) {
      const c = game.ctx, from = game.screen(e.from, 22), to = game.screen(e.to, 13);
      if (t < 0.5) {
        const k = t / 0.5, head = lerp(from, to, k), tail = lerp(from, to, Math.max(0, k - 0.22));
        line(c, tail, head, '#e8c96a', 2);
        px(c, head.x, head.y, 6, '#f4e2a0'); px(c, head.x, head.y, 2, '#ffffff');
      } else {
        const k = (t - 0.5) / 0.5, r = 3 + k * 9;
        c.save(); c.globalAlpha *= 1 - k;
        art.rect(c, Math.round(to.x - 1), Math.round(to.y - r), 2, Math.round(r * 2), '#fff6d0');
        art.rect(c, Math.round(to.x - r), Math.round(to.y - 1), Math.round(r * 2), 2, '#fff6d0');
        art.ellipse(c, to.x, to.y, r, r * 0.6, '#f4e2a030', e.color);
        c.restore();
      }
    },
    // dark flame leaping on to nearby monsters: a jagged violet arc
    chain(game, e, t) {
      const c = game.ctx, from = game.screen(e.from, 13), to = game.screen(e.to, 12);
      const dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      const pts = [0, 0.33, 0.66, 1].map((k, i) => ({ x: from.x + dx * k + nx * (i % 3 ? (i % 2 ? 4 : -4) : 0), y: from.y + dy * k + ny * (i % 3 ? (i % 2 ? 4 : -4) : 0) }));
      c.save(); c.globalAlpha *= 1 - t;
      for (let i = 0; i < 3; i++) line(c, pts[i], pts[i + 1], e.color, 2);
      c.restore();
    },
    // a scatter-bow pellet streaking to its target
    pellet(game, e, t) {
      const c = game.ctx, from = game.screen(e.from, 20), to = game.screen(e.to, 12);
      const head = lerp(from, to, Math.min(1, t * 1.6)), tail = lerp(from, to, Math.max(0, t * 1.6 - 0.35));
      if (t * 1.6 < 1) { line(c, tail, head, e.color, 2); px(c, head.x, head.y, 2, '#fffaf0'); }
      else STRIKES.spark(game, e, (t * 1.6 - 1) / 0.6);
    },
    // the scatter-bow's muzzle: a short fan of flame from the bow
    blast(game, e, t) {
      const c = game.ctx, from = game.screen(e.from, 20);
      c.save(); c.globalAlpha *= 1 - t;
      for (const turn of [-0.32, 0, 0.32]) {
        const a = e.angle + turn, r = 8 + t * 10;
        line(c, { x: from.x + Math.cos(a) * 6, y: from.y + Math.sin(a) * 4 }, { x: from.x + Math.cos(a) * r, y: from.y + Math.sin(a) * r * 0.65 }, turn ? e.color : '#fffaf0', 2);
      }
      c.restore();
    }
  };

  function drawSiegeStone(game, effect) {
    const c = game.ctx, start = game.screen(effect.from, 53), end = game.screen(effect.to, 4);
    function arc(t) {
      return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t - 42 * Math.sin(t * Math.PI) };
    }
    const t = clamp(1 - effect.life / effect.duration, 0, 1), head = arc(t);
    const tail = arc(Math.max(0, t - 0.17));
    line(c, tail, head, '#e6bd8c77', 2.5);
    art.rect(c, head.x - 4, head.y - 3, 8, 6, '#514d55');
    art.rect(c, head.x - 2, head.y - 5, 5, 7, '#a8a7a5');
    art.rect(c, head.x - 2, head.y - 3, 4, 2, '#ded0bc');
  }

  const UNKNOWN = ['#101817', '#121b19', '#141e1c', '#111a18'];
  const FOG = ['rgba(13,20,20,0.7)', 'rgba(13,20,20,0.42)', 'rgba(13,20,20,0.2)'];

  // Unexplored land is painted as dark, faintly textured ground so the map edge reads as night fog, not a void.
  function unexploredTile(c, p, seed) {
    plane(c, p.x - 20, p.y - 20, 40, 40, 0, UNKNOWN[seed % 4]);
    if (seed % 5 === 0) plane(c, p.x - 8 + seed % 9, p.y - 6, 12, 6, 0, '#18232080');
  }

  // Feather explored tiles toward unexplored neighbours in three stepped bands.
  function fogEdge(c, p, north, south, west, east) {
    if (!(north || south || west || east)) return;
    const bands = [[0, 8], [8, 8], [16, 6]];
    bands.forEach(([offset, size], k) => {
      const fill = FOG[k];
      if (north) plane(c, p.x - 20, p.y - 20 + offset, 40, size, 0, fill);
      if (south) plane(c, p.x - 20, p.y + 20 - offset - size, 40, size, 0, fill);
      if (west) plane(c, p.x - 20 + offset, p.y - 20, size, 40, 0, fill);
      if (east) plane(c, p.x + 20 - offset - size, p.y - 20, size, 40, 0, fill);
    });
  }

  // Muddy, uneven bank where shallow water meets dry land, with a few foam flecks.
  function shoreline(c, p, seed, north, south, west, east) {
    if (!(north || south || west || east)) return;
    const bank = '#56704fb8', mud = '#45594794';
    const a = 3 + seed % 3, b = 2 + (seed >> 2) % 3;
    if (north) { plane(c, p.x - 20, p.y - 20, 40, a + 2, 0, bank); plane(c, p.x - 20 + b * 3, p.y - 18 + a, 22, 3, 0, mud); }
    if (south) { plane(c, p.x - 20, p.y + 18 - a, 40, a + 2, 0, bank); plane(c, p.x - 12 - b, p.y + 15 - a, 24, 3, 0, mud); }
    if (west) { plane(c, p.x - 20, p.y - 20, a + 2, 40, 0, bank); plane(c, p.x - 18 + a, p.y - 14 + b * 2, 3, 20, 0, mud); }
    if (east) { plane(c, p.x + 18 - a, p.y - 20, a + 2, 40, 0, bank); plane(c, p.x + 15 - a, p.y - 10 - b, 3, 22, 0, mud); }
    const at = project(p.x, p.y);
    if (seed % 2) art.rect(c, at.x - 9 + seed % 13, at.y - 4 + seed % 7, 3, 1, '#d2ece28c');
  }

  // ---- Corner map mountains and sea ----------------------------------------------------------
  // Mountains are tiered plateaus: sheer, faceted rock walls rising straight off the ground to wide,
  // flat grassy tops with pines. Height steps up with distance from open land (blended with a
  // coarse noise so the tiers form blobby mesas rather than rings), so the rim facing the camp is
  // the lowest step and the tallest tablelands sit deep in the range or above the sea.
  const PLATEAU_HEIGHTS = [0, 44, 80, 116];
  const STRATA = [24, 58, 94];
  const CLIFF_ROCK = ['#9c9282', '#82796b', '#696157', '#524c44', '#403b35'];
  const PLATEAU_TOP = [null, ['#5b7841', '#53703c'], ['#628046', '#5a7740'], ['#6a894c', '#617f46']];

  function hash2(a, b) {
    let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0;
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  }

  function valueNoise(col, row, scale) {
    const gx = col / scale, gy = row / scale, x0 = Math.floor(gx), y0 = Math.floor(gy);
    const fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  function quad(c, points, fill) {
    c.fillStyle = fill;
    c.beginPath(); c.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].y);
    c.closePath(); c.fill();
  }

  // tier from distance into the rock, blended with coarse noise so the steps form blobby mesas
  function plateauTier(d, col, row) {
    const score = (d - 1) * 0.8 + (valueNoise(col, row, 4.5) - 0.5) * 1.6;
    return score < 1 ? 1 : score < 2.6 ? 2 : 3;
  }

  // Past the grid the range keeps going so the map edge never shows a void: off the west, east and
  // north edges the plateaus keep stepping up away from the land; off the south edge (toward the
  // camera) they continue level so no new wall rises in front of the field. Sea continues as sea.
  function outerTerrain(game, depths, col, row) {
    const lastRow = game.map.rows - 1, cc = clamp(col, 0, COLS - 1), cr = clamp(row, 0, lastRow), edge = index(cc, cr);
    if (game.map.sea?.has(edge)) return { edge, sea: true, H: 0, tier: 0 };
    const base = game.nav.cliffs.has(edge) ? Math.max(1, depths.rock[edge] < 0 ? 9 : depths.rock[edge]) : 1;
    const tier = row > lastRow && col === cc ? Math.max(1, depths.tier[edge]) : plateauTier(base + Math.abs(col - cc) + Math.max(0, cr - row), col, row);
    return { edge, sea: false, H: PLATEAU_HEIGHTS[tier], tier };
  }

  // plateau height per tile and sea depth per tile, cached per map
  const terrainDepths = new WeakMap();
  function depthsFor(game) {
    const cliffs = game.nav.cliffs, sea = game.map.sea || new Set();
    const cached = terrainDepths.get(cliffs);
    if (cached) return cached;
    const rows = game.map.rows, total = COLS * rows;
    const flood = (inside) => {
      const depth = new Int16Array(total).fill(-1), queue = [];
      for (let i = 0; i < total; i++) if (!inside(i)) { depth[i] = 0; queue.push(i); }
      for (let head = 0; head < queue.length; head++) {
        const i = queue[head], x = i % COLS;
        for (const j of [x > 0 ? i - 1 : -1, x < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS]) {
          if (j < 0 || j >= total || depth[j] >= 0 || !inside(j)) continue;
          depth[j] = depth[i] + 1; queue.push(j);
        }
      }
      return depth;
    };
    const rock = flood(i => cliffs.has(i) && !sea.has(i));
    const height = new Int16Array(total), tier = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      if (!cliffs.has(i) || sea.has(i)) continue;
      tier[i] = plateauTier(rock[i] < 0 ? 9 : rock[i], i % COLS, Math.floor(i / COLS));
      height[i] = PLATEAU_HEIGHTS[tier[i]];
    }
    const result = { height, tier, rock, water: flood(i => sea.has(i)), shore: sea.size ? flood(i => !sea.has(i)) : null };
    terrainDepths.set(cliffs, result);
    return result;
  }

  // tile corners wobble (shared between neighbours) so plateau rims are ragged, not ruled lines
  function plateauCorner(p, col, row, dc, dr, rows) {
    const cx = col + dc, cy = row + dr;
    const jx = (hash2(cx * 3 + 1, cy * 7 + 2) - 0.5) * 16, jy = (hash2(cx * 5 + 3, cy * 11 + 5) - 0.5) * 16;
    return { x: p.x - 20 + dc * 40 + jx, y: p.y - 20 + dr * 40 + jy };
  }

  // plateau projection: raised points lean slightly away from the screen centre, a cheap
  // perspective that lets the camera see east and west cliff walls as well as south ones
  function pz(x, y, z) {
    const q = project(x, y, z);
    q.x += (q.x - 480) * z * 0.0009;
    return q;
  }

  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

  // a rock wall from z0 up to z1 along a -> b, eased into the ground: faceted columns with strata,
  // moss and hanging grass, darkening and greening toward the foot, over a talus slope of scree
  // and grass that spills out onto the ground below. (ox, oy) is the outward normal.
  const VEIL = 'rgba(15,23,22,0.66)';
  function cliffFace(c, a, b, z0, z1, nx, ox, oy, seed, veil) {
    const light = nx < -0.35 ? 0 : nx > 0.35 ? 2 : 1, cols = 3, tall = z1 - z0;
    let t0 = 0;
    for (let k = 0; k < cols; k++) {
      const t1 = k === cols - 1 ? 1 : (k + 1) / cols + (hash2(seed, k) - 0.5) * 0.14;
      const pa = lerp(a, b, t0), pb = lerp(a, b, t1), pm = lerp(pa, pb, 0.2 + hash2(seed, k + 9) * 0.15);
      const tone = Math.min(4, light + (hash2(seed * 5 + k, 3) < 0.4 ? 1 : 0));
      quad(c, [pz(pa.x, pa.y, z0), pz(pb.x, pb.y, z0), pz(pb.x, pb.y, z1), pz(pa.x, pa.y, z1)], CLIFF_ROCK[tone]);
      quad(c, [pz(pa.x, pa.y, z0), pz(pm.x, pm.y, z0), pz(pm.x, pm.y, z1), pz(pa.x, pa.y, z1)], CLIFF_ROCK[Math.max(0, tone - 1)]);
      // moss clinging to a ledge partway up
      if (hash2(seed, k + 40) < 0.45) {
        const zm = z0 + tall * (0.3 + hash2(seed, k + 41) * 0.4), q0 = lerp(pa, pb, 0.15), q1 = lerp(pa, pb, 0.75);
        quad(c, [pz(q0.x, q0.y, zm), pz(q1.x, q1.y, zm - 2), pz(q1.x, q1.y, zm + 4), pz(q0.x, q0.y, zm + 6)], '#56703c');
      }
      t0 = t1;
    }
    for (const z of STRATA) if (z > z0 + 6 && z < z1 - 8) line(c, pz(a.x, a.y, z), pz(b.x, b.y, z), '#3e3a3488', 2);
    // the lower wall picks up shade and green from the ground
    const fade = Math.min(tall, 22);
    quad(c, [pz(a.x, a.y, z0), pz(b.x, b.y, z0), pz(b.x, b.y, z0 + fade), pz(a.x, a.y, z0 + fade)], '#2f3d2550');
    // grass lip with long and short drips of hanging grass
    quad(c, [pz(a.x, a.y, z1 - 5), pz(b.x, b.y, z1 - 5), pz(b.x, b.y, z1), pz(a.x, a.y, z1)], '#4a6536');
    for (let k = 0; k < 4; k++) {
      const q = lerp(a, b, 0.08 + k * 0.24 + hash2(seed, k + 20) * 0.1), top = pz(q.x, q.y, z1 - 4);
      art.rect(c, top.x - 1, top.y, 3, 3 + Math.floor(hash2(seed, k + 30) * (k % 2 ? 6 : 16)), k % 2 ? '#4a6536' : '#425c31');
    }
    // talus: a ragged slope of scree from the wall foot out onto the ground, grassing over at its edge
    const steps = 4, rise = Math.min(tall * 0.5, 26), foot = [], outer = [];
    for (let k = 0; k <= steps; k++) {
      const q = lerp(a, b, k / steps), reach = 14 + hash2(seed, k + 50) * 12;
      foot.push({ ...q, z: z0 + rise * (0.65 + hash2(seed, k + 60) * 0.35) });
      outer.push({ x: q.x + ox * reach, y: q.y + oy * reach, z: z0 });
    }
    const ring = (from, to, t, z) => from.map((q, k) => { const m = lerp(q, to[k], t); return pz(m.x, m.y, z(q, k)); });
    const edge = outer.map(q => pz(q.x, q.y, z0));
    quad(c, [...edge, ...foot.map(q => pz(q.x, q.y, q.z)).reverse()], light === 0 ? '#6e6656' : '#615a4c');
    quad(c, [...edge, ...ring(foot, outer, 0.5, q => z0 + (q.z - z0) * 0.5).reverse()], '#5a744380');
    quad(c, [...edge, ...ring(foot, outer, 0.78, q => z0 + (q.z - z0) * 0.22).reverse()], '#4d673a');
    for (let k = 0; k < 3; k++) {
      const t = 0.1 + k * 0.3 + hash2(seed, k + 70) * 0.12, base = lerp(a, b, t), d = 4 + hash2(seed, k + 80) * 16;
      const at = pz(base.x + ox * d, base.y + oy * d, z0 + rise * Math.max(0, 1 - d / 22) * 0.6), size = 2 + Math.floor(hash2(seed, k + 90) * 3);
      art.rect(c, at.x - size, at.y - size, size * 2, size + 1, '#8d8473');
      art.rect(c, at.x - size, at.y, size * 2, 1, '#3f3a33');
    }
    if (veil) {
      quad(c, [pz(a.x, a.y, z0), pz(b.x, b.y, z0), pz(b.x, b.y, z1), pz(a.x, a.y, z1)], VEIL);
      quad(c, [...edge, ...foot.map(q => pz(q.x, q.y, q.z)).reverse()], VEIL);
    }
  }

  // veil: the tile is still in the fog, so only its dark silhouette shows
  function drawPlateau(c, p, col, row, seed, terrain, clock, veil) {
    const { H, tier, n, e, s, w, rows } = terrain;
    const nw = plateauCorner(p, col, row, 0, 0, rows), ne = plateauCorner(p, col, row, 1, 0, rows);
    const se = plateauCorner(p, col, row, 1, 1, rows), sw = plateauCorner(p, col, row, 0, 1, rows);
    // walls on edges that face the camera and drop to something lower
    [[nw, ne, n], [ne, se, e], [se, sw, s], [sw, nw, w]].forEach(([a, b, below], side) => {
      if (below >= H) return;
      // draw only walls that face the camera: their screen quad winds the same way as a south wall
      const q = [pz(a.x, a.y, below), pz(b.x, b.y, below), pz(b.x, b.y, H), pz(a.x, a.y, H)];
      let area = 0;
      for (let k = 0; k < 4; k++) area += q[k].x * q[(k + 1) % 4].y - q[(k + 1) % 4].x * q[k].y;
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      if (area > 40) cliffFace(c, a, b, below, H, dy / len, dy / len, -dx / len, seed * 4 + side, veil);
    });
    const top = PLATEAU_TOP[tier], face = [nw, ne, se, sw].map(q => pz(q.x, q.y, H));
    quad(c, face, top[seed % 4 === 0 ? 1 : 0]);
    if (veil) {
      quad(c, face, VEIL);
      if (s < H) line(c, pz(se.x, se.y, H), pz(sw.x, sw.y, H), '#33433a', 2);
      return;
    }
    if (seed % 3 === 1) {
      const q = lerp(lerp(nw, se, 0.3 + seed % 5 * 0.06), ne, 0.2);
      quad(c, [pz(q.x - 9, q.y - 5, H), pz(q.x + 8, q.y - 6, H), pz(q.x + 10, q.y + 5, H), pz(q.x - 7, q.y + 6, H)], top[1]);
    }
    if (seed % 6 === 2) art.rect(c, pz(p.x - 8 + seed % 11, p.y, H).x, pz(p.x, p.y - 6 + seed % 9, H).y, 4, 2, '#8ea866');
    // rims: a sunlit lip on south and west drops, a dark seam where the top falls away behind
    if (s < H) line(c, pz(se.x, se.y, H), pz(sw.x, sw.y, H), '#8eaa62', 2);
    if (w < H) line(c, pz(sw.x, sw.y, H), pz(nw.x, nw.y, H), '#7f9b58', 2);
    if (n < H) line(c, pz(nw.x, nw.y, H), pz(ne.x, ne.y, H), '#2f3b26', 2);
    if (e < H) line(c, pz(ne.x, ne.y, H), pz(se.x, se.y, H), '#36452c', 2);
    // pines and boulders on the tableland, thicker away from the rim
    const inner = n >= H && e >= H && s >= H && w >= H;
    if (seed % (inner ? 3 : 6) === 0) art.tree(c, pz(p.x - 6 + seed % 13, p.y - 4 + seed % 9, H), seed, seed % 4 !== 1, clock);
    if (inner && seed % 7 === 4) art.tree(c, pz(p.x + 9 - seed % 7, p.y + 8, H), seed + 5, true, clock);
    if (seed % 9 === 5) art.stone(c, pz(p.x + 4 - seed % 9, p.y + 2, H), seed);
  }

  const SEA = ['#3d8790', '#2f6e80', '#265a70', '#1e4a62'];
  function seaTile(c, p, seed, depth, coast, clock) {
    plane(c, p.x - 20, p.y - 20, 40, 40, 0, SEA[Math.min(3, Math.max(0, depth - 1))]);
    if (seed % 3 === 0) plane(c, p.x - 15 + seed % 17, p.y - 10 + seed % 13, 12, 4, 0, '#1a3d5226');
    // drifting wave crests
    const t = clock * 0.7 + seed * 0.41, glow = 0.5 + Math.sin(t * 1.7) * 0.5;
    if (seed % 2 === 0) {
      const drift = (t * 3) % 16;
      plane(c, p.x - 14 + seed % 13 + drift, p.y - 8 + seed % 11, 8, 2, 0, `rgba(190,228,232,${(0.12 + glow * 0.28).toFixed(2)})`);
    }
    if (seed % 5 === 1) plane(c, p.x - 4 - seed % 9, p.y + 6, 5, 2, 0, `rgba(190,228,232,${(0.08 + (1 - glow) * 0.22).toFixed(2)})`);
    // surf breaking on the shore
    if (!(coast.north || coast.south || coast.west || coast.east)) return;
    const swell = 3 + Math.sin(clock * 1.9 + seed * 0.7) * 1.5, foam = '#d9efe9b0', wash = '#a7d6d44d';
    if (coast.north) { plane(c, p.x - 20, p.y - 20, 40, swell, 0, foam); plane(c, p.x - 20, p.y - 20 + swell, 40, 4, 0, wash); }
    if (coast.south) { plane(c, p.x - 20, p.y + 20 - swell, 40, swell, 0, foam); plane(c, p.x - 20, p.y + 16 - swell, 40, 4, 0, wash); }
    if (coast.west) { plane(c, p.x - 20, p.y - 20, swell, 40, 0, foam); plane(c, p.x - 20 + swell, p.y - 20, 4, 40, 0, wash); }
    if (coast.east) { plane(c, p.x + 20 - swell, p.y - 20, swell, 40, 0, foam); plane(c, p.x + 16 - swell, p.y - 20, 4, 40, 0, wash); }
  }

  // land near the sea turns to sand: a full beach on the first tile, then sand breaking up into
  // grass over the next two, the patches leaning toward the water
  const SAND = ['#c4b07c', '#bba774', '#cbb985'];
  function sandShore(c, p, seed, d, toward) {
    if (d === 1) {
      plane(c, p.x - 20, p.y - 20, 40, 40, 0, SAND[seed % 3]);
      if (seed % 2) plane(c, p.x - 12 + seed % 11, p.y - 9 + seed % 7, 5, 3, 0, '#ddcc9c');
      if (seed % 3 === 0) plane(c, p.x + 4 - seed % 9, p.y + 5, 6, 2, 0, '#a8956a');
      if (seed % 5 === 2) plane(c, p.x - 4, p.y - 2, 4, 3, 0, '#e8dcc0');  // shell
      return;
    }
    const [dx, dy] = toward, cover = d === 2 ? 22 : 9;
    // a ragged band of sand on the side facing the sea
    for (let k = 0; k < 4; k++) {
      const reach = cover + hash2(seed, k) * (d === 2 ? 10 : 7), along = -20 + k * 10;
      if (dx) plane(c, dx > 0 ? p.x + 20 - reach : p.x - 20, p.y + along, reach, 10, 0, d === 2 ? '#c0ab78e6' : '#bda97699');
      else plane(c, p.x + along, dy > 0 ? p.y + 20 - reach : p.y - 20, 10, reach, 0, d === 2 ? '#c0ab78e6' : '#bda97699');
    }
    if (d === 2 && seed % 2) plane(c, p.x - 10 + seed % 13, p.y - 6 + seed % 9, 7, 4, 0, '#bba774cc');
  }

  // a sand beach along land that meets the sea
  function beach(c, p, seed, north, south, west, east) {
    const sand = '#b9a676', wet = '#8e8665';
    if (north) { plane(c, p.x - 20, p.y - 20, 40, 9, 0, sand); plane(c, p.x - 20, p.y - 20, 40, 3, 0, wet); }
    if (south) { plane(c, p.x - 20, p.y + 11, 40, 9, 0, sand); plane(c, p.x - 20, p.y + 17, 40, 3, 0, wet); }
    if (west) { plane(c, p.x - 20, p.y - 20, 9, 40, 0, sand); plane(c, p.x - 20, p.y - 20, 3, 40, 0, wet); }
    if (east) { plane(c, p.x + 11, p.y - 20, 9, 40, 0, sand); plane(c, p.x + 17, p.y - 20, 3, 40, 0, wet); }
    if (seed % 3 === 0) plane(c, p.x - 6 + seed % 9, p.y - 4 + seed % 7, 3, 2, 0, '#d8c99a');
  }

  // soft shadow on open ground along the foot of neighbouring mountains
  function cliffShade(c, p, north, south, west, east) {
    for (const [size, shade] of [[18, 'rgba(12,10,8,0.1)'], [9, 'rgba(12,10,8,0.14)']]) {
      if (north) plane(c, p.x - 20, p.y - 20, 40, size, 0, shade);
      if (south) plane(c, p.x - 20, p.y + 20 - size * 0.6, 40, size * 0.6, 0, shade);
      if (west) plane(c, p.x - 20, p.y - 20, size, 40, 0, shade);
      if (east) plane(c, p.x + 20 - size, p.y - 20, size, 40, 0, shade);
    }
  }

  function terrain(game, queue, projectedArea) {
    const c = game.ctx, from = game.worldPoint(-90, 55), to = game.worldPoint(1040, 650);
    const lastRow = game.map.rows - 1, outer = game.nav.cliffs.size > 0;
    // corner maps draw past the grid edge (the range and the sea carry on); others stop at it
    const fit = (v, max) => outer ? v : clamp(v, 0, max);
    const x0 = fit(Math.floor(from.x / SIZE), COLS - 1), x1 = fit(Math.floor(to.x / SIZE), COLS - 1);
    const y0 = fit(Math.floor(from.y / SIZE), lastRow), groundEnd = fit(Math.floor(to.y / SIZE), lastRow);
    const y1 = outer ? groundEnd + 4 : groundEnd;
    if (!groundStyles.has(game.map)) groundStyles.set(game.map, []);
    const styles = groundStyles.get(game.map);
    const cliffs = game.nav.cliffs, sea = game.map.sea, depths = cliffs.size ? depthsFor(game) : null;
    const known = (col, row) => col < 0 || row < 0 || col >= COLS || row > lastRow ||
      game.exploration.has(center(index(col, row)));
    const solid = (col, row) => col < 0 || col >= COLS || row < 0 || row > lastRow || cliffs.has(index(col, row));
    const rock = (col, row) => solid(col, row) && !(sea && sea.has(index(col, row)));
    const wet = (col, row) => !!sea && col >= 0 && col < COLS && row >= 0 && row <= lastRow && sea.has(index(col, row));
    // mountains can't be walked, so a rock tile counts as seen once land near it is explored
    const nearSeen = (col, row, r) => {
      for (let dr = -r; dr <= r; dr++) for (let dc = -r; dc <= r; dc++) {
        const c2 = clamp(col + dc, 0, COLS - 1), r2 = clamp(row + dr, 0, lastRow);
        if (game.exploration.has(center(index(c2, r2)))) return true;
      }
      return false;
    };
    // plateau height at any tile, on or off the grid
    const heightAt = (col, row) => col >= 0 && col < COLS && row >= 0 && row <= lastRow
      ? depths.height[index(col, row)] : outerTerrain(game, depths, col, row).H;
    const plateau = (col, row, pos, p, seed, H, tier, veil) => {
      plane(c, p.x - 20, p.y - 20, 40, 40, 0, veil ? UNKNOWN[seed % 4] : '#2e2b27');
      const info = { H, tier, n: heightAt(col, row - 1), e: heightAt(col + 1, row), s: heightAt(col, row + 1), w: heightAt(col - 1, row), rows: lastRow + 1 };
      queue({ x: pos.x, y: pos.y + 19 }, () => drawPlateau(c, p, col, row, seed, info, game.clock, veil), 0, H + 40, true);
    };
    for (let row = y0; row <= y1; row++) {
      for (let col = x0; col <= x1; col++) {
        const seed = ((col * 93 + row * 183 + (col ^ row) * 97) % 127 + 127) % 127;
        if (col < 0 || col >= COLS || row < 0 || row > lastRow) {
          const pos = { x: (col + 0.5) * SIZE, y: (row + 0.5) * SIZE }, p = game.local(pos);
          const out = outerTerrain(game, depths, col, row);
          const seen = out.sea ? game.exploration.has(center(out.edge)) : nearSeen(clamp(col, 0, COLS - 1), clamp(row, 0, lastRow), 3);
          if (out.sea) {
            if (row > groundEnd) continue;
            if (seen) seaTile(c, p, seed, 4, {}, game.clock);
            else unexploredTile(c, p, seed);
          } else plateau(col, row, pos, p, seed, out.H, out.tier, !seen);
          continue;
        }
        const i = index(col, row);
        const pos = center(i);
        const p = game.local(pos);
        if (row > groundEnd && !(cliffs.has(i) && !(sea && sea.has(i)))) continue;
        if (!game.exploration.has(pos)) {
          // mountains show through the fog as dark silhouettes, so explored plateaus never end in a hole
          if (depths && cliffs.has(i) && !sea?.has(i)) plateau(col, row, pos, p, seed, depths.height[i], depths.tier[i], !nearSeen(col, row, 2));
          else unexploredTile(c, p, seed);
          continue;
        }
        if (sea && sea.has(i)) {
          const coast = { north: row > 0 && !wet(col, row - 1), south: row < lastRow && !wet(col, row + 1),
            west: col > 0 && !wet(col - 1, row), east: col < COLS - 1 && !wet(col + 1, row) };
          seaTile(c, p, seed, depths.water[i], coast, game.clock);
          continue;
        }
        if (cliffs.has(i)) {
          plateau(col, row, pos, p, seed, depths.height[i], depths.tier[i], false);
          continue;
        }
        const at = game.screen(pos);
        const path = pathAt(game, pos);
        styles[i] ??= art.groundStyle(col, row, seed);
        if (game.stage?.rule === 'marsh' && root.LongNightJourney.marsh(game, i)) styles[i] = CORRUPTED;
        art.groundTile(c, p, at, seed, path, game.defenseArea.has(i), styles[i], game.clock);
        if (projectedArea?.has(i)) plane(c, p.x - SIZE / 2, p.y - SIZE / 2, SIZE, SIZE, 0, '#69ea823b');
        const shore = depths?.shore ? depths.shore[i] : 0;
        if (shore > 0 && shore <= 3 && !path && styles[i].biome !== 4) {
          const nearer = [[0, -1], [0, 1], [-1, 0], [1, 0]].find(([dc, dr]) => {
            const c2 = col + dc, r2 = row + dr;
            return c2 >= 0 && c2 < COLS && r2 >= 0 && r2 <= lastRow && depths.shore[index(c2, r2)] === shore - 1;
          }) || [0, -1];
          sandShore(c, p, seed, shore, nearer);
        }
        if (styles[i].biome === 4 && !path) {
          const dry = (dc, dr) => {
            const col2 = col + dc, row2 = row + dr;
            if (col2 < 0 || row2 < 0 || col2 >= COLS || row2 > lastRow) return false;
            const j = index(col2, row2), seed2 = (col2 * 93 + row2 * 183 + (col2 ^ row2) * 97) % 127;
            styles[j] ??= art.groundStyle(col2, row2, seed2);
            return styles[j].biome !== 4 || !!pathAt(game, center(j));
          };
          shoreline(c, p, seed, dry(0, -1), dry(0, 1), dry(-1, 0), dry(1, 0));
        }
        if (cliffs.size) {
          cliffShade(c, p, rock(col, row - 1), rock(col, row + 1), rock(col - 1, row), rock(col + 1, row));
          if (sea) beach(c, p, seed, wet(col, row - 1), wet(col, row + 1), wet(col - 1, row), wet(col + 1, row));
        }
        fogEdge(c, p, !known(col, row - 1), !known(col, row + 1), !known(col - 1, row), !known(col + 1, row));
        if (!path && game.map.brush.has(i)) queue(pos, drawAt => art.tree(c, drawAt, seed, true, game.clock), 21);
        if (game.nav.ruins.has(i)) {
          queue(pos, drawAt => {
            if (seed % 4 < 2) art.tree(c, drawAt, seed, false, game.clock);
            else {
              art.stone(c, drawAt, seed);
            }
          }, 24);
        }
        const wall = game.walls.get(i);
        if (wall && !game.towers.has(i)) {
          const gate = game.walls.get(wall.gateId);
          const appearance = gate ? { rank: gate.rank, gatePost: true } : wall.gate ? { ...wall, closed: game.nav.gatesClosed } : wall;
          queue(pos, drawAt => {
            art.wall(c, drawAt, appearance);
            if (wall.gate && (game.night || game.phaseLeft < 30)) {
              for (const offset of [-15, 15]) {
                art.rect(c, drawAt.x + offset, drawAt.y - 31, 5, 8, '#eb7635');
                art.rect(c, drawAt.x + offset + 1, drawAt.y - 29, 3, 5, '#ffe496');
              }
            }
            if (!wall.temporary) return;
            const { x, y } = drawAt;
            art.rect(c, x - 3, y - 33, 5, 15, '#c5cffa');
            art.rect(c, x - 8, y - 28, 15, 4, '#a7b4e1');
            art.rect(c, x - 15, y - 47, 30, 3, '#292838');
            art.rect(c, x - 15, y - 47, 30 * clamp(wall.hp / wall.maxHp, 0, 1), 3, '#c5cffa');
            art.rect(c, x - 15, y - 43, 30 * clamp(wall.time / wall.duration, 0, 1), 2, '#a695d4');
          }, 26);
        }
      }
    }
  }

  // ---- Lighting ------------------------------------------------------------------------------
  // Darkness is painted on a 320×200 buffer (3 screen pixels per texel) and light sources are
  // erased out of it, so falloff steps in chunky pixel bands like hand-drawn light.
  const LIGHT_SCALE = 3;
  let lightBuffer = null;

  const dawns = new WeakMap();

  function darkness(game) {
    const { HOURS } = root.LongNightRules;
    const left = game.phaseLeft, elapsed = (HOURS[game.phase] || 0) - left;
    // Remember when a night actually ended, so dawn only brightens after a real night
    // (not at campaign start, after loading, or in the frozen tutorial clock).
    const seen = dawns.get(game);
    if (!seen || seen.phase !== game.phase || seen.day !== game.day) {
      dawns.set(game, { phase: game.phase, day: game.day, dawn: !!seen && seen.night && !game.night ? game.clock : null });
    }
    if (game.night) {
      dawns.get(game).night = true;
      return 0.45 + 0.55 * clamp(Math.min(elapsed / 8, left / 8), 0, 1);
    }
    if (game.phase === 'day' && left < 55) return 0.45 * (1 - left / 55);
    const dawn = dawns.get(game).dawn;
    if (dawn !== null && game.clock - dawn < 10) return 0.45 * (1 - (game.clock - dawn) / 10);
    return 0;
  }

  function lightSources(game, visibleSpells) {
    const lights = [], glows = [];
    const add = (point, height, radius, strength = 1, glow = null) => {
      if (!point || !game.exploration.has(point)) return;
      const p = game.screen(point, height);
      if (p.x < -radius || p.x > 960 + radius || p.y < -radius || p.y > 600 + radius) return;
      lights.push({ x: p.x, y: p.y, r: radius, s: strength });
      if (glow) glows.push({ x: p.x, y: p.y, r: radius * 0.7, color: glow });
    };
    const flicker = Math.sin(game.clock * 9.1) * 3 + Math.sin(game.clock * 13.7) * 2;
    add(game.camp, 10, 128 + game.camp.level * 24 + flicker, 1, '255,150,70');
    if (game.map.altar) add(game.camp, 30, 96, 0.8, '190,140,255');
    for (const ws of game.workshops.values()) add(ws, 18, 58, 0.8, '255,160,80');
    if (game.bank) add(game.bankLocation, 18, 52, 0.75, '255,170,90');
    for (const wall of game.walls.values()) {
      if (wall.gate) add(wall, 26, 72 + flicker, .98, '255,153,60');
    }
    for (const tower of game.towers.values()) add(tower, 40, 74, 0.85, '255,170,90');
    for (const farm of game.farms.values()) add(center(farm.cell + 1), 3, 44, 0.6);
    for (const site of game.map.refugees) add(site, 8, 50, 0.7, '255,150,70');
    for (const relic of game.map.materials) if (!relic.taken) add(relic, 12, 46, 0.8, '170,140,255');
    add(game.player, 16, game.hasMount ? 92 : 80, 0.95);
    for (const person of game.residents) if (person.hp > 0) add(person, 12, person.role === 'priest' ? 40 : 28, 0.55);
    if (game.elemental?.hp > 0) add(game.elemental, 16, 40, 0.6, '160,220,140');
    for (const item of game.loot) if (item.kind === 'tokens') add(item, 6, 30, 0.7, '190,140,255');
    for (const item of game.loot) if (item.kind === 'coins') add(item, 6, 28, 0.65, '255,205,90');
    for (const shot of game.shots) if (shot.spell || shot.hostile) add(shot, 20, 24, 0.6, shot.hostile ? '200,110,230' : '170,140,255');
    if (game.dragon) add(game.dragon.landing || game.camp, 20, 110, 0.9);
    for (const { zone, spell } of visibleSpells) {
      if (zone.key === 'KeyQ' && zone.flashed) {
        const light = clamp(zone.time / SPELLS.KeyQ.afterglow, 0, 1);
        add(zone, 0, 120 + spell.radius * 1.6 * light, light, '255,220,150');
      } else if (zone.key === 'groundFire') add(zone, 0, spell.half * 2.4, 0.9, '255,140,60');
      else if (zone.key === 'blessing' || zone.key === 'starSeal') add(zone, 0, spell.radius * 1.4, 0.55);
    }
    return { lights, glows };
  }

  function lighting(game, visibleSpells) {
    const c = game.ctx, dark = darkness(game);
    if (dark < 0.02) return;
    const blood = game.phase === 'blood';
    const dusk = !game.night;
    if (dusk && game.phaseLeft < 30 && !game.tutorial) {
      c.save();
      c.globalCompositeOperation = 'screen';
      c.fillStyle = 'rgba(255,104,32,' + (.19 * (1 - game.phaseLeft / 30)) + ')';
      c.fillRect(0, 0, 960, 600);
      c.restore();
    }
    if (!lightBuffer) lightBuffer = art.surface(960 / LIGHT_SCALE, 600 / LIGHT_SCALE);
    const l = lightBuffer.getContext('2d');
    l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, lightBuffer.width, lightBuffer.height);
    l.fillStyle = blood ? `rgba(30,4,14,${0.68 * dark})` : dusk ? `rgba(40,24,46,${0.62 * dark})` : `rgba(5,8,24,${0.7 * dark})`;
    l.fillRect(0, 0, lightBuffer.width, lightBuffer.height);
    const { lights, glows } = lightSources(game, visibleSpells);
    l.globalCompositeOperation = 'destination-out';
    for (const { x, y, r, s } of lights) {
      const gx = x / LIGHT_SCALE, gy = y / LIGHT_SCALE, gr = r / LIGHT_SCALE;
      const g = l.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g.addColorStop(0, `rgba(0,0,0,${s})`);
      g.addColorStop(0.45, `rgba(0,0,0,${s * 0.88})`);
      g.addColorStop(0.72, `rgba(0,0,0,${s * 0.5})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      l.fillStyle = g;
      l.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    }
    const smoothing = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    c.drawImage(lightBuffer, 0, 0, 960, 600);
    c.imageSmoothingEnabled = smoothing;
    if (dusk) {
      c.fillStyle = `rgba(150,78,38,${0.16 * dark})`;
      c.fillRect(0, 0, 960, 600);
    } else if (blood) {
      c.fillStyle = `rgba(150,20,36,${0.14 * dark})`;
      c.fillRect(0, 0, 960, 600);
    }
    c.globalCompositeOperation = 'lighter';
    for (const { x, y, r, color } of glows) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${color},${0.2 * dark})`);
      g.addColorStop(0.5, `rgba(${color},${0.08 * dark})`);
      g.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = 'source-over';
  }

  function drawWetFootsteps(game) {
    let state = wetFootsteps.get(game.map);
    if (!state) wetFootsteps.set(game.map, state = { steps: new WeakMap(), splashes: [] });
    const { steps, splashes } = state;
    const styles = groundStyles.get(game.map);
    function track(actor, strength = 1) {
      if (!actor?.walking || actor.hp <= 0) return;
      const step = Math.floor((actor.stride || 0) / 4);
      const previous = steps.get(actor) ?? 0;
      if (step === previous) return;
      steps.set(actor, step);
      const i = cell(actor.x, actor.y);
      if (game.modal || game.state !== 'playing' || styles[i]?.biome !== 4 || pathAt(game, center(i))) return;
      const at = game.screen(actor);
      if (at.x < -30 || at.x > 990 || at.y < 0 || at.y > 625 || !game.exploration.has(actor)) return;
      const { x, y, angle = 0 } = actor;
      if (splashes.length >= 96) splashes.shift();
      splashes.push({ x, y, angle, strength, time: game.clock });
    }
    while (splashes.length && game.clock - splashes[0].time >= 0.54) splashes.shift();
    track(game.player, game.hasMount ? 1.55 : 1);
    for (const actor of game.residents) track(actor, 0.85);
    for (const actor of game.enemies) track(actor, actor.boss || actor.kind === 'cyclops' ? 1.5 : 0.85);
    for (const herd of game.herds) track(herd.animal, herd.kind === 'rabbit' ? 0.55 : 1);
    for (const splash of splashes) art.waterSplash(game.ctx, game.screen(splash), game.clock - splash.time, splash.strength, splash.angle);
  }

  // Captions raised during world rendering are queued and drawn after lighting so they stay legible at night.
  let captionQueue = null;

  function caption(game, p, label, color, height) {
    if (captionQueue) { captionQueue.push([p.x, p.y, label, color, height]); return; }
    const width = Math.max(57, label.length * 9 + 11);
    const c = game.ctx, x = Math.round(p.x - width / 2), y = Math.round(p.y - height - 8);
    art.rect(c, x, y, width, 16, '#141b16e6');
    art.rect(c, x + 1, y + 15, width - 2, 1, '#00000060');
    art.rect(c, x + 1, y, width - 2, 1, '#ffffff14');
    game.text(label, p.x, p.y - height, 10, color, 'center');
  }

  function flushCaptions(game) {
    const queued = captionQueue || [];
    captionQueue = null;
    for (const [x, y, label, color, height] of queued) caption(game, { x, y }, label, color, height);
  }

  function drawResidentMarkers(game, interaction) {
    const selected = game.inspectedResident;
    const c = game.ctx;
    const showHealth = selected && selected.hp > 0 && game.residents.includes(selected) && game.exploration.has(selected);
    const activity = showHealth && ['archer', 'builder', 'warrior', 'priest'].includes(selected.role) && selected.activity;
    if (showHealth) {
      const at = game.screen(selected);
      const top = at.y - art.residentBounds(selected).height;
      const max = residentMaxHp(selected);
      const fraction = clamp(selected.hp / max, 0, 1);
      const healthColor = fraction <= 0.35 ? '#ed9b87' : '#a8d492';
      art.ellipse(c, at.x, at.y + 2, 14, 6, null, '#eac38a');
      art.rect(c, at.x - 44, top - 39, 88, 32, '#17231ff2');
      art.rect(c, at.x - 38, top - 12, 76, 3, '#554044');
      art.rect(c, at.x - 38, top - 12, 76 * fraction, 3, healthColor);
      game.text(residentIdentity(selected), at.x, top - 31, 10, GOLD, 'center');
      game.text(Number(selected.hp.toFixed(1)) + '/' + max, at.x, top - 19, 10, TEXT, 'center');
      if (activity) caption(game, at, activity, '#b9d7be', at.y - top + 48);
      if (selected.specialty) caption(game, at, residentName(selected), GOLD, at.y - top + (activity ? 65 : 48));
      if (selected.role === 'farmer') {
        const farm = [...game.farms.values()].find(site => site.owner === selected.id);
        if (farm) caption(game, at, farm.rank + ' 级农民', GOLD, at.y - top + 48);
      }
    }
    if (['promote', 'specialize', 'priestUpgrade'].includes(interaction?.kind)) {
      const { site, cost, crystal } = interaction;
      const at = game.screen(site);
      const head = art.residentBounds(site).height;
      const height = head + (showHealth && selected === site ? (activity ? 66 : 50) : 15);
      const price = cost + (crystal ? ' 魔晶' : ' 金') + (game.touchMode ? '' : ' · F');
      caption(game, at, price, (crystal ? game.tokens : game.coins) >= cost ? GOLD : '#f0a989', height);
    }
  }

  function dashed(c, x, y, w, d, color, fill) {
    const points = [project(x, y, 0), project(x + w, y, 0), project(x + w, y + d, 0), project(x, y + d, 0)];
    if (fill) quad(c, points, fill);
    c.save();
    c.setLineDash([6, 4]);
    c.strokeStyle = color; c.lineWidth = 2;
    c.beginPath(); c.moveTo(points[0].x, points[0].y);
    for (const q of points.slice(1)) c.lineTo(q.x, q.y);
    c.closePath(); c.stroke();
    c.restore();
  }

  // The save and work anchor stays in the upper left. The house sits in the upper right.
  function farmDoor(cellIndex) {
    const door = center(cellIndex + 1);
    door.y += 12;
    return door;
  }

  function drawFarmGarden(game, plot, alpha) {
    const c = game.ctx, p = game.screen(plot);
    const right = game.screen({ x: plot.x + SIZE, y: plot.y });
    c.save();
    c.globalAlpha = alpha;
    c.translate(Math.round(p.x), Math.round(p.y));
    c.scale((right.x - p.x) / SIZE, 0.92);
    art.farmGarden(c, { x: 0, y: 0 });
    c.restore();
  }

  function world(game, aiming, preview, interaction) {
    const c = game.ctx, entries = [];
    captionQueue = [];
    c.fillStyle = '#0f1716'; c.fillRect(0, 0, 960, 600);
    // `lift` is how far the drawing rises above its foot, so tall terrain below the screen still shows;
    // `always` draws it even in the fog or off the grid (mountain silhouettes)
    function add(point, draw, shade = 0, lift = 0, always = false) {
      if (!always && !game.exploration.has(point)) return;
      const p = game.screen(point);
      if (p.x < -107 || p.x > 1067 || p.y < 39 || p.y - lift > 638) return;
      if (shade) art.shadow(c, p, shade, 9);
      entries.push({ y: point.y, render: () => draw(p) });
    }
    terrain(game, add, preview?.defense?.area);
    for (const farm of game.farms.values()) {
      const plot = game.farmCenter(farm.cell);
      if (!game.exploration.has(plot)) continue;
      const at = game.screen(plot);
      if (at.x < -48 || at.x > 1008 || at.y < 20 || at.y > 670) continue;
      const building = farm.buildLeft > 0, alpha = building ? 0.52 : 1;
      drawFarmGarden(game, plot, alpha);
      add(farmDoor(farm.cell), p => {
        c.globalAlpha = alpha;
        art.farmhouse(c, p, farm.rank);
        c.globalAlpha = 1;
        if (building) caption(game, at, '搭建农舍 · ' + Math.ceil(farm.buildLeft) + ' 秒' + (game.touchMode ? '' : ' · 靠近按 F 取消'), GOLD, 62);
        else if (interaction?.kind === 'farm' && interaction.site === farm) caption(game, at, interaction.label, GOLD, 62);
      }, 29, 49);
    }
    const visibleSpells = [];
    for (const zone of game.spells) {
      if (!game.exploration.has(zone)) continue;
      const spell = SPELLS[zone.key]?.ranks[(zone.rank || 1) - 1];
      if (!spell) continue;
      visibleSpells.push({ zone, spell });
      spellGround(game, zone, spell);
    }
    if (aiming && game.spellAiming) {
      const key = game.spellAiming, spell = SPELLS[key], rule = spell.ranks[game.spellRank(key) - 1];
      const point = root.LongNightSpells.aim(game, game.worldPoint(game.pointer.x, game.pointer.y));
      const edge = spell.color, fill = edge + '29';
      if (key === 'barrier') spellSquare(game, center(cell(point.x, point.y)), SIZE / 2, edge, fill);
      else if (key === 'groundFire') spellSquare(game, point, rule.half, edge, fill);
      else circle(game, point, rule.radius || 17, edge, fill);
    }
    if (game.crystalPickups.length || game.loot.some(item => (item.kind === 'tokens' || item.kind === 'coins') && distance(item, game.player) < CRYSTAL_PICKUP_RADIUS + 45)) {
      circle(game, game.player, CRYSTAL_PICKUP_RADIUS, '#c9a5ee6e');
    }
    // with the workshops page open, the empty fixed spots around the camp are outlined and named
    if (game.sidePanel === 'workshops') for (const site of game.openSites()) {
      const at = game.local(center(site.cell));
      dashed(c, at.x - SIZE / 2 + 2, at.y - SIZE / 2 + 2, SIZE - 4, SIZE - 4, '#f3d27acc', '#f3d27a14');
      caption(game, game.screen(center(site.cell)), site.name, '#f3d27a', 26);
    }
    for (const n of game.map.nests) if (game.exploration.has(n) && distance(n, game.player) < 1080) {
      circle(game, n, threats.radius(n), n.hp <= 0 ? '#716a7442' : n.alert ? '#ef9475' : '#aa7787a3', n.hp > 0 ? n.alert ? '#b75d6c22' : '#b75d6c12' : null);
      add(n, p => {
        if (n.minor) {
          // the small corner lair: the same cave drawn at about two thirds the size
          c.save();
          c.translate(p.x, p.y);
          c.scale(0.62, 0.62);
          art.cave(c, { x: 0, y: 0 }, { destroyed: n.hp <= 0, alarm: n.alert, clock: game.clock });
          c.restore();
        } else art.cave(c, p, { destroyed: n.hp <= 0, alarm: n.alert, clock: game.clock });
        const state = n.hp <= 0 ? (n.minor ? '已摧毁' : '修复中') : (game.coreDefended(n) ? '核心受保护' : '核心暴露') + ' · ' + Math.ceil(n.hp);
        caption(game, p, (n.minor ? '小型魔窟' : ['裂岩魔窟', '暮翼魔窟', '腐冠魔窟'][game.bossProfile ? threats.BOSSES.indexOf(game.bossProfile(n)) : n.id - 1]) + ' · ' + state, '#e4af9c', n.minor ? 64 : 96);
      });
    }
    for (const nest of game.satelliteNests) if (game.exploration.has(nest) && distance(nest, game.player) < 1080) {
      circle(game, nest, threats.satelliteRadius(nest), nest.alert ? '#ef9475' : '#aa7787a3', nest.alert ? '#b75d6c22' : '#b75d6c10');
    }
    for (const nest of game.satelliteNests) add(nest, p => {
      const stage = nest.stage || 1;
      art.satellite(c, p, stage);
      caption(game, p, `孢囊小巢 ${stage} 阶 · ${Math.ceil(nest.hp)}`, '#cad3a5', 39 + (stage - 1) * 8);
    }, 27);
    for (const job of game.plans.values()) add(job.kind === 'farm' ? farmDoor(job.cell) : job, p => {
      c.globalAlpha = 0.43;
      if (job.kind === 'clear') art.icon(c, 'clear', p.x - 8, p.y - 26, 1.6);
      else if (WORKSHOPS[job.kind]) art.lodge(c, p, job.kind);
      else if (job.kind === 'siege') art.siegeCart(c, p);
      else if (root.LongNightRules.WORKSHOP_UPGRADES[job.kind]) art.icon(c, 'build', p.x + 24, p.y - 10, 1.4);
      else if (job.kind === 'gate') {
        for (const tile of job.tiles || [job.cell]) art.wall(c, game.screen(center(tile)),
          { rank: 1, gate: tile === job.cell, gatePost: tile !== job.cell, closed: game.nav.gatesClosed });
      } else if (job.kind === 'farm') {
        art.farmhouse(c, p, job.targetRank || 2);
      } else if (job.kind === 'tower') {
        art.tower(c, p, job.targetRank || 1);
      } else if (job.kind === 'repair') art.icon(c, 'build', p.x - 8, p.y - 35, 1.4);
      else art.wall(c, p, { rank: 1 });
      c.globalAlpha = 1;
      art.rect(c, p.x - 17, p.y + 5, 34, 4, '#222e27');
      art.rect(c, p.x - 17, p.y + 5, 34 * Math.min(1, job.work / job.seconds), 4, GOLD);
    });
    add(game.camp, p => {
      art.camp(c, p, game.clock, game.camp.level);
      if (game.map.altar) art.campAltar(c, p, game.dragon ? 'summoning' : 'ready', game.clock);
      caption(game, p, CAMP_NAMES[game.camp.level] + ' · ' + game.camp.level + ' 级', GOLD, [46, 66, 77, 96, 113][game.camp.level]);
    }, [42, 68, 88, 110][game.camp.level]);
    const recruitmentTarget = root.LongNightRecruitment.trip(game)?.target;
    for (const site of game.map.refugees) add(site, p => {
      art.tent(c, p);
      if (!site.waitingFor && site.ready <= 0 && site.remaining > 0) art.actor(c, { x: p.x + 26, y: p.y + 6 }, {}, 'resident', game.clock);
      const note = site.cell === recruitmentTarget ? '招募队前往' : site.waitingFor ? '候补中' : site.ready > 0 ? Math.ceil(site.ready) + ' 秒' : '可招募';
      const peril = threats.refugeePeril(game, site);
      caption(game, p, `难民营 · ${note}`, GOLD, 43);
      if (peril) caption(game, p, peril, '#ed9680', 67);
    }, 48);
    if (game.merchantSite) add(game.merchantSite, p => {
      art.tent(c, p, true); caption(game, p, '富商', '#dfb4da', 43);
      art.actor(c, { x: p.x + 24, y: p.y + 4 }, {}, 'merchant', game.clock);
    }, 45);
    for (const ws of game.workshops.values()) add(ws, p => {
      const advanced = ws.kind === 'warrior' && ws.rank >= 2;
      art.lodge(c, p, advanced ? 'barracks' : ws.kind, game.clock);
      const height = ws.kind === 'priest' ? 91 : ws.kind === 'warrior' ? 73 : 66;
      const name = advanced ? '高级兵营' : WORKSHOPS[ws.kind].name;
      caption(game, p, name + (ws.tools ? ' · ' + ws.tools : ''), TEXT, height);
    }, 68);
    if (game.bank) add(game.bankLocation, p => { art.lodge(c, p, 'merchant'); caption(game, p, '商人银行', '#d8b3d4', 66); }, 62);
    for (const site of game.herds) if (site.animal) add(site.animal, p => art.animal(c, p, site.animal, game.clock));
    for (const material of game.map.materials) if (!material.taken) add(material, p => {
      art.relic(c, p, game.clock);
      caption(game, p, PARTS.explore, '#debef8', 63);
    }, 38);
    for (const tower of game.towers.values()) add(tower, p => {
      const rank = tower.rank || 1;
      art.tower(c, p, rank);
      const note = interaction?.kind === 'tower' && interaction.site === tower ? interaction.label : rank + ' 级弓塔';
      caption(game, p, note, GOLD, rank === 1 ? 70 : 82);
      if (tower.hp < tower.maxHp) {
        art.rect(c, p.x - 15, p.y - 54, 30, 3, '#53323d');
        art.rect(c, p.x - 15, p.y - 54, 30 * clamp(tower.hp / tower.maxHp, 0, 1), 3, '#edbb83');
      }
    }, 34);
    for (const cart of game.siegeCarts) add(cart, p => {
      art.siegeCart(c, p, cart, game.clock);
      caption(game, p, (cart.rank || 1) + ' 级攻城车', GOLD, 92);
      if (cart.hp < cart.maxHp) {
        art.rect(c, p.x - 18, p.y - 81, 36, 4, '#53323d');
        art.rect(c, p.x - 18, p.y - 81, 36 * clamp(cart.hp / cart.maxHp, 0, 1), 4, '#edbb83');
      }
    }, 63);
    if (game.dragon && game.dragon.arrival <= 5.5) add(game.dragon.landing || game.camp, p => {
      const descent = game.dragon.arrival / 5.5;
      const faceCamp = (game.dragon.landing?.x ?? game.camp.x) >= game.camp.x;
      const baseline = game.dragon.landing ? p : { x: p.x + 111, y: p.y + 32 };
      const approach = clamp(1 - descent / 0.28, 0, 1);
      art.dragon(c, { x: baseline.x + (faceCamp ? 1 : -1) * descent * 234, y: baseline.y - descent * 144 },
        game.clock, descent > 0 ? 'flight' : 'landed', faceCamp, approach * approach * (3 - 2 * approach));
    });
    for (const item of game.loot) add(item, p => {
      if (item.kind === 'battle') {
        art.icon(c, PART_ICONS.battle, p.x - 10, p.y - 20, 2, ['#ffc5bb', '#d57083', '#743e5b']);
        return caption(game, p, PARTS.battle, '#ffc5bb', 29);
      }
      if (item.kind === 'tokens') return art.crystal(c, p, game.clock, item.amount);
      // the king's coins: drawn by the spill effect until they settle, then lying where they landed
      if (item.age !== undefined && item.age < COIN_SETTLE) return;
      const seed = coinSeed(item);
      restSpots(item).forEach((spot, i) => groundCoin(game, c, p, seed, i, spot.x, spot.y));
    });
    for (const person of game.residents) add(person, p => {
      art.actor(c, p, person, person.merchant ? 'merchant' : person.role === 'priest' ? 'chaplain' : person.role, game.clock);
      const badge = { hunter: 'bow', scatter: 'sword', shield: 'shield', assassin: 'sword', darkMage: 'staff', ward: 'shield' }[person.specialty];
      if (badge) art.icon(c, badge, p.x - 4, p.y + 1, 0.9, person.specialty === 'assassin' ? ['#f3d3c9', '#aa7891', '#53384e'] : undefined);
      if (person.wardTime > 0 && person.ward > 0) art.ellipse(c, p.x, p.y - 15, 16, 21, null, '#c7e3a3');
      if (person.grace) art.ellipse(c, p.x, p.y + 3, 15, 4, '#f4eaa130', '#f4eaa1');
    }, 21);
    for (const enemy of game.enemies) {
      if (enemy.doomCore) {
        add(enemy, p => struck(game, enemy, p, at => drawCore(game, at, enemy)), 30);
        continue;
      }
      const elite = enemy.kind === 'cyclops';
      const profile = enemy.boss || elite ? art.bossProfile(enemy) : null;
      if (enemy.pounce && game.exploration.has(enemy.pounce)) {
        const at = game.screen(enemy.pounce);
        if (!profile) line(c, game.screen(enemy), at, '#e9a47c88', 2);
        circle(game, enemy.pounce, profile ? 34 : 28, '#ee8675', '#e1656238');
      }
      if (enemy.clubStrike && game.exploration.has(enemy.clubStrike)) {
        circle(game, enemy.clubStrike, threats.BREAKER.strikeRadius, '#f3b183', '#ae684438');
      }
      if (enemy.clubImpact && game.exploration.has(enemy.clubImpact)) {
        const motion = 1 - enemy.clubImpact.time / 0.3;
        const at = game.screen(enemy.clubImpact);
        const dust = motion * 17;
        art.rect(c, at.x - 4 - dust, at.y - 5 - dust * 0.4, 5, 3, '#d5aa88');
        art.rect(c, at.x + dust, at.y - 9 - dust * 0.55, 4, 2, '#f1ca92');
        circle(game, enemy.clubImpact, 8 + dust, '#f2b17a88');
      }
      if (enemy.ashBomb && game.exploration.has(enemy.ashBomb)) {
        circle(game, enemy.ashBomb, enemy.ashBomb.size, '#e0c4ac', '#82748442');
        const t = clamp(1 - enemy.ashBomb.left / 1.1, 0, 1);
        const start = game.screen(enemy, 18), end = game.screen(enemy.ashBomb);
        const x = start.x + (end.x - start.x) * t;
        const y = start.y + (end.y - start.y) * t - 55 * Math.sin(t * Math.PI);
        art.rect(c, x - 3, y - 3, 7, 6, '#544a56');
        art.rect(c, x - 2, y - 3, 4, 2, '#cbb193');
      }
      if (enemy.smash && game.exploration.has(enemy.smash)) {
        circle(game, enemy.smash, enemy.smash.size, '#efaf79', enemy.smash.left < 0.52 ? '#da745b66' : '#b95c4c39');
      }
      if (enemy.shock && game.exploration.has(enemy.shock)) circle(game, enemy.shock, 18 + 82 * (0.35 - enemy.shock.time), '#eabc8980');
      const before = entries.length;
      add(enemy, p => {
        if (enemy.rooting > 0) art.sporeRoots(c, p, enemy.rooting / 7);
        struck(game, enemy, p, at => art.actor(c, at, enemy, profile ? 'boss' : 'enemy', game.clock));
        if (enemy.starSeal) {
          const y = p.y + (profile ? 15 : 5), color = enemy.starSeal.silence > 0 ? '#eed0ff' : '#b2a0eb';
          art.rect(c, p.x - 6, y - 1, 13, 3, color);
          art.rect(c, p.x - 1, y - 5, 3, 11, color);
          art.rect(c, p.x - 1, y - 1, 3, 3, '#fff0fa');
        }
        if (enemy.rally > 0) art.rect(c, p.x - 5, p.y + 1, 10, 2, '#c2ea98');
        if (enemy.shield > 0) {
          art.ellipse(c, p.x, p.y - (profile ? 27 : 14), profile ? 33 : 16, profile ? 32 : 18, '#beaef316', '#c8a3eb');
        }
        if (enemy.wallCharge > 0 || enemy.rooting > 0) {
          const progress = enemy.wallCharge / (profile ? 1.9 : threats.BREAKER.wallWindup) || enemy.rooting / 7;
          const y = profile ? 9 : enemy.kind === 'breaker' ? -63 : -38;
          art.rect(c, p.x - 11, p.y + y, 22 * Math.min(1, progress), 3, '#ffb872');
        }
        if (profile) {
          let state = '';
          if (enemy.smash) state = ' · 蓄力';
          else if (enemy.retreatTime > 0) state = ' · 撤退';
          else if (elite && enemy.eyeOpen > 0) state = ' · 破绽';
          else if (enemy.finalBoss && game.raid?.hazard) state = ' · ' + game.raid.hazard.name;
          else if (enemy.doomBoss && game.doom?.hazard) state = ' · ' + game.doom.hazard.name;
          caption(game, p, threats.monsterName(enemy) + state, '#ffc5ae', profile.label);
        }
      }, profile?.floorShadow || (enemy.flying ? 13 : enemy.kind === 'breaker' ? 42 : enemy.kind === 'scout' ? 33 : 23));
      // fliers are up in the air: draw them over the walls and people in front of them
      if (enemy.flying && entries.length > before) entries[entries.length - 1].y += 70;
      if (enemy.cover?.hp > 0) add(enemy.cover, p => art.coffin(c, p, true, enemy.cover.angle), 22);
    }
    for (const field of game.ashFields) {
      if (!game.exploration.has(field)) continue;
      circle(game, field, field.size, '#c6b6ac85', '#65586e45');
      const p = game.screen(field);
      for (let i = 0; i < 10; i++) {
        const h = Math.floor((game.clock * 7 + i * 3) % 17);
        art.rect(c, p.x + (i * 29 % 61) - 30, p.y + (i * 11 % 21) - h, 4, 3, '#c6b6ac76');
      }
    }
    if (game.mountSite) add(game.mountSite, p => {
      art.horse(c, p, game.mountSite, game.clock);
      caption(game, p, '黑马 · ' + RIDING.cost + ' 金', GOLD, 88);
    }, 69);
    if (game.elemental?.hp > 0) add(game.elemental, p => {
      const spirit = game.elemental;
      art.earthSpirit(c, p, spirit, game.clock);
      if (spirit.grace) art.ellipse(c, p.x, p.y + 3, 20, 6, '#f4eaa130', '#f4eaa1');
      caption(game, p, '大地精灵', '#d0e6b5', 56);
      art.rect(c, p.x - 16, p.y - 47, 32, 4, '#383e42');
      art.rect(c, p.x - 16, p.y - 47, 32 * clamp(spirit.hp / spirit.maxHp, 0, 1), 4, '#adce91');
    }, 34);
    add(game.player, p => {
      if (game.hasMount) art.mountedKing(c, p, game.player, game.clock, game.galloping);
      else art.actor(c, p, game.player, 'player', game.clock);
      if (game.player.grace) art.ellipse(c, p.x, p.y + 4, game.hasMount ? 29 : 16, 5, '#f4eaa130', '#f4eaa1');
    }, game.hasMount ? 69 : 25);
    entries.sort((a, b) => a.y - b.y);
    for (const entry of entries) entry.render();
    drawWetFootsteps(game);
    drawCrystalPickups(game);
    for (const zone of game.raid?.hazard?.zones || []) raidZone(game, zone, false);
    for (const zone of game.raid?.impact?.zones || []) raidZone(game, zone, true);
    for (const zone of game.doom?.hazard?.zones || []) raidZone(game, zone, false);
    for (const zone of game.doom?.impact?.zones || []) raidZone(game, zone, true);
    const barrage = game.raid?.barrage;
    if (barrage && game.exploration.has(barrage)) circle(game, barrage, barrage.size, '#efae69', '#efae6936');
    for (const cart of game.raid ? [] : game.siegeCarts) {
      const blast = cart.blast;
      if (blast && game.exploration.has(blast)) circle(game, blast, blast.size, '#efae69', '#efae6936');
    }
    const rally = game.raid?.rally;
    if (rally?.time > 0) circle(game, rally, 22, '#dddb9b', '#afa75d4a');
    for (const { zone, spell } of visibleSpells) {
      if (zone.key === 'KeyE') drawWhirlwind(game, zone, spell);
      else if (zone.key === 'KeyQ') drawLightning(game, zone, spell);
    }
    for (const shot of game.shots) if (game.exploration.has(shot)) {
      if (shot.arrow) { drawArrow(game, shot); continue; }
      const height = (shot.wallPass === undefined ? 20 : 35) + (shot.mounted ? 40 * clamp((shot.life - 0.6) / 0.15, 0, 1) : 0);
      const p = game.screen(shot, height);
      const tail = game.screen({ x: shot.x - shot.vx * 0.027, y: shot.y - shot.vy * 0.027 }, height);
      line(c, tail, p, shot.color, shot.spell || shot.hostile ? 4 : 2);
      if (shot.hostile) {
        art.rect(c, p.x - 3, p.y - 3, 7, 7, '#aa61d0'); art.rect(c, p.x - 1, p.y - 1, 3, 3, '#f7c7fa');
      } else if (shot.spell) {
        art.rect(c, p.x - 3, p.y - 3, 7, 7, '#b48dff'); art.rect(c, p.x - 2, p.y - 1, 5, 3, '#f6dcff');
      }
    }
    for (const effect of game.effects) {
      if (!game.exploration.has(effect.from) || !game.exploration.has(effect.to)) continue;
      if (effect.kind === 'stone') drawSiegeStone(game, effect);
      else if (effect.kind && STRIKES[effect.kind]) STRIKES[effect.kind](game, effect, clamp(1 - effect.life / effect.duration, 0, 1));
      else line(c, game.screen(effect.from, 18), game.screen(effect.to, 11), effect.color, 2);
    }
    lighting(game, visibleSpells);
    flushCaptions(game);
    const vignette = c.createLinearGradient(0, 82, 0, 600);
    vignette.addColorStop(0, '#10211d88'); vignette.addColorStop(0.38, '#10211d00'); vignette.addColorStop(0.86, '#10211d00'); vignette.addColorStop(1, '#101c18b5');
    c.fillStyle = vignette; c.fillRect(0, 0, 960, 600);
    if (game.state === 'playing' && !game.modal) drawResidentMarkers(game, interaction);
    for (const alert of game.wallAlerts.values()) {
      if (!game.exploration.has(alert)) continue;
      const at = game.screen(alert), breach = alert.kind === 'breach';
      const color = breach ? '#ff9c80' : '#f3c477';
      art.ellipse(c, at.x, at.y, breach ? 22 : 18, 7, '#6e373448', color);
      if (breach) {
        art.rect(c, at.x - 11, at.y - 10, 4, 3, color);
        art.rect(c, at.x + 7, at.y - 10, 4, 3, color);
      }
      caption(game, at, breach ? '防线破口' : '工事告急', color, breach ? 22 : 56);
    }
    if (game.nightPost && game.exploration.has(game.nightPost)) {
      const at = game.screen(game.nightPost);
      art.ellipse(c, at.x, at.y, 22, 8, '#85cbff27', '#9ed8ff');
      art.icon(c, 'shield', at.x - 7, at.y - 17, 1.5);
    }
    if (game.hasMount && game.mountStamina < RIDING.endurance) {
      const p = game.screen(game.player);
      const stamina = Math.floor(30 * game.mountStamina / RIDING.endurance);
      art.rect(c, p.x - 16, p.y + 10, 32, 4, '#2e2926');
      art.rect(c, p.x - 15, p.y + 11, stamina, 2, game.player.mountResting ? '#d89675' : '#ebcb87');
    }
    if (preview?.line) {
      // the wall from the chosen start: tiles to be planned in green, tiles that cannot be in red,
      // and the start point outlined in gold
      // gates the line will lay where it crosses a road are shown in gold
      for (const [list, fill, edge] of [[preview.plans, '#83c87155', '#b8e7a0'], [preview.skipped, '#b94f4d55', '#ef9f87']]) {
        for (const { i, tiles, along } of list) {
          for (const tile of along ? tiles : [i]) {
            const at = game.local(center(tile));
            plane(c, at.x - SIZE / 2, at.y - SIZE / 2, SIZE, SIZE, 0, along ? '#e8c46a66' : fill, along ? '#f6dc8f' : edge);
          }
        }
      }
      if (preview.defense?.gaps?.length) {
        const pulse = Math.sin(game.clock * 5) > 0;
        for (const i of preview.defense.gaps) {
          const at = game.local(center(i));
          plane(c, at.x - SIZE / 2, at.y - SIZE / 2, SIZE, SIZE, 0, pulse ? '#ff5243a1' : '#a32f2966', '#ff9384');
          const p = game.screen(center(i));
          game.text('!', p.x, p.y, 19, '#ffede0', 'center', '900');
        }
      }
      if (preview.to >= 0 && preview.to < game.nav.length) {
        const cursor = game.local(center(preview.to));
        plane(c, cursor.x - SIZE / 2, cursor.y - SIZE / 2, SIZE, SIZE, 0, null, preview.snapped ? '#fff2a1' : '#fff4d9');
        if (preview.snapped) plane(c, cursor.x - 5, cursor.y - 5, 10, 10, 0, '#ffdb80');
      }
      if (preview.from >= 0 && preview.from < game.nav.length) {
        const corner = game.local(center(preview.from));
        plane(c, corner.x - SIZE / 2 + 3, corner.y - SIZE / 2 + 3, SIZE - 6, SIZE - 6, 0, null, '#f3d27a');
      }
      return;
    }
    if (!aiming || game.spellAiming) return;
    const edge = preview ? (preview.problem ? '#ef9f87' : '#b8e7a0') : '#e5c5b5';
    const fill = preview?.problem ? '#b94f4d55' : '#83c87155';
    if (game.buildMode === 'field' && preview?.tiles?.length) {
      const origin = preview.tiles[0], at = game.local(center(origin));
      if (!preview.problem) {
        drawFarmGarden(game, game.farmCenter(origin), 0.65);
        c.save();
        c.globalAlpha = 0.65;
        art.farmhouse(c, game.screen(farmDoor(origin)));
        c.restore();
      }
      dashed(c, at.x - SIZE / 2, at.y - SIZE / 2, SIZE * 2, SIZE * 2, edge, fill);
    } else if (preview?.i >= 0 && preview.i < game.nav.length) {
      for (const tile of preview.tiles || [preview.i]) {
        const at = game.local(center(tile));
        plane(c, at.x - SIZE / 2, at.y - SIZE / 2, SIZE, SIZE, 0, fill, edge);
      }
    } else if (preview?.person) {
      const at = game.screen(preview.person);
      art.ellipse(c, at.x, at.y, 17, 7, fill, edge);
    } else art.ellipse(c, game.pointer.x, game.pointer.y, 5, 5, null, edge);
  }

  root.LongNightWorldView = { world, coinSprite, coinGlow };
})(globalThis);
