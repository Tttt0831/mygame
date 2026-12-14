(function (root) {
  'use strict';

  // The reckoning (2026-12-14, see DOOM in rules.js). A campaign cannot be farmed forever: on the night of the
  // doom day the lord of the nearest main lair marches on the camp carrying the lair's core. It smashes through
  // walls and towers on its way; when it falls the core drops where it stood and keeps calling monsters until
  // it is broken. Breaking it wins the chapter. Ordinary raids and blood-moon waves pause while it lasts.
  const { clamp, distance } = root.LastStandMap;
  const { closest, angleTo } = root.LongNightGeometry;
  const { DOOM } = root.LongNightRules;
  const threats = root.LastStandThreats;
  const expedition = root.LongNightExpedition;
  const impact = root.LongNightImpact;
  const SIEGE_SKILL = '崩城';

  // the doom day, or null where it does not apply (the tutorial and the scripted first four story chapters)
  function day(game) {
    if (game.tutorial || game.stage && game.stage.goal !== 'evacuate') return null;
    return game.stage?.doomDay || DOOM.day;
  }

  function active(game) { return !!game.doom?.active; }

  function lair(game) {
    const main = game.map.nests.filter(nest => !nest.minor);
    return closest(game.camp, main.length ? main : game.map.nests);
  }

  function boss(game) { return game.enemies.find(e => e.doomBoss && e.hp > 0); }

  function core(game) { return game.enemies.find(e => e.doomCore && e.hp > 0); }

  function escort(game, share) {
    const nest = lair(game);
    if (!nest) return;
    const count = Math.max(4, Math.round(root.LongNightRules.bloodWaveSize(game.day) * share * (game.stage?.raidScale || 1)));
    const roles = game.assaultRoster(), spawn = threats.entry(nest, game.camp), flank = threats.entry(nest, game.camp, spawn);
    const wave = [];
    for (let i = 0; i < count; i++) {
      const kind = roles[i % roles.length];
      const enemy = threats.makeEnemy(game, kind === 'scout' ? flank : spawn, kind);
      if (!enemy) break;
      enemy.doomEscort = true;
      wave.push(enemy);
    }
    threats.fanWave(game, wave, spawn);
  }

  function spawnBoss(game) {
    const nest = lair(game);
    if (!nest) return null;
    const profile = game.bossProfile(nest);
    const lord = threats.makeEnemy(game, threats.entry(nest, game.camp), profile.kind, null, null, profile);
    if (!lord) return null;
    const rule = expedition.BOSS_RULES[lord.kind];
    lord.doomBoss = true;
    lord.hp = lord.maxHp = Math.round(rule.hp * DOOM.bossScale * (game.stage?.hp || 1));
    lord.speed = DOOM.speed;
    lord.strength = Math.max(4, Math.round(4 * (game.stage?.damage || 1)));
    lord.heavy = true;
    return lord;
  }

  function start(game) {
    const lord = spawnBoss(game);
    if (!lord) return;
    game.doom = { active: true, stage: 'march', escortWait: DOOM.escortEvery, pattern: 6, skillIndex: 0, summonWait: DOOM.coreSummon };
    escort(game, DOOM.escortFirst);
    game.notice(lord.title + '携巢心亲征 · 击倒它，再摧毁它掉下的巢心');
    game.soundCue = 'dusk';
    impact.blow(game, null, 0.5, 0, 'roar');
  }

  // called at every nightfall
  function nightfall(game) {
    const when = day(game);
    if (when === null || game.doom || game.day < when || game.dragon) return;
    start(game);
  }

  function targets(game, lord) {
    const people = [game.player, ...game.residents].filter(p => p.hp > 0 && distance(p, lord) < 260);
    const towers = [...game.towers.values()].filter(t => t.hp > 0 && distance(t, lord) < 260);
    return { people, towers };
  }

  function nearbyWalls(game, at, size) {
    const roots = new Set();
    for (const [i, wall] of game.walls) {
      if (wall.temporary || distance(wall, at) > size) continue;
      roots.add(wall.gateId ?? i);
    }
    return [...roots].map(i => game.walls.get(i)).filter(Boolean);
  }

  function prepare(game, doom, lord) {
    const { people, towers } = targets(game, lord);
    const walls = nearbyWalls(game, lord, 100);
    const third = doom.skillIndex % 3 === 2;
    // every third cast it brings the walls and towers round it down, if there are any in reach
    if (third && (walls.length || towers.some(t => distance(t, lord) < 100))) {
      doom.hazard = { zones: [{ x: lord.x, y: lord.y, size: 100 }], damage: 4, windup: 2.2, siege: true, name: SIEGE_SKILL };
    } else {
      const victim = closest(lord, people, p => lord.kind !== 'breaker' ? p.role !== 'warrior' : p.role === 'warrior') ||
        closest(lord, people) || closest(lord, towers);
      if (!victim) return false;
      const other = lord.kind === 'priest' && closest(lord, people, p => p !== victim && distance(p, victim) > 59);
      const next = doom.skillIndex % 2;
      const rule = expedition.BOSS_RULES[lord.kind];
      doom.hazard = { ...expedition.prepareSkill(lord, victim, other, next), name: rule.skills[next] };
      lord.angle = angleTo(lord, victim);
    }
    doom.skillIndex++;
    doom.pattern = lord.stunned = doom.hazard.windup;
    lord.walking = false;
    game.animate(lord, lord.kind === 'priest' ? 'cast' : 'slash', doom.pattern);
    game.notice(doom.hazard.name + (doom.hazard.siege ? ' · 城墙与塔将受重创' : ' · 看地面预警躲避'));
    return true;
  }

  function release(game, doom, lord) {
    const cast = doom.hazard, damage = cast.damage * DOOM.damageScale * (game.stage?.damage || 1);
    const hit = unit => cast.zones.some(zone => expedition.inHazard(unit, zone));
    for (const unit of [game.player, ...game.residents, ...game.siegeCarts, game.elemental]) {
      if (!(unit?.hp > 0) || unit.invuln > 0 || !hit(unit)) continue;
      game.hurt(unit, damage);
      if (unit === game.player) unit.invuln = 0.65;
    }
    for (const tower of [...game.towers.values()]) if (tower.hp > 0 && hit(tower)) game.hurt(tower, cast.siege ? damage * 2.5 : damage);
    if (cast.siege) for (const wall of nearbyWalls(game, cast.zones[0], cast.zones[0].size)) game.attackWall(lord, wall, 0, DOOM.siegeDamage);
    if (cast.corrupt) for (const zone of cast.zones) game.ashFields.push({ ...zone, time: 4 });
    // unlike the expedition, a dive only strikes: leaping to the mark would carry the lord over the walls
    const at = cast.zones[0];
    doom.impact = { zones: cast.zones, time: 0.35 };
    doom.hazard = null;
    lord.stunned = 0.8;
    const rule = expedition.BOSS_RULES[lord.kind];
    doom.pattern = rule.recovery * (lord.hp < lord.maxHp * 0.35 ? 0.75 : 0.9);
    impact.blow(game, at, cast.siege ? 0.75 : 0.55, 0.09, 'slam');
  }

  function update(game, dt) {
    const doom = game.doom;
    if (!doom) return;
    if (doom.impact && (doom.impact.time -= dt) <= 0) doom.impact = null;
    if (!doom.active) return;
    // the night does not end until the core is broken
    if (game.night && game.phaseLeft < 15) game.phaseLeft = 15;
    if (doom.stage === 'march') {
      const lord = boss(game) || spawnBoss(game);
      if (!lord) return;
      if ((doom.escortWait -= dt) <= 0) {
        doom.escortWait = DOOM.escortEvery;
        escort(game, DOOM.escortNext);
      }
      if ((doom.pattern -= dt) > 0) return;
      if (doom.hazard) release(game, doom, lord);
      else if (!prepare(game, doom, lord)) doom.pattern = 1;
    } else if (doom.stage === 'core') {
      const heart = core(game) || dropCore(game, game.camp);
      if ((doom.summonWait -= dt) > 0) return;
      doom.summonWait = DOOM.coreSummon;
      const wave = [];
      for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI / 2 + game.clock, at = { x: heart.x + Math.cos(angle) * 30, y: heart.y + Math.sin(angle) * 30 };
        const enemy = threats.makeEnemy(game, game.nav.open(at.x, at.y, 10) ? at : heart, i % 2 ? 'scout' : 'grunt');
        if (enemy) wave.push(enemy);
      }
      if (wave.length) game.notice('巢心召来 ' + wave.length + ' 只怪物 · 尽快击碎它');
    }
  }

  function dropCore(game, at) {
    const spot = game.nav.open(at.x, at.y, 10) ? at : game.nav.nearestOpen(at, 10) || game.camp;
    const hp = Math.round(DOOM.coreHp * (game.stage?.hp || 1));
    const heart = { x: spot.x, y: spot.y, kind: 'core', doomCore: true, hp, maxHp: hp, strength: 0, speed: 0, angle: 0,
      cooldown: 0, home: { x: spot.x, y: spot.y }, nest: null, pursuer: null, threatTier: 0, title: '巢心' };
    game.enemies.push(heart);
    return heart;
  }

  // every monster that dies passes through here
  function fell(game, enemy) {
    const doom = game.doom;
    if (!doom?.active) return;
    if (enemy.doomBoss && doom.stage === 'march') {
      doom.stage = 'core';
      doom.hazard = null;
      doom.summonWait = DOOM.coreSummon;
      dropCore(game, enemy);
      game.notice((enemy.title || '巢主') + '倒下了 · 巢心落地，击碎它就能终结长夜');
      impact.blow(game, enemy, 0.8, 0.22, 'slam');
    } else if (enemy.doomCore && doom.stage === 'core') {
      doom.stage = 'won';
      doom.active = false;
      for (const other of game.enemies) if (other !== enemy && !other.flying) other.retreated = true;
      game.stageClear = 4;
      game.notice('巢心破碎 · 怪物四散溃逃，长夜终结');
      impact.blow(game, enemy, 1, 0.3, 'crash');
    }
  }

  // a save made mid-march or mid-core may have lost the transient cast
  function restore(game) {
    const doom = game.doom;
    if (!doom) return;
    doom.hazard = doom.impact = null;
    doom.pattern = Math.max(doom.pattern || 0, 3);
  }

  // top-bar line: the countdown before, the objective during
  function status(game) {
    const when = day(game), doom = game.doom;
    if (doom?.active) return doom.stage === 'core' ? '终局 · 击碎巢心' : '终局 · 击倒亲征的巢主';
    if (when === null || doom) return null;
    const left = when - game.day;
    if (left > DOOM.warn) return null;
    return left > 0 ? '巢主亲征 · ' + left + ' 天后' : '巢主今夜亲征';
  }

  // the big bar under the top bar during the fight
  function bar(game) {
    if (!game.doom?.active) return null;
    const target = game.doom.stage === 'core' ? core(game) : boss(game);
    return target ? { name: game.doom.stage === 'core' ? '巢心' : target.title || '巢主', hp: Math.max(0, target.hp), maxHp: target.maxHp,
      cast: game.doom.hazard?.name || null, ratio: clamp(target.hp / target.maxHp, 0, 1) } : null;
  }

  root.LongNightDoom = { day, active, start, nightfall, update, fell, restore, status, bar, boss, core, SIEGE_SKILL };
})(globalThis);
