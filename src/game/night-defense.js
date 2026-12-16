(function (root) {
  'use strict';

  const { SIZE, COLS, cell, center, distance } = root.LastStandMap;
  const { closest } = root.LongNightGeometry;
  const { attackRange } = root.LongNightRules;
  const stations = new WeakMap();

  function wallLines(game) {
    const cached = stations.get(game.nav);
    if (cached?.version === game.nav.version && cached.level === game.camp.level) return cached.lines;
    const lines = [];
    const access = game.nav.field(game.camp.cell, false, true);
    for (const [tile, wall] of game.walls) {
      if (!game.inTerritory(wall, 3 * SIZE) && !game.defenseArea.has(tile)) {
        if (!game.workSides(tile).some(side => game.defenseArea.has(side))) continue;
      }
      const sides = game.workSides(tile).filter(side => !game.walls.has(side) && access[side] >= 0).map(center);
      const inside = closest(game.camp, sides, p => distance(p, game.camp) < distance(wall, game.camp));
      if (!inside) continue;
      lines.push({ tile, wall, inside, dx: (wall.x - inside.x) / SIZE, dy: (wall.y - inside.y) / SIZE });
    }
    stations.set(game.nav, { version: game.nav.version, level: game.camp.level, lines });
    return lines;
  }

  const sideOf = (line, point) => (point.x - line.wall.x) * line.dx + (point.y - line.wall.y) * line.dy;

  function chooseLine(game, person, post) {
    let access, best, score = Infinity;
    const threats = post ? [] : game.enemies.filter(e => e.hp > 0 && !e.retreated && game.inTerritory(e, 5 * SIZE));
    if (!post && !threats.length) return null;
    for (const line of wallLines(game)) {
      const d = post ? distance(post, line.inside) : distance(person, line.inside);
      if (post ? d > 74 || sideOf(line, post) > 0 : d > 410) continue;
      const contact = post ? null : closest(line.wall, threats, (e, range) => sideOf(line, e) > 12 && range <= 156);
      if (!post && !contact) continue;
      const rank = d + (contact ? distance(contact, line.wall) * 1.4 : 0) + (line.wall.gateId !== undefined ? 6 : 0);
      if (rank >= score) continue;
      access ??= game.nav.field(cell(person.x, person.y), false, true);
      if (access[cell(line.inside.x, line.inside.y)] < 0) continue;
      best = line;
      score = rank;
    }
    return best;
  }

  function wallShot(game, person, target, line) {
    if (game.clearShot(person, target)) return -1;
    if (sideOf(line, target) <= 0) return null;
    const lateral = line.dx ? COLS : 1;
    for (const tile of [line.tile, line.tile - lateral, line.tile + lateral]) {
      if (game.walls.has(tile) && distance(person, center(tile)) <= 64 && game.clearShot(person, target, true, tile)) return tile;
    }
    return null;
  }

  function holdWall(game, person, post, dt) {
    if (post && [...game.wallAlerts.values()].some(alert => alert.kind === 'breach' && distance(alert, post) < 32)) return false;
    const line = chooseLine(game, person, post);
    return !!line && holdLine(game, person, line, dt);
  }

  // ---- quiet-night watch (2026-12-15): with no threat at hand, archers and warriors spread evenly along the walls ----
  const watches = new WeakMap();
  const watchmen = game => game.residents.filter(p => p.hp > 0 && (p.role === 'archer' || p.role === 'warrior' || p.role === 'priest') &&
    !p.carrying && !p.huntReturning && !game.raid?.team.includes(p));

  // the wall sections to watch, in order around the campfire. Only the outer face of the defences counts:
  // a wall whose far side is still inside another ring is left to the ring outside it.
  function watchLines(game) {
    const lines = wallLines(game);
    const outer = lines.filter(line => game.beyondWalls({ x: line.wall.x + line.dx * SIZE, y: line.wall.y + line.dy * SIZE }));
    const angle = line => Math.atan2(line.wall.y - game.camp.y, line.wall.x - game.camp.x);
    return (outer.length ? outer : lines).sort((a, b) => angle(a) - angle(b) || a.tile - b.tile);
  }

  // archers, warriors and priests are each spaced evenly round the ring, warriors half a step and priests
  // a quarter step behind the archers, so every stretch of wall gets a mix and a healer is never far
  function watchPlan(game) {
    const cached = watches.get(game);
    if (cached?.clock === game.clock) return cached.plan;
    const plan = new Map(), lines = watchLines(game), guards = watchmen(game).sort((a, b) => a.id - b.id);
    if (lines.length) for (const [role, phase] of [['archer', 0.5], ['warrior', 0], ['priest', 0.25]]) {
      const team = guards.filter(p => p.role === role);
      team.forEach((p, k) => plan.set(p, lines[Math.floor((k + phase) * lines.length / team.length) % lines.length]));
    }
    watches.set(game, { clock: game.clock, plan });
    return plan;
  }

  function guardWall(game, person, dt) {
    const line = watchPlan(game).get(person);
    if (!line) return false;
    if (person.role === 'priest') return tendLine(game, person, line, dt);
    if (!holdLine(game, person, line, dt)) return false;
    if (person.activity === '沿墙守备') person.activity = '沿墙戒备';
    return true;
  }

  // a priest keeps a few steps back from its stretch of wall, out of reach over the top, and heals from there
  // (healing itself runs every frame in tendWounded). When monsters press a wall nearby it moves behind that one.
  function tendLine(game, person, line, dt) {
    const pressed = chooseLine(game, person, null) || line;
    const offset = (person.id % 3 - 1) * 8;
    const p = { x: pressed.inside.x - pressed.dx * 30 - pressed.dy * offset, y: pressed.inside.y - pressed.dy * 30 + pressed.dx * offset };
    const station = game.nav.open(p.x, p.y, 9, true) ? p : pressed.inside;
    person.watchLine = pressed;
    person.activity = pressed === line ? '墙后照应' : '墙后支援';
    // a dark mage casts its dark flame over the wall it stands behind (2026-12-16), bosses and curse-priests first
    if (person.specialty === 'darkMage' && distance(person, station) <= 23) {
      const range = attackRange(person);
      const reach = (e, d) => e.hp > 0 && !e.retreated && d <= range && castOver(game, person, e) !== null;
      const enemy = closest(person, game.enemies, (e, d) => (e.boss || e.kind === 'priest') && reach(e, d)) ||
        closest(person, game.enemies, reach);
      if (enemy) {
        person.activity = '隔墙施法';
        if (person.cooldown <= 0) game.strike(person, enemy);
        return true;
      }
    }
    if (distance(person, station) > 8) game.travel(person, station, 125, dt);
    return true;
  }

  // casters behind their stretch of wall (dark mage, ward priest) may cast over it, as archers shoot over theirs:
  // -1 for a clear line, the wall tile cast over, or null when the target is out of sight
  function castOver(game, person, target) {
    if (game.clearShot(person, target)) return -1;
    const line = person.watchLine;
    if (!game.night || !line || sideOf(line, target) <= 0) return null;
    const lateral = line.dx ? COLS : 1;
    for (const tile of [line.tile, line.tile - lateral, line.tile + lateral]) {
      if (game.walls.has(tile) && distance(person, center(tile)) <= 84 && game.clearShot(person, target, true, tile)) return tile;
    }
    return null;
  }

  function holdLine(game, person, line, dt) {
    const archer = person.role === 'archer';
    const offset = (person.id % 5 - 2) * 5;
    const row = archer ? -8 : 5;
    const p = { x: line.inside.x + line.dx * row - line.dy * offset, y: line.inside.y + line.dy * row + line.dx * offset };
    const station = game.nav.open(p.x, p.y, 9, true) ? p : line.inside;
    const speed = person.specialty === 'assassin' ? 167 : 137;
    const ready = distance(person, station) <= 23;
    const inside = closest(line.inside, game.enemies, (e, d) => e.hp > 0 && !e.retreated && d < 100 &&
      sideOf(line, e) < -8 && game.clearShot(line.inside, e, true) && !game.beyondWalls(e));
    if (!archer && inside && distance(person, station) <= 64 && distance(person, inside) <= 96) {
      person.activity = '拦截突破的怪物';
      if (distance(person, inside) > attackRange(person) || !game.clearShot(person, inside)) game.travel(person, inside, speed, dt);
      else if (person.cooldown <= 0) game.strike(person, inside);
      return true;
    }
    if (ready || inside && distance(person, inside) < 72) {
      let enemy, pass, score = Infinity;
      const range = attackRange(person);
      for (const e of game.enemies) {
        const d = distance(person, e);
        if (e.hp <= 0 || e.retreated || d > range) continue;
        const permitted = archer && ready ? wallShot(game, person, e, line) :
          (archer ? e === inside : sideOf(line, e) < 0) && game.clearShot(person, e) ? -1 : null;
        if (permitted === null) continue;
        const attackingWall = archer && sideOf(line, e) > 0 && distance(e, line.wall) < 78 &&
          (e.wallCharge > 0 || e.kind === 'breaker' || e.kind === 'cyclops');
        const priority = d - (attackingWall ? 42 : 0);
        if (priority >= score) continue;
        enemy = e;
        pass = permitted;
        score = priority;
      }
      if (enemy) {
        person.activity = archer ? '沿墙射击' : '沿墙守备';
        if (person.cooldown <= 0) {
          const start = game.shots.length;
          game.strike(person, enemy, pass);
          if (pass >= 0) for (let i = start; i < game.shots.length; i++) game.shots[i].wallPass = pass;
        }
        return true;
      }
    }
    person.activity = '沿墙守备';
    if (distance(person, station) > 8) game.travel(person, station, speed, dt);
    return true;
  }

  function recordWallHit(game, wall, tile, previous) {
    if (!game.night || previous <= wall.hp) return;
    const breach = wall.hp <= 0;
    if (!breach && wall.hp > Math.ceil(root.LongNightRules.wallMaxHp(wall) / 3)) return;
    const pending = game.wallAlerts.get(tile);
    game.wallAlerts.set(tile, { x: wall.x, y: wall.y, cell: tile, tiles: wall.tiles || [tile],
      kind: breach ? 'breach' : 'critical', time: breach ? 18 : 6 });
    if (!pending || breach) game.notice((wall.gate ? '营门' : '城墙') + (breach ? '已被攻破' : '告急 · 耐久 ' + wall.hp));
  }

  function updateAlerts(game, dt) {
    for (const [tile, alert] of game.wallAlerts) {
      const wall = game.walls.get(tile);
      const repaired = alert.kind === 'critical' && (!wall || wall.hp > Math.ceil(root.LongNightRules.wallMaxHp(wall) / 3));
      const closed = alert.kind === 'breach' && alert.tiles.every(i => game.nav.blocked(i));
      if ((alert.time -= dt) <= 0 || repaired || closed) game.wallAlerts.delete(tile);
    }
  }

  function approachBreach(game, enemy) {
    if (!game.night || !game.wallAlerts.size) return null;
    const from = cell(enemy.x, enemy.y), campField = game.nav.field(game.camp.cell, false);
    const campDistance = distance(enemy, game.camp);
    let best, steps = Infinity;
    for (const alert of game.wallAlerts.values()) {
      if (alert.kind !== 'breach' || distance(alert, enemy) > 245 || campDistance < distance(alert, game.camp) + 12) continue;
      for (const i of alert.tiles) {
        if (game.nav.blocked(i) || campField[i] < 0) continue;
        const point = center(i);
        if (distance(enemy, point) < 24) continue;
        const access = game.nav.field(i, false)[from];
        const length = access + campField[i];
        if (!(access >= 0) || campField[from] >= 0 && length > campField[from] + 3 || length >= steps) continue;
        best = point;
        steps = length;
      }
    }
    return best;
  }

  root.LongNightDefense = { holdWall, guardWall, watchPlan, castOver, recordWallHit, updateAlerts, approachBreach };
})(globalThis);
