(function (root) {
  'use strict';

  const { cell, clamp, distance } = root.LastStandMap;
  const { angleTo, closest } = root.LongNightGeometry;
  const { BOSSES, radius, entry, makeEnemy, spawnCyclops } = root.LastStandThreats;
  const FINAL_MIN = 15, RAID_MAX = 20;
  const INTERVAL = 3;
  const STAGES = { approach: '向魔窟推进', guards: '清剿外围守卫', boss: '击败主巢首领', siege: '进攻暴露的核心' };
  const WAVES = [
    ['grunt', 'scout', 'grunt', 'breaker', 'scout', 'grunt', 'ash', 'coffin', 'grunt', 'scout', 'priest'],
    ['cyclops', 'grunt', 'coffin', 'scout', 'breaker', 'grunt', 'scout', 'priest', 'ash', 'grunt', 'scout', 'grunt', 'breaker'],
    ['breaker', 'scout', 'grunt', 'ash', 'coffin', 'scout', 'priest', 'grunt', 'scout', 'breaker', 'grunt', 'ash', 'coffin', 'grunt', 'scout'],
    ['scout', 'grunt', 'ash', 'coffin', 'breaker', 'priest', 'scout', 'grunt', 'scout', 'breaker', 'grunt', 'coffin', 'scout', 'ash', 'grunt', 'priest', 'grunt'],
    ['breaker', 'coffin', 'grunt', 'scout', 'priest', 'grunt', 'ash', 'breaker', 'scout', 'coffin', 'grunt', 'breaker', 'scout', 'ash', 'grunt', 'priest', 'scout', 'grunt', 'grunt']
  ];
  // main-nest bosses brought down to about 3000 (2026-12-14, were 4650 / 4150 / 4350): the bot playtests lost
  // every chapter-4 final battle
  const BOSS_RULES = {
    breaker: { hp: 3200, speed: 54, damage: 1.25, recovery: 8, skills: ['震地', '地裂'] },
    scout: { hp: 2900, speed: 76, damage: 1.15, recovery: 7, skills: ['猎翼俯冲', '三道翼刃'] },
    priest: { hp: 3050, speed: 56, damage: 1.25, recovery: 8, skills: ['腐化阵', '腐焰环'] }
  };

  function active(game, nest) {
    const raid = game.raid;
    return raid?.final && !raid.returning && raid.target === nest && raid.stage !== 'approach';
  }

  // a boss calls only a handful of helpers at a time (2026-12-13: 3–5, was a full wave of 25 or more)
  const SUMMON = { min: 3, max: 5, roster: ['grunt', 'scout', 'breaker', 'ash', 'grunt', 'coffin', 'scout', 'priest'] };

  function startWave(game, raid, reinforcement = false) {
    if (reinforcement) {
      const count = SUMMON.min + Math.floor(Math.random() * (SUMMON.max - SUMMON.min + 1));
      const start = (raid.summons = (raid.summons || 0) + 1) * 3;
      raid.waveQueue = Array.from({ length: count }, (_, i) => SUMMON.roster[(start + i) % SUMMON.roster.length]);
      raid.waveWait = null;
      game.notice('首领召来 ' + count + ' 只援军');
      return;
    }
    const roster = WAVES[raid.waveIndex];
    const extra = Math.max(0, Math.round((game.enemyPressure - 1) * 3 + (raid.team.length - FINAL_MIN) / 3));
    const count = 25 + Math.min(5, raid.waveIndex + extra);
    const fill = ['grunt', 'scout', 'grunt', 'breaker', 'grunt', 'ash', 'scout', 'coffin'];
    raid.waveQueue = [...roster, ...Array.from({ length: count - roster.length }, (_, i) => fill[i % fill.length])];
    raid.waveWait = null;
    game.notice('决战 · 第 ' + (raid.waveIndex + 1) + ' 波守军');
  }

  function sendWave(game, raid, leader) {
    if (!raid.waveQueue?.length) return;
    const { target, waveQueue } = raid;
    const first = entry(target, leader), second = entry(target, leader, first);
    while (waveQueue.length) {
      const kind = waveQueue[0], i = waveQueue.length;
      const entrance = i % 3 ? first : second;
      const direction = angleTo(target, entrance);
      const row = (i % 4) * 15, side = (i % 5 - 2) * 12;
      const point = { x: entrance.x + Math.cos(direction) * row - Math.sin(direction) * side,
        y: entrance.y + Math.sin(direction) * row + Math.cos(direction) * side };
      const at = game.nav.open(point.x, point.y, 10) ? point : entrance;
      const giant = kind === 'cyclops' && game.enemies.find(e => e.kind === 'cyclops' && e.nest === target && e.hp > 0);
      const guard = kind === 'cyclops' ? giant || spawnCyclops(game, target, leader) : makeEnemy(game, at, kind, target, leader);
      if (!guard) break;
      if (kind !== 'cyclops') guard.hp = guard.maxHp = Math.ceil(guard.maxHp * 1.38);
      waveQueue.shift();
    }
  }

  function engage(game, raid, leader) {
    raid.stage = 'guards';
    raid.elapsed = 0;
    raid.target.coreOpen = false;
    raid.target.firstGuardDefeated = false;
    raid.target.counterattack = true;
    raid.target.alert = true;
    raid.target.reinforced = true;
    for (const enemy of game.nestGuards(raid.target)) if (enemy.boss) enemy.retreated = true;
    raid.waveIndex = 0;
    startWave(game, raid);
    sendWave(game, raid, leader);
  }

  function bossHealth(game, raid, rule) {
    const base = rule.hp + (raid.team.length - FINAL_MIN) * 14 + Math.min(120, Math.max(0, game.day - 6) * 10);
    return Math.round(base * (game.stage?.hp || 1));
  }

  function awakenBoss(game, raid, leader) {
    const { target } = raid;
    const profile = game.bossProfile ? game.bossProfile(target) : BOSSES[target.id - 1];
    const boss = makeEnemy(game, entry(target, leader), profile.kind, target, leader, profile);
    if (!boss) return;
    raid.stage = 'boss';
    raid.supportWait = 18;
    raid.waveWait = null;
    raid.pattern = 3;
    raid.skillIndex = 0;
    boss.finalBoss = true;
    const rule = BOSS_RULES[boss.kind];
    boss.hp = boss.maxHp = bossHealth(game, raid, rule);
    boss.speed = rule.speed;
    boss.strength = rule.damage;
    game.notice(profile.name + '现身 · 看地面预警躲避招式');
  }

  const circleZone = ({ x, y }, size, inner = 0) => ({ x, y, size, inner });

  function lineZone({ x, y }, angle, length, size) {
    return { x, y, size, end: { x: x + Math.cos(angle) * length, y: y + Math.sin(angle) * length } };
  }

  function inHazard(point, zone, margin = 0) {
    if (!zone.end) {
      const d = distance(point, zone);
      return d < zone.size + margin && (!zone.inner || d >= zone.inner - margin);
    }
    const dx = zone.end.x - zone.x, dy = zone.end.y - zone.y;
    const t = clamp(((point.x - zone.x) * dx + (point.y - zone.y) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(point.x - zone.x - dx * t, point.y - zone.y - dy * t) < zone.size + margin;
  }

  function prepareSkill(boss, victim, other, alternate) {
    const angle = angleTo(boss, victim);
    if (boss.kind === 'breaker') return alternate ? { zones: [lineZone(boss, angle, 205, 23)], damage: 5, windup: 1.8 } :
      { zones: [circleZone(boss, 83)], damage: 5, windup: 2 };
    if (boss.kind === 'scout') return alternate ? {
      zones: [-0.38, 0, 0.38].map(offset => lineZone(boss, angle + offset, 189, 12)), damage: 3.5, windup: 1.45
    } : { zones: [circleZone(victim, 50)], dive: true, damage: 4, windup: 1.55 };
    return alternate ? { zones: [circleZone(boss, 144, 58)], damage: 4, windup: 2 } :
      { zones: [circleZone(victim, 47), ...(other ? [circleZone(other, 39)] : [])], corrupt: true, damage: 3, windup: 1.8 };
  }

  function bossPattern(game, raid, boss, dt) {
    const rule = BOSS_RULES[boss.kind];
    raid.pattern -= dt;
    if (raid.pattern > 0) return;
    const cast = raid.hazard;
    if (cast) {
      for (const unit of [game.player, ...raid.team, ...game.siegeCarts, game.elemental]) {
        if (!(unit?.hp > 0) || unit.invuln > 0 || !cast.zones.some(zone => inHazard(unit, zone))) continue;
        game.hurt(unit, cast.damage);
        if (unit === game.player) unit.invuln = 0.65;
      }
      if (cast.corrupt) for (const zone of cast.zones) game.ashFields.push({ ...zone, time: 4 });
      const at = cast.zones[0];
      if (cast.dive && game.nav.open(at.x, at.y, 12)) {
        game.effects.push({ from: { x: boss.x, y: boss.y }, to: at, color: '#efd1a7', life: 0.3 });
        Object.assign(boss, { x: at.x, y: at.y, route: null });
      }
      raid.impact = { zones: cast.zones, time: 0.35 };
      root.LongNightImpact?.blow(game, cast.zones[0], 0.55, 0.08, 'slam');
      raid.hazard = null;
      boss.stunned = 0.8;
      raid.pattern = rule.recovery * (boss.hp < boss.maxHp * 0.35 ? 0.8 : 1);
      return;
    }
    const available = raid.team.filter(p => p.hp > 0 && distance(p, boss) < 260);
    const victim = closest(boss, available, p => boss.kind !== 'breaker' ? p.role !== 'warrior' : p.role === 'warrior') || closest(boss, available);
    if (!victim) return;
    const other = boss.kind === 'priest' && closest(boss, available, p => p !== victim && distance(p, victim) > 59);
    const next = (raid.skillIndex || 0) % 2;
    raid.skillIndex = next + 1;
    raid.hazard = { ...prepareSkill(boss, victim, other, next), name: rule.skills[next] };
    raid.pattern = boss.stunned = raid.hazard.windup;
    boss.angle = angleTo(boss, victim);
    boss.walking = false;
    game.animate(boss, boss.kind === 'priest' ? 'cast' : 'slash', raid.pattern);
    game.notice(rule.skills[next] + ' · 右键集结躲避');
  }

  function update(game, dt) {
    const raid = game.raid;
    if (!raid?.final || raid.returning || raid.target.hp <= 0) return;
    const leader = closest(raid.target, raid.team, p => p.hp > 0);
    if (!leader) return;
    if (raid.stage === 'approach') {
      if (distance(raid.target, leader) <= Math.max(radius(raid.target), 300)) engage(game, raid, leader);
      return;
    }
    raid.elapsed += dt;
    if (raid.impact && (raid.impact.time -= dt) <= 0) raid.impact = null;
    if (raid.barrage && (raid.barrage.time -= dt) <= 0) raid.barrage = null;
    const guards = game.nestGuards(raid.target);
    for (const guard of guards) {
      const support = guard.kind === 'scout' && closest(guard, raid.team, (p, d) => p.hp > 0 && d < 190 && ['priest', 'builder', 'archer'].includes(p.role));
      const defender = closest(guard, raid.team, (p, d) => p.specialty === 'shield' && p.hp > 0 && d < 65);
      const spirit = game.elemental?.hp > 0 && distance(guard, game.elemental) < 48 && game.elemental;
      if (spirit && guard.kind !== 'scout') guard.pursuer = spirit;
      else if (guard.finalBoss) guard.pursuer = defender || closest(guard, raid.team, (p, d) => p.role === 'warrior' && p.hp > 0 && d < 195) || leader;
      else if (guard.kind === 'scout' && closest(guard, game.siegeCarts, (cart, d) => cart.hp > 0 && d < 155)) {
        guard.pursuer = closest(guard, game.siegeCarts, cart => cart.hp > 0);
      }
      else if (defender && guard.kind !== 'scout') guard.pursuer = defender;
      else if (support && !guard.finalBoss) guard.pursuer = support;
      else if (!game.inPursuit(raid.target, guard.pursuer)) guard.pursuer = closest(guard, raid.team, p => p.hp > 0);
    }
    if (raid.stage === 'guards') {
      if (raid.waveQueue?.length) return sendWave(game, raid, leader);
      if (guards.length) return;
      raid.waveWait = Math.max(0, (raid.waveWait ?? INTERVAL) - dt);
      if (raid.waveWait > 1e-6) return;
      if (raid.waveIndex + 1 >= WAVES.length) return awakenBoss(game, raid, leader);
      raid.waveIndex++;
      startWave(game, raid);
      sendWave(game, raid, leader);
    } else if (raid.stage === 'boss') {
      const boss = guards.find(enemy => enemy.finalBoss);
      if (boss) {
        bossPattern(game, raid, boss, dt);
        raid.supportWait = (raid.supportWait ?? 18) - dt;
        if (!raid.waveQueue?.length && raid.supportWait <= 0 && guards.length <= 9) {
          startWave(game, raid, true);
          raid.supportWait = 18;
        }
        sendWave(game, raid, leader);
      }
      else {
        raid.stage = 'siege';
        raid.hazard = null;
        raid.waveQueue = [];
        raid.target.coreOpen = true;
        raid.target.firstGuardDefeated = true;
        game.notice('首领已倒下 · 全队进攻巢穴核心');
      }
    }
  }

  function restore(game) {
    const raid = game.raid;
    if (!raid?.final || raid.waveIndex !== undefined || raid.stage === 'approach') return;
    raid.waveIndex = raid.stage === 'guards' ? Number(!!raid.reserveSent) : WAVES.length - 1;
    if (raid.stage !== 'guards') game.enemies = game.enemies.filter(e => !(e.raidGuard && e.nest === raid.target));
    if (raid.stage !== 'boss') return;
    raid.hazard = null;
    raid.pattern = 3;
    const boss = game.enemies.find(e => e.hp > 0 && e.finalBoss && e.nest === raid.target);
    if (!boss) return;
    const ratio = boss.hp / boss.maxHp, rule = BOSS_RULES[boss.kind];
    boss.maxHp = bossHealth(game, raid, rule);
    boss.hp = Math.max(1, Math.round(boss.maxHp * ratio));
    Object.assign(boss, { shield: 0, stunned: 0, speed: rule.speed, strength: rule.damage });
  }

  function regroup(game, point) {
    const raid = game.raid;
    if (!raid?.final || raid.returning) return;
    if (!game.exploration.has(point) || game.nav.blocked(cell(point.x, point.y), true)) return game.notice('请选择可通行的已探索地块');
    if (distance(point, game.player) > 460) return game.notice('集结地点离国王太远');
    raid.rally = { ...point, time: 4.5 };
    game.notice('全队已收到集结指令');
  }

  function act(game, person, dt) {
    const raid = game.raid;
    if (!raid?.final) return false;
    const move = (point, speed = person.specialty === 'assassin' ? 172 : 137) => game.travel(person, point, speed, dt);
    if (raid.returning) {
      if (distance(person, game.camp) > 48) move(game.camp);
      return true;
    }
    const entrance = closest(person, raid.target.entrances);
    if (raid.rally?.time > 0 && distance(person, raid.rally) > 36) {
      move(raid.rally, 172);
      return true;
    }
    const windingGiant = closest(person, game.enemies, (e, d) =>
      e.hp > 0 && d < 110 && e.nest === raid.target && e.smash && distance(person, e.smash) < e.smash.size + 9);
    const zones = raid.hazard?.zones || (windingGiant ? [windingGiant.smash] : []);
    const hazard = zones.find(zone => inHazard(person, zone, 8));
    if (hazard) {
      const a = distance(person, hazard) > 3 ? angleTo(hazard, person) : person.id * 2.4;
      for (const radius of [42, 78, 115, 152]) for (const offset of [0, Math.PI / 2, -Math.PI / 2, Math.PI, 0.8, -0.8]) {
        const escape = { x: person.x + Math.cos(a + offset) * radius, y: person.y + Math.sin(a + offset) * radius };
        if (zones.some(zone => inHazard(escape, zone, 12)) || !game.nav.open(escape.x, escape.y, 9, true) || !game.clearShot(person, escape)) continue;
        move(escape, 164);
        return true;
      }
    }
    if (person.role === 'builder' || person.role === 'priest' && person.specialty !== 'darkMage') {
      const cart = closest(person, game.siegeCarts, unit => unit.hp > 0);
      const front = closest(person, raid.team, p => p.role === 'warrior' && p.hp > 0);
      const escort = person.role === 'builder' && cart ? cart : front || entrance;
      if (distance(person, escort) > 58) move(escort);
      else if (person.role === 'builder' && cart?.hp > 0 && cart.hp < cart.maxHp && person.cooldown <= 0 && (person.fieldRepairs || 0) < 4) {
        cart.hp = Math.min(cart.maxHp, cart.hp + 4);
        person.fieldRepairs = (person.fieldRepairs || 0) + 1;
        person.cooldown = 3;
        game.animate(person, 'build', 0.6);
      }
      return true;
    }
    const range = root.LongNightRules.attackRange(person, 162);
    const preferred = person.specialty === 'assassin' && closest(person, game.enemies, (e, d) =>
      e.hp > 0 && d < 190 && ['priest', 'seeder'].includes(e.kind) && game.clearShot(person, e));
    const target = preferred || game.combatTarget(person, range);
    if (target) {
      if (distance(person, target) >= range) move(target);
      else if (person.cooldown <= 0) game.strike(person, target);
    } else {
      const threat = closest(person, game.enemies, (e, d) => e.hp > 0 && !e.retreated &&
        e.nest === raid.target && d < 285 && game.inPursuit(raid.target, e));
      if (threat) move(threat);
      else if (distance(person, entrance) > (person.role === 'warrior' || person.specialty === 'scatter' ? 12 : 83)) move(entrance);
    }
    if (raid.stage === 'siege' && !game.coreDefended(raid.target) && distance(person, entrance) < range && person.cooldown <= 0) {
      game.strike(person, raid.target);
      if (raid.target.hp <= 0) game.destroyNest(raid.target);
    }
    return true;
  }

  function withdraw(game) {
    const raid = game.raid;
    raid.returning = true;
    raid.hazard = null;
    raid.impact = null;
    raid.barrage = null;
    raid.rally = null;
    game.tracked = game.camp;
    game.retireInactiveBosses();
    for (const unit of game.nestGuards(raid.target)) unit.pursuer = null;
    game.notice('远征队正在撤回营地');
  }

  root.LongNightExpedition = { BOSS_RULES, prepareSkill, inHazard, FINAL_MIN, RAID_MAX, WAVE_COUNT: WAVES.length, STAGES, SUMMON, active, update, regroup, act, withdraw, restore };
})(globalThis);
