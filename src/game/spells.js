(function (root) {
  'use strict';

  const { cell, center, distance } = root.LastStandMap;
  const { angleTo, closest } = root.LongNightGeometry;
  const { SPELLS, STAFF_RANGE, residentMaxHp } = root.LongNightRules;

  function aim(game, at) {
    const angle = angleTo(game.player, at), range = Math.min(STAFF_RANGE, distance(game.player, at));
    return { x: game.player.x + Math.cos(angle) * range, y: game.player.y + Math.sin(angle) * range };
  }

  function allies(game) {
    return game.elemental ? [game.player, ...game.residents, game.elemental] : [game.player, ...game.residents];
  }

  function barrierPlot(game, target) {
    const tile = cell(target.x, target.y);
    return !game.nav.blocked(tile) && !game.walls.has(tile) && !game.claimed.has(tile) &&
      !game.farmTiles.has(tile) && !game.planAt(tile) && !game.hasOccupant(tile) &&
      !(game.elemental?.hp > 0 && cell(game.elemental.x, game.elemental.y) === tile);
  }

  function cast(game, key, rule, rank, at) {
    if (key === 'bounty') {
      if (game.tokens < rule.crystals) { game.notice('赏金猎人需要 ' + rule.crystals + ' 枚魔晶'); return false; }
      game.tokens -= rule.crystals;
      game.coins += rule.gold;
      game.notice('赏金猎人 · 获得 ' + rule.gold + ' 金币');
      return true;
    }
    let target = aim(game, at);
    if (key === 'barrier') target = center(cell(target.x, target.y));
    if (!game.exploration.has(target) || !game.clearShot(game.player, target)) {
      game.notice('瞄准已探索且能直达的地块');
      return false;
    }
    if (key === 'barrier') {
      if (!barrierPlot(game, target)) { game.notice('临壁需要没有单位和工事的空地'); return false; }
      game.walls.set(cell(target.x, target.y), { ...target, temporary: true, rank: 3,
        time: rule.duration, duration: rule.duration, hp: rule.hp, maxHp: rule.hp });
      game.nav.invalidate();
      return true;
    }
    if (key === 'elemental') {
      if (!game.nav.open(target.x, target.y, 9, true)) { game.notice('请在可通行的地面召唤精灵'); return false; }
      game.elemental = { ...target, anchor: target, angle: 0, cooldown: 0, time: rule.duration,
        hp: rule.hp, maxHp: rule.hp, power: rule.damage, rank };
      return true;
    }
    if (key === 'blessing') {
      const marked = allies(game).filter(unit =>
        unit.hp > 0 && distance(unit, target) <= rule.radius && game.clearShot(target, unit, true));
      if (!marked.length) { game.notice('神佑范围内没有可标记的友军'); return false; }
      for (const unit of marked) {
        unit.hp = Math.min(unit.maxHp ?? residentMaxHp(unit), unit.hp + rule.heal);
        unit.grace = { time: rule.duration, bonus: rule.bonus, reduction: rule.reduction };
      }
      game.spells.push({ ...target, key, rank, time: 0.55 });
      return true;
    }
    if (key === 'starSeal') {
      const marked = game.enemies.filter(enemy => enemy.hp > 0 && !enemy.retreated &&
        distance(enemy, target) <= rule.radius && game.clearShot(target, enemy, true));
      if (!marked.length) { game.notice('缄星印范围内没有可标记的敌人'); return false; }
      for (const enemy of marked) {
        const silence = enemy.boss || enemy.finalBoss || enemy.kind === 'cyclops' ? 0 : rule.silence;
        enemy.starSeal = { time: rule.duration, exposure: rule.exposure, silence };
        if (silence) {
          enemy.pounce = null;
          enemy.ashBomb = null;
          enemy.wallCharge = 0;
        }
      }
      game.spells.push({ ...target, key, rank, time: 0.55 });
      return true;
    }
    game.spells.push({ ...target, key, rank, time: rule.duration, flashed: false });
    return true;
  }

  function firePulse(game, zone, rule, dt) {
    zone.pulse = (zone.pulse || 0) + dt;
    while (zone.pulse >= 0.5 - 1e-7) {
      zone.pulse = Math.max(0, zone.pulse - 0.5);
      for (const enemy of game.enemies) {
        if (enemy.hp <= 0 || enemy.retreated || Math.abs(zone.x - enemy.x) > rule.half ||
          Math.abs(zone.y - enemy.y) > rule.half || !game.clearShot(zone, enemy, true)) continue;
        game.hitEnemy(enemy, rule.damage, game.player, false);
      }
    }
  }

  function updateZones(game, dt) {
    for (const zone of game.spells) {
      const rule = SPELLS[zone.key]?.ranks[(zone.rank || 1) - 1];
      if (!rule) { zone.time = 0; continue; }
      const activeTime = Math.min(dt, Math.max(0, zone.time));
      zone.time -= dt;
      if (zone.key === 'groundFire') { firePulse(game, zone, rule, activeTime); continue; }
      if (zone.key === 'blessing' || zone.key === 'starSeal' || zone.key === 'KeyQ' && (zone.flashed || zone.time > 0)) continue;
      for (const enemy of game.enemies) {
        const d = distance(zone, enemy);
        if (enemy.hp <= 0 || enemy.retreated || d > rule.radius || !game.clearShot(zone, enemy, true)) continue;
        if (zone.key === 'KeyQ') {
          game.hitEnemy(enemy, d < rule.innerRadius ? rule.centerDamage : rule.edgeDamage, game.player);
          continue;
        }
        const heavy = enemy.boss || enemy.kind === 'cyclops' || enemy.kind === 'breaker';
        if (d > 10) {
          const pull = enemy.boss || enemy.kind === 'cyclops' ? rule.bossPull : heavy ? rule.heavyPull : rule.pull;
          const step = Math.min(d - 10, activeTime * pull);
          game.move(enemy, (zone.x - enemy.x) / d * step, (zone.y - enemy.y) / d * step, 10);
        }
        if (!heavy && activeTime > 0) enemy.stunned = Math.max(0.12, enemy.stunned || 0);
      }
      if (zone.key === 'KeyQ') { zone.flashed = true; zone.time = SPELLS.KeyQ.afterglow; }
    }
    game.spells = game.spells.filter(zone => zone.time > 0);
  }

  function updateSummon(game, dt) {
    const spirit = game.elemental;
    if (!spirit) return;
    if (spirit.hp <= 0 || (spirit.time -= dt) <= 0) {
      spirit.hp = 0;
      game.elemental = null;
      return;
    }
    spirit.walking = false;
    spirit.cooldown = Math.max(0, spirit.cooldown - dt);
    const enemy = closest(spirit, game.enemies, (e, d) => e.hp > 0 && !e.retreated && d < 160 &&
      distance(spirit.anchor, e) < 155 && game.clearShot(spirit, e));
    if (!enemy) {
      if (distance(spirit, spirit.anchor) > 10) game.travel(spirit, spirit.anchor, 87, dt);
    } else if (distance(spirit, enemy) > 29) game.travel(spirit, enemy, 87, dt);
    else if (spirit.cooldown <= 0) {
      spirit.angle = angleTo(spirit, enemy);
      spirit.cooldown = 0.95;
      game.animate(spirit, 'slash', 0.34);
      if (!game.dodgeMelee(enemy)) game.hitEnemy(enemy, spirit.power, spirit, false);
    }
  }

  function update(game, dt) {
    if (game.elemental?.grace && (game.elemental.grace.time -= dt) <= 0) delete game.elemental.grace;
    for (const unit of [game.player, ...game.residents]) {
      if (unit.grace && (unit.grace.time -= dt) <= 0) delete unit.grace;
    }
    for (const enemy of game.enemies) {
      if (!enemy.starSeal) continue;
      enemy.starSeal.silence = Math.max(0, enemy.starSeal.silence - dt);
      if ((enemy.starSeal.time -= dt) <= 0) delete enemy.starSeal;
    }
    for (const [tile, wall] of game.walls) {
      if (wall.temporary && (wall.time -= dt) <= 0) game.removeWallAt(tile);
    }
    updateZones(game, dt);
    updateSummon(game, dt);
  }

  root.LongNightSpells = { aim, allies, cast, update };
})(globalThis);
