(function (root) {
  'use strict';

  const { PARTS, WORKSHOPS, RIDING, SPELLS, CRYSTAL_PICKUP_RADIUS, CRYSTAL_PICKUP_FLIGHT, CRYSTAL_PICKUP_FLASH,
    residentMaxHp, residentName, residentIdentity } = root.LongNightRules;
  const { GOLD, TEXT, CAMP_NAMES, PART_ICONS } = root.LongNightTheme;
  const threats = root.LastStandThreats;
  const { COLS, SIZE, index, cell, center, clamp, distance } = root.LastStandMap;
  const { plane, line, project } = root.LastStandArena;
  const art = root.LastStandRealmArt;
  const groundStyles = new WeakMap();
  const wetFootsteps = new WeakMap();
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

  function drawCrystalPickups(game) {
    const c = game.ctx, king = game.screen(game.player, game.hasMount ? 53 : 28);
    let count = 0, flash = 0;
    for (const pickup of game.crystalPickups) {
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

  function terrain(game, queue) {
    const c = game.ctx, from = game.worldPoint(-90, 55), to = game.worldPoint(1040, 650);
    const x0 = clamp(Math.floor(from.x / SIZE), 0, COLS - 1), x1 = clamp(Math.floor(to.x / SIZE), 0, COLS - 1);
    const lastRow = game.map.rows - 1;
    const y0 = clamp(Math.floor(from.y / SIZE), 0, lastRow), y1 = clamp(Math.floor(to.y / SIZE), 0, lastRow);
    if (!groundStyles.has(game.map)) groundStyles.set(game.map, []);
    const styles = groundStyles.get(game.map);
    const known = (col, row) => col < 0 || row < 0 || col >= COLS || row > lastRow ||
      game.exploration.has(center(index(col, row)));
    for (let row = y0; row <= y1; row++) {
      for (let col = x0; col <= x1; col++) {
        const i = index(col, row), seed = (col * 93 + row * 183 + (col ^ row) * 97) % 127;
        const pos = center(i);
        const p = game.local(pos);
        if (!game.exploration.has(pos)) {
          unexploredTile(c, p, seed);
          continue;
        }
        const at = game.screen(pos);
        const path = pathAt(game, pos);
        styles[i] ??= art.groundStyle(col, row, seed);
        art.groundTile(c, p, at, seed, path, game.defenseArea.has(i), styles[i], game.clock);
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
    for (const tower of game.towers.values()) add(tower, 40, 74, 0.85, '255,170,90');
    for (const farm of game.farms.values()) add(game.farmCenter(farm.cell), 12, 44, 0.6);
    for (const site of game.map.refugees) add(site, 8, 50, 0.7, '255,150,70');
    for (const relic of game.map.materials) if (!relic.taken) add(relic, 12, 46, 0.8, '170,140,255');
    add(game.player, 16, game.hasMount ? 92 : 80, 0.95);
    for (const person of game.residents) if (person.hp > 0) add(person, 12, person.role === 'priest' ? 40 : 28, 0.55);
    if (game.elemental?.hp > 0) add(game.elemental, 16, 40, 0.6, '160,220,140');
    for (const item of game.loot) if (item.kind === 'tokens') add(item, 6, 30, 0.7, '190,140,255');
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

  function world(game, aiming, preview, interaction) {
    const c = game.ctx, entries = [];
    captionQueue = [];
    c.fillStyle = '#0f1716'; c.fillRect(0, 0, 960, 600);
    function add(point, draw, shade = 0) {
      if (!game.exploration.has(point)) return;
      const p = game.screen(point);
      if (p.x < -107 || p.x > 1067 || p.y < 39 || p.y > 638) return;
      if (shade) art.shadow(c, p, shade, 9);
      entries.push({ y: point.y, render: () => draw(p) });
    }
    terrain(game, add);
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
    if (game.crystalPickups.length || game.loot.some(item => item.kind === 'tokens' && distance(item, game.player) < CRYSTAL_PICKUP_RADIUS + 45)) {
      circle(game, game.player, CRYSTAL_PICKUP_RADIUS, '#c9a5ee6e');
    }
    if (game.exploration.has(game.camp) && distance(game.camp, game.player) < 1000) {
      const camp = game.local(game.camp), half = game.territory;
      plane(c, camp.x - half, camp.y - half, half * 2, half * 2, 0, '#efd89608', '#e7c88f99');
    }
    for (const n of game.map.nests) if (game.exploration.has(n) && distance(n, game.player) < 1080) {
      circle(game, n, threats.radius(n), n.hp <= 0 ? '#716a7442' : n.alert ? '#ef9475' : '#aa7787a3', n.hp > 0 ? n.alert ? '#b75d6c22' : '#b75d6c12' : null);
      add(n, p => {
        art.cave(c, p, { destroyed: n.hp <= 0, alarm: n.alert, clock: game.clock });
        const state = n.hp <= 0 ? '修复中' : (game.coreDefended(n) ? '核心受保护' : '核心暴露') + ' · ' + Math.ceil(n.hp);
        caption(game, p, ['裂岩魔窟', '暮翼魔窟', '腐冠魔窟'][n.id - 1] + ' · ' + state, '#e4af9c', 96);
      });
    }
    for (const nest of game.satelliteNests) add(nest, p => {
      const stage = nest.stage || 1;
      art.satellite(c, p, stage);
      caption(game, p, `孢囊小巢 ${stage} 阶 · ${Math.ceil(nest.hp)}`, '#cad3a5', 39 + (stage - 1) * 8);
    }, 27);
    for (const farm of game.farms.values()) {
      add(game.farmCenter(farm.cell), p => {
        const building = farm.buildLeft > 0;
        c.globalAlpha = building ? 0.52 : 1;
        art.farmhouse(c, p, farm.rank);
        c.globalAlpha = 1;
        if (building) caption(game, p, '搭建农舍 · ' + Math.ceil(farm.buildLeft) + ' 秒', GOLD, 58);
        else if (interaction?.kind === 'farm' && interaction.site === farm) caption(game, p, interaction.label, GOLD, 58);
      }, 32);
    }
    for (const job of game.plans.values()) add(job, p => {
      c.globalAlpha = 0.43;
      if (job.kind === 'clear') art.icon(c, 'clear', p.x - 8, p.y - 26, 1.6);
      else if (WORKSHOPS[job.kind]) art.lodge(c, p, job.kind);
      else if (job.kind === 'siege') art.siegeCart(c, p);
      else if (job.kind === 'barracksUpgrade') art.icon(c, 'build', p.x + 24, p.y - 10, 1.4);
      else if (job.kind === 'gate') {
        for (const tile of job.tiles || [job.cell]) art.wall(c, game.screen(center(tile)),
          { rank: 1, gate: tile === job.cell, gatePost: tile !== job.cell, closed: game.nav.gatesClosed });
      } else if (job.kind === 'farm') {
        const house = game.screen(game.farmCenter(job.cell));
        art.farmhouse(c, house, job.targetRank || 2);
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
    if (game.siegeCart) add(game.siegeCart, p => {
      const cart = game.siegeCart;
      art.siegeCart(c, p, cart, game.clock);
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
      art.rect(c, p.x - 3, p.y - 5, 6, 6, GOLD);
      art.rect(c, p.x - 1, p.y - 7, 2, 10, '#f5dacc');
    });
    for (const person of game.residents) add(person, p => {
      art.actor(c, p, person, person.merchant ? 'merchant' : person.role === 'priest' ? 'chaplain' : person.role, game.clock);
      const badge = { hunter: 'bow', scatter: 'sword', shield: 'shield', assassin: 'sword', darkMage: 'staff', ward: 'shield' }[person.specialty];
      if (badge) art.icon(c, badge, p.x - 4, p.y + 1, 0.9, person.specialty === 'assassin' ? ['#f3d3c9', '#aa7891', '#53384e'] : undefined);
      if (person.wardTime > 0 && person.ward > 0) art.ellipse(c, p.x, p.y - 15, 16, 21, null, '#c7e3a3');
      if (person.grace) art.ellipse(c, p.x, p.y + 3, 15, 4, '#f4eaa130', '#f4eaa1');
    }, 21);
    for (const enemy of game.enemies) {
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
      add(enemy, p => {
        if (enemy.rooting > 0) art.sporeRoots(c, p, enemy.rooting / 7);
        art.actor(c, p, enemy, profile ? 'boss' : 'enemy', game.clock);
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
          caption(game, p, threats.monsterName(enemy) + state, '#ffc5ae', profile.label);
        }
      }, profile?.floorShadow || (enemy.kind === 'breaker' ? 42 : enemy.kind === 'scout' ? 33 : 23));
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
    const barrage = game.raid?.barrage;
    if (barrage && game.exploration.has(barrage)) circle(game, barrage, barrage.size, '#efae69', '#efae6936');
    const rally = game.raid?.rally;
    if (rally?.time > 0) circle(game, rally, 22, '#dddb9b', '#afa75d4a');
    for (const { zone, spell } of visibleSpells) {
      if (zone.key === 'KeyE') drawWhirlwind(game, zone, spell);
      else if (zone.key === 'KeyQ') drawLightning(game, zone, spell);
    }
    for (const shot of game.shots) if (game.exploration.has(shot)) {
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
    if (!aiming || game.spellAiming) return;
    const edge = preview ? (preview.problem ? '#ef9f87' : '#b8e7a0') : '#e5c5b5';
    const fill = preview?.problem ? '#b94f4d55' : '#83c87155';
    if (preview?.i >= 0 && preview.i < game.nav.length) {
      for (const tile of preview.tiles || [preview.i]) {
        const at = game.local(center(tile));
        plane(c, at.x - SIZE / 2, at.y - SIZE / 2, SIZE, SIZE, 0, fill, edge);
      }
    } else if (preview?.person) {
      const at = game.screen(preview.person);
      art.ellipse(c, at.x, at.y, 17, 7, fill, edge);
    } else art.ellipse(c, game.pointer.x, game.pointer.y, 5, 5, null, edge);
  }

  root.LongNightWorldView = { world };
})(globalThis);
