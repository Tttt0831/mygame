(function (root) {
  'use strict';

  const { COLS, cell, center, distance, index } = root.LastStandMap;
  const { angleTo, closest } = root.LongNightGeometry;
  const { HOURS, BLOOD_GROWTH, bloodMoonsPassed } = root.LongNightRules;
  const MONSTERS = {
    grunt: { names: ['巡夜怪', '荆棘巡夜怪', '暮色卫兵'], health: 6, speed: 68, damage: 1 },
    scout: { names: ['游猎怪', '裂牙游猎怪', '夜行猎群'], health: 3, speed: 112, damage: 1, hitRadius: 13 },
    breaker: { names: ['破墙兽', '铁脊破墙兽', '崩墙巨兽'], health: 26, speed: 46, damage: 3, hitRadius: 22 },
    priest: { names: ['咒祭者', '血纹咒祭者', '暮咒祭司'], health: 10, speed: 61, damage: 1 },
    seeder: { names: ['孢囊兽', '深根孢囊兽', '荒疫孢囊兽'], health: 8, speed: 58, damage: 1 },
    whelp: { names: ['孢芽怪'], health: 3, speed: 68, damage: 1 },
    ash: { names: ['灰骨投手', '黑灰投手', '噬光投手'], health: 6, speed: 60, damage: 1 },
    coffin: { names: ['棺背怪', '铁棺背怪', '葬卫'], health: 13, speed: 59, damage: 1 },
    cyclops: { names: ['独眼巨人'], health: 52, speed: 42, damage: 4 },
    wanderer: { names: ['荒原掠食者'], health: 18, speed: 82, damage: 2, hitRadius: 17 },
    // a flier: crosses walls and cliffs, dives at the back line; only ranged attacks reach it
    bat: { names: ['夜蝠', '赤瞳夜蝠', '血翼夜蝠'], health: 3, speed: 118, damage: 1, hitRadius: 13, flying: true }
  };
  const BOSSES = [
    { kind: 'breaker', name: '裂岩巨兽', health: 56, speed: 67, damage: 3 },
    { kind: 'scout', name: '暮翼猎主', health: 48, speed: 92, damage: 2 },
    { kind: 'priest', name: '腐冠祭司', health: 51, speed: 60, damage: 2 }
  ];
  const NEST_HEALTH = 160;
  // a small lair in each side corner of the corner map: guards, then a cyclops boss, then the core is
  // open. It never raids the camp, never spreads spores and is not rebuilt once destroyed (2026-12-11)
  const MINOR_LAIR = { hp: 80, growth: 16, radius: 200, guards: 3, crystals: 8,
    boss: { kind: 'cyclops', name: '魔窟独眼巨人', health: 52, speed: 42, damage: 4, hitRadius: 25 } };
  const SATELLITE_HEALTH = 28;
  const NEST_HEAL_DELAY = 12;
  const BREAKER = { reach: 31, strikeRadius: 22, strikeWindup: 0.68, recovery: 1.55, wallWindup: 1.45 };
  const SCOUT = { leap: 60, windup: 0.38, dodgeRecovery: 4.2 };
  const CYCLOPS = { raidDay: 6, bloodHp: 2000, bloodHpStep: 200, bloodDamage: 4, healBlock: 6, windup: 1.65, radius: 42, recovery: 2.8 };
  const REFUGEE_THREAT_DAY = 7;
  const WANDERER = { dawnDelay: 25, sight: 150, leash: 215 };
  const wandererRetry = new WeakMap();
  const SEED_REFUGEE_RANGE = 135;
  const SATELLITE_STAGES = [
    { age: 0, hp: SATELLITE_HEALTH, radius: 135, guards: 3, roster: ['whelp'] },
    { age: 210, hp: 43, radius: 175, guards: 5, roster: ['whelp', 'grunt', 'scout'] },
    { age: 510, hp: 66, radius: 215, guards: 7, roster: Object.keys(MONSTERS).filter(kind => !['cyclops', 'wanderer'].includes(kind)) }
  ];

  function damageNest(nest, damage) {
    nest.hp -= damage;
    nest.healDelay = NEST_HEAL_DELAY;
  }

  function healNest(nest, dt, rate) {
    const delay = nest.healDelay || 0;
    nest.healDelay = Math.max(0, delay - dt);
    if (nest.hp > 0 && nest.hp < nest.maxHp && dt > delay) {
      nest.hp = Math.min(nest.maxHp, nest.hp + rate * (dt - delay));
    }
  }

  // Corner map: the main cave holds the far corner, a small lair (with a spore nest beside it) each side corner.
  function edgeNests(map) {
    map.nestCells.clear();
    const plan = map.layout === 'corner' ? map.cornerPlan : null;
    const xy = tile => [tile % COLS, Math.floor(tile / COLS)];
    map.cornerSatellites = plan ? [...plan.spores] : [];
    for (const tile of map.cornerSatellites) {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) map.ruins.delete(tile + dy * COLS + dx);
    }
    const positions = plan ? [xy(plan.cave), ...(plan.lairs || []).map(xy)] : [[8, Math.floor(map.rows / 3)], [66, 7], [91, map.rows - 13]];
    map.nests = positions.map(([x, y], i) => {
      const minor = !!plan && i > 0, size = minor ? 1 : 3, door = minor ? 2 : 3;
      const tile = index(x, y), footprint = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > size) continue;
        footprint.push(index(x + dx, y + dy));
      }
      const entrances = [[-door, 0], [door, 0], [0, -door], [0, door]].map(([dx, dy]) => center(index(x + dx, y + dy)));
      for (const id of footprint) { map.nestCells.add(id); map.ruins.delete(id); }
      for (const entrance of entrances) map.ruins.delete(cell(entrance.x, entrance.y));
      const hp = minor ? MINOR_LAIR.hp : NEST_HEALTH;
      return { ...center(tile), cell: tile, id: i + 1, footprint, entrances, maxHp: hp, hp,
        age: 0, repair: 0, spawn: 4 + 2 * i, dispatchDay: 0, reinforcementAt: 0, ...(minor ? { minor: true } : {}) };
    });
  }

  // The spore nest beside each small lair starts at stage 2 and stays there.
  function cornerSatellites(map) {
    const hp = SATELLITE_STAGES[1].hp;
    return (map.cornerSatellites || []).map(tile => ({ ...center(tile), cell: tile, hp, maxHp: hp,
      age: 0, stage: 2, rosterIndex: 0, spawn: 6, originNest: 0, wild: true }));
  }

  // Spread nests grow with age; the wild corner ones keep the stage they were made with.
  function satelliteStage(game, site) {
    if (site.wild) return site.stage || 3;
    return site.age >= SATELLITE_STAGES[2].age ? 3 : site.age >= SATELLITE_STAGES[1].age ? 2 : 1;
  }

  // monsters step up a stage with the blood moons on days 5 and 10 (was days 7 and 14)
  function tier(day) { return day >= 10 ? 2 : day >= 5 ? 1 : 0; }
  // the night watchers change their kit with each stage: the thorned ones prick whoever hits them in melee,
  // the dusk guards carry a tower shield that halves arrows and bolts coming from the front
  const GRUNT_KIT = { thorns: 1, thornWait: 0.6, shieldCut: 0.5, shieldArc: 0.3 };

  function pressure(day, phase) {
    const regular = Math.min(2.1, 1 + Math.max(0, day - 3) * 0.1);
    return regular + (phase === 'blood' ? 0.15 : 0);
  }

  function radius(nest) { return nest.minor ? MINOR_LAIR.radius : Math.round(Math.min(435, 226 + (nest.age || 0) * 0.082)); }
  function satelliteRadius(nest) { return SATELLITE_STAGES[(nest.stage || 1) - 1].radius; }

  function monsterName(enemy) {
    if (enemy.boss || enemy.doomCore) return enemy.title || '巢穴首领';
    const names = MONSTERS[enemy.kind]?.names;
    return names ? names[Math.min(enemy.threatTier || 0, names.length - 1)] : '守卫';
  }

  // A night wave fans out before it strikes (2026-12-14): every raider first heads for its own point on
  // an arc beyond the walls on the side it came from, waits there for the pack, then pushes straight in.
  // The wave reaches the defences as a broad front instead of filing down the one shortest road to the gate.
  function fanWave(game, list, origin) {
    // bats fly over and scouts keep to their flanking runs
    list = list.filter(enemy => enemy && !enemy.flying && enemy.kind !== 'scout');
    if (!list.length || !origin) return;
    const camp = game.camp, far = distance(origin, camp);
    let reach = 150;
    for (const wall of game.walls.values()) if (!wall.temporary) reach = Math.max(reach, distance(wall, camp));
    const radius = Math.min(reach + 125, far - 45);
    if (radius < reach + 45) return;  // spawned too close to the walls to spread out first
    const start = cell(origin.x, origin.y), route = game.nav.field(start, false);
    const base = angleTo(camp, origin), spread = Math.min(1, 0.3 + list.length * 0.1);
    const pack = game.packSerial = (game.packSerial || 0) + 1;
    list.forEach((enemy, k) => {
      enemy.packId = pack;
      const lane = list.length === 1 ? 0 : k / (list.length - 1) * 2 - 1;
      const jitter = (Math.random() - 0.5) * 0.22, depth = radius + (Math.random() - 0.5) * 50;
      for (const shrink of [1, 0.7, 0.45, 0.2]) {
        const angle = base + (lane * spread + jitter) * shrink;
        const p = { x: camp.x + Math.cos(angle) * depth, y: camp.y + Math.sin(angle) * depth };
        const tile = cell(p.x, p.y);
        if (tile < 0 || tile >= game.nav.length || game.nav.blocked(tile) || !(route[tile] >= 0)) continue;
        // skip points that would need a long detour round cliffs or water
        if (route[tile] > distance(origin, p) / 40 * 1.6 + 6) continue;
        enemy.fan = center(tile);
        break;
      }
    });
  }

  function entry(nest, point, skip = null) {
    return nest.entrances.reduce((best, p) => p !== skip && (!best || distance(point, p) < distance(point, best)) ? p : best, null);
  }

  // monsters grow by a step after every blood moon: +20% health and +10% damage each, stacking
  function bloodGrowth(game) {
    const passed = bloodMoonsPassed(game.day || 1);
    return { passed, hp: 1 + BLOOD_GROWTH.hp * passed, damage: 1 + BLOOD_GROWTH.damage * passed };
  }

  function bloodCyclopsHealth(day) { return CYCLOPS.bloodHp + CYCLOPS.bloodHpStep * bloodMoonsPassed(day); }

  function makeEnemy(game, point, kind, nest = null, target = null, boss = null) {
    const enemy = game.spawnEnemy(point, { nest, pursuer: target, reinforcement: !!boss });
    if (!enemy) return null;
    // a story chapter may hold some monsters back (they come as plainer ones) and toughen the rest
    const stage = game.stage;
    if (!boss && stage?.locked?.includes(kind)) kind = kind === 'bat' ? 'scout' : 'grunt';
    const cfg = boss || MONSTERS[kind], level = kind === 'whelp' ? 0 : tier(game.day);
    const grown = bloodGrowth(game);
    const health = Math.round((cfg.health * (1 + level * 0.28) + (game.phase === 'blood' && kind !== 'whelp' ? 2 : 0)) * grown.hp * (stage?.hp || 1));
    const strength = (cfg.damage + (level > 0 && kind === 'breaker' ? 1 : 0)) * grown.damage * (stage?.damage || 1);
    Object.assign(enemy, { kind, boss: !!boss, title: boss?.name, threatTier: level, hp: health, maxHp: health,
      strength: Math.max(1, Math.round(strength)), speed: cfg.speed + level * 5,
      heavy: !!boss || kind === 'breaker', ability: boss ? 3 : 0, shield: 0 });
    if (cfg.flying) enemy.flying = true;
    if (cfg.hitRadius) enemy.hitRadius = cfg.hitRadius;
    return enemy;
  }

  function spawnCyclops(game, nest, target, blood = false) {
    if (game.stage?.locked?.includes('cyclops')) return null;
    if (game.enemies.some(e => e.kind === 'cyclops' && e.hp > 0 && (blood ? e.bloodAssault : e.nest === nest))) return null;
    const enemy = makeEnemy(game, entry(nest, target), 'cyclops', blood ? null : nest, blood ? null : target);
    if (!enemy) return null;
    const grown = bloodGrowth(game);
    const toughness = game.stage?.hp || 1, force = game.stage?.damage || 1;
    const health = Math.round((blood ? bloodCyclopsHealth(game.day) : MONSTERS.cyclops.health * (1 + enemy.threatTier * 0.28) * grown.hp) * toughness);
    return Object.assign(enemy, {
      hp: health, maxHp: health, strength: Math.round(((blood ? CYCLOPS.bloodDamage : MONSTERS.cyclops.damage) + enemy.threatTier) * grown.damage * force),
      speed: MONSTERS.cyclops.speed, heavy: true, hitRadius: 25, bloodAssault: blood, crystalDrop: blood ? 6 : 4
    });
  }

  function windUpCyclops(game, enemy, point, wall) {
    if (enemy.cooldown > 0 || enemy.smash) return;
    enemy.angle = angleTo(enemy, point);
    enemy.walking = false;
    enemy.smash = { x: point.x, y: point.y, size: CYCLOPS.radius, left: CYCLOPS.windup, wall };
    game.animate(enemy, 'charge', CYCLOPS.windup);
  }

  function tryCyclopsStrike(game, enemy, target) {
    const reach = target === game.camp ? 65 : 45;
    const d = distance(enemy, target);
    if (d > reach || !game.clearShot(enemy, target)) return false;
    const angle = angleTo(enemy, target), spread = Math.min(d, 34);
    windUpCyclops(game, enemy, {
      x: enemy.x + Math.cos(angle) * spread,
      y: enemy.y + Math.sin(angle) * spread
    });
    enemy.walking = false;
    return true;
  }

  function updateCyclops(game, enemy, dt) {
    enemy.eyeOpen = Math.max(0, (enemy.eyeOpen || 0) - dt);
    if (enemy.bloodAssault && game.phase !== 'blood') {
      enemy.smash = null;
      enemy.retreatTime = (enemy.retreatTime || 0) + dt;
      if (distance(enemy, enemy.home) < 18 || enemy.retreatTime > 75) enemy.retreated = true;
      else game.travel(enemy, enemy.home, enemy.speed, dt);
      return;
    }
    if (!enemy.smash || (enemy.smash.left -= dt) > 0) return;
    const impact = enemy.smash;
    enemy.smash = null;
    root.LongNightImpact?.blow(game, impact, 0.5, 0.06, 'slam');
    // Victims behind an intact wall are sheltered from the shock wave.
    for (const unit of [game.player, game.camp, ...game.residents, ...(game.siegeCarts || []), game.elemental]) {
      if (!(unit?.hp > 0) || unit.invuln > 0 || distance(impact, unit) > impact.size || !game.clearShot(enemy, unit)) continue;
      game.hurt(unit, enemy.strength);
      // 2026-12-11: a blow stops the king's healing at the fire for 6 s (longer than the gap between
      // blows), so three blows of 4 put the 10-hp king down even beside the camp
      if (unit === game.player) { unit.invuln = 0.75; unit.healBlock = game.clock + CYCLOPS.healBlock; }
    }
    const wall = game.walls.get(impact.wall);
    if (wall) {
      const section = game.walls.get(wall.gateId) || wall;
      game.attackWall(enemy, section, dt, (enemy.bloodAssault ? 15 : 10) + 2 * enemy.threatTier - section.rank);
    }
    enemy.eyeOpen = enemy.stunned = CYCLOPS.recovery;
    enemy.cooldown = CYCLOPS.recovery + 1;
    enemy.shock = { x: impact.x, y: impact.y, time: 0.35 };
    game.animate(enemy, 'slash', 0.42);
  }

  function tryBreakerStrike(game, enemy, target) {
    if (enemy.boss || distance(enemy, target) > BREAKER.reach || !game.clearShot(enemy, target)) return false;
    const victim = target === game.player ? 0 : target === game.elemental ? -1 : target.id;
    if (victim === undefined) return false;
    enemy.walking = false;
    enemy.wallCharge = 0;
    if (enemy.clubStrike || enemy.cooldown > 0) return true;
    enemy.angle = angleTo(enemy, target);
    enemy.clubStrike = { x: target.x, y: target.y, victim, left: BREAKER.strikeWindup };
    game.animate(enemy, 'charge', BREAKER.strikeWindup);
    return true;
  }

  function finishBreakerStrike(game, enemy, dt) {
    const mark = enemy.clubStrike;
    if (!mark || (mark.left -= dt) > 0) return;
    enemy.clubStrike = null;
    enemy.cooldown = BREAKER.recovery;
    enemy.clubImpact = { x: mark.x, y: mark.y, time: 0.3 };
    game.animate(enemy, 'slash', 0.44);
    root.LongNightImpact?.blow(game, mark, 0.14, 0, 'thud');
    const target = mark.victim === 0 ? game.player : mark.victim === -1 ? game.elemental : game.residents.find(p => p.id === mark.victim);
    if (!(target?.hp > 0) || target.invuln > 0 || distance(mark, target) > BREAKER.strikeRadius ||
      distance(enemy, target) > BREAKER.reach + BREAKER.strikeRadius || !game.clearShot(enemy, target)) return;
    game.hurt(target, enemy.strength + (enemy.rally > 0 ? 1 : 0));
    if (target === game.player) target.invuln = 0.6;
  }

  function dodgeMelee(game, enemy) {
    if (enemy.kind !== 'scout' || enemy.boss || enemy.hp <= 0 || enemy.dodgeClock > 0 || enemy.pounce ||
      enemy.stunned > 0 || enemy.starSeal?.silence > 0) return false;
    enemy.dodgeClock = SCOUT.dodgeRecovery;
    game.animate(enemy, 'dodge', 0.25);
    return true;
  }

  function refugeePeril(game, site) {
    if (game.enemies.some(e => e.kind === 'wanderer' && e.refugeeCamp === site.cell && e.hp > 0 && !e.retreated &&
      distance(e, site) <= WANDERER.leash)) return '掠食者出没';
    if (game.satelliteNests.some(n => n.hp > 0 && distance(n, site) <= satelliteRadius(n))) return '孢囊小巢威胁';
    if (game.enemies.some(e => e.hp > 0 && e.seed?.refugeeCamp === site.cell && distance(e, site) <= 260)) return '孢囊兽逼近';
    return '';
  }

  function spawnWanderer(game) {
    if (game.tutorial || game.gathering || game.night || game.day < REFUGEE_THREAT_DAY || game.phaseLeft > HOURS.day - WANDERER.dawnDelay ||
      game.map.wandererDay === game.day || game.clock < (wandererRetry.get(game.map) || 0)) return;
    wandererRetry.set(game.map, game.clock + 3);
    if (game.enemies.some(e => e.kind === 'wanderer' && e.hp > 0 && !e.retreated)) return;
    const sites = game.map.refugees.filter(site => site.remaining > 0 && !game.inTerritory(site))
      .sort((a, b) => distance(b, game.camp) - distance(a, game.camp));
    for (const site of sites) {
      const heading = angleTo(game.camp, site);
      const routes = game.nav.field(site.cell, false, false);
      const patrol = Array.from({ length: 8 }, (_, i) => {
        const angle = heading + i * Math.PI / 4;
        return cell(site.x + Math.cos(angle) * 98, site.y + Math.sin(angle) * 98);
      }).filter((tile, i, tiles) => routes[tile] >= 0 && routes[tile] <= 6 && tiles.indexOf(tile) === i &&
        !game.claimed.has(tile) && !game.planAt(tile) && !game.farmTiles.has(tile) && !game.inTerritory(center(tile)))
        .map(center);
      const start = patrol.findIndex(p => distance(p, game.player) > 145 &&
        game.residents.every(r => r.hp <= 0 || distance(p, r) > 95));
      if (patrol.length < 2 || start < 0) continue;
      const enemy = makeEnemy(game, patrol[start], 'wanderer');
      if (!enemy) return;
      Object.assign(enemy, { refugeeCamp: site.cell, refugeeAnchor: { x: site.x, y: site.y },
        patrol, patrolIndex: start, crystalDrop: 3 });
      game.map.wandererDay = game.day;
      if (game.exploration.has(site)) game.notice('外围难民营附近发现荒原掠食者');
      return enemy;
    }
  }

  function updateWanderer(game, enemy, dt) {
    const anchor = enemy.refugeeAnchor;
    const eligibleRefugee = p => p.refugeeOrigin === enemy.refugeeCamp && !p.arrived && p.hp > 0 &&
      distance(p, anchor) <= WANDERER.leash;
    if (!game.map.refugees.some(site => site.cell === enemy.refugeeCamp) && !game.residents.some(eligibleRefugee)) {
      enemy.retreated = true;
      return;
    }
    if (enemy.stunned > 0) { enemy.walking = false; return; }
    const visible = (p, range) => p.hp > 0 && distance(enemy, p) <= range && distance(p, anchor) <= WANDERER.leash &&
      game.clearShot(enemy, p);
    const king = game.player;
    let target = null;
    if (distance(enemy, anchor) <= WANDERER.leash) {
      target = visible(king, 82) ? king : closest(enemy, game.residents, p => eligibleRefugee(p) && visible(p, WANDERER.sight));
      target ||= visible(king, WANDERER.sight) ? king : closest(enemy, game.residents, p => visible(p, 82));
    }
    if (target) {
      if (distance(enemy, target) >= 24) { game.travel(enemy, target, enemy.speed, dt); return; }
      enemy.walking = false;
      enemy.angle = angleTo(enemy, target);
      if (enemy.cooldown > 0 || target.invuln > 0) return;
      game.animate(enemy, 'slash', 0.36);
      game.hurt(target, enemy.strength + (enemy.rally > 0 ? 1 : 0));
      enemy.cooldown = 1.45;
      if (target === king) king.invuln = 0.6;
      return;
    }
    for (let i = 0; i < enemy.patrol.length; i++) {
      const point = enemy.patrol[enemy.patrolIndex];
      if (distance(enemy, point) > 8 && !game.nav.blocked(cell(point.x, point.y))) {
        game.travel(enemy, point, enemy.speed * 0.55, dt);
        if (enemy.walking || enemy.route) return;
      }
      enemy.patrolIndex = (enemy.patrolIndex + 1) % enemy.patrol.length;
    }
    enemy.walking = false;
  }

  function seedingPoint(game, anchor, origin = anchor) {
    const front = distance(anchor, game.camp);
    const hop = Math.min(460, front - game.territory - 130);
    const from = origin.cell ?? cell(origin.x, origin.y);
    const routes = game.nav.field(from, false, false);
    const camps = game.map.refugees;
    const satellites = game.satelliteNests;
    const sways = [0, 0.23, -0.23, 0.45, -0.45, 0.65, -0.65];
    function plot(tile) {
      if (!(routes[tile] >= 0) || game.nav.blocked(tile) || game.claimed.has(tile) || game.planAt(tile) || game.farmTiles.has(tile)) return null;
      const point = center(tile);
      if (game.inTerritory(point) ||
        camps.some(site => distance(site, point) < 80) || satellites.some(site => distance(site, point) < 195) ||
        game.enemies.some(e => e.hp > 0 && e.seed?.cell === tile)) return null;
      return { ...point, cell: tile };
    }
    const preferred = game.day < REFUGEE_THREAT_DAY ? [] : camps.filter(site => site.remaining > 0 && !game.inTerritory(site) &&
      distance(site, game.camp) <= front + 120 &&
      !satellites.some(n => n.hp > 0 && distance(n, site) <= satelliteRadius(n)) &&
      !game.enemies.some(e => e.hp > 0 && e.seed?.refugeeCamp === site.cell))
      .sort((a, b) => distance(anchor, a) - distance(anchor, b));
    for (const site of preferred) {
      if (distance(anchor, site) > 500 + SEED_REFUGEE_RANGE) continue;
      const heading = angleTo(site, anchor);
      for (let i = 0; i < 8; i++) {
        const angle = heading + i * Math.PI / 4;
        const point = plot(cell(site.x + Math.cos(angle) * 108, site.y + Math.sin(angle) * 108));
        if (point && distance(point, site) <= SEED_REFUGEE_RANGE && distance(point, anchor) >= 185 &&
          distance(point, anchor) <= 500 && distance(point, game.camp) <= front + 60) {
          return { ...point, refugeeCamp: site.cell };
        }
      }
    }
    for (const site of preferred) {
      const separation = distance(anchor, site);
      if (separation < 390) continue;
      const heading = angleTo(anchor, site);
      const length = Math.min(460, separation - 145);
      for (const sway of sways) {
        const point = plot(cell(anchor.x + Math.cos(heading + sway) * length, anchor.y + Math.sin(heading + sway) * length));
        if (point && distance(point, site) <= separation - 185 && distance(point, game.camp) <= front - 120) {
          return point;
        }
      }
    }
    if (hop < 240) return null;
    const heading = angleTo(anchor, game.camp);
    for (const length of [hop, hop - 40, hop + 40, hop - 80]) for (const sway of sways) {
      const point = plot(cell(anchor.x + Math.cos(heading + sway) * length, anchor.y + Math.sin(heading + sway) * length));
      if (!point) continue;
      const depth = distance(point, game.camp);
      if (depth < game.territory + 115 || front - depth < 185) continue;
      const site = closest(point, camps, (p, d) => p.remaining > 0 && d <= SEED_REFUGEE_RANGE);
      return site ? { ...point, refugeeCamp: site.cell } : point;
    }
    return null;
  }

  function spread(game, nest) {
    if (nest.dispatchDay === game.day || (nest.spreadWait || 0) > 0 ||
      game.enemies.some(e => e.hp > 0 && e.seed && e.originNest === nest.id)) return;
    const branch = game.satelliteNests.filter(site => site.originNest === nest.id);
    if (branch.length >= 4) return;
    const front = closest(game.camp, branch) || entry(nest, game.camp);
    const destination = seedingPoint(game, front);
    if (!destination) return;
    const carrier = makeEnemy(game, front, 'seeder');
    if (!carrier) return;
    carrier.seed = destination;
    carrier.originNest = nest.id;
    carrier.rooting = 0;
    nest.dispatchDay = game.day;
    nest.spreadWait = 600;
    game.notice('有孢囊兽离开外围巢区，正在寻找扎根地点');
  }

  function updateCarriers(game, dt) {
    for (const enemy of game.enemies) {
      if (!enemy.seed || enemy.hp <= 0) continue;
      const i = cell(enemy.seed.x, enemy.seed.y);
      if (game.inTerritory(enemy.seed) || game.nav.blocked(i) || game.walls.has(i) || game.claimed.has(i) || game.planAt(i) || game.farmTiles.has(i)) {
        enemy.seed = seedingPoint(game, enemy.home, enemy);
        if (!enemy.seed) continue;
        enemy.rooting = 0;
      }
      if (distance(enemy, enemy.seed) > 11) { if (enemy.stunned <= 0) game.travel(enemy, enemy.seed, enemy.speed, dt); continue; }
      if (enemy.starSeal?.silence > 0) continue;
      enemy.rooting += dt;
      if (enemy.rooting < 7) continue;
      game.satelliteNests.push({ ...enemy.seed, hp: SATELLITE_HEALTH, maxHp: SATELLITE_HEALTH, age: 0,
        stage: 1, rosterIndex: 0, spawn: 6, originNest: enemy.originNest });
      game.claimed.add(cell(enemy.seed.x, enemy.seed.y));
      enemy.planted = true;
      game.notice('孢囊兽已扎根，外围出现一座小巢');
    }
    game.enemies = game.enemies.filter(e => !e.planted);
  }

  function updateSatellites(game, dt) {
    for (const site of game.satelliteNests) {
      site.age = (site.age || 0) + dt;
      site.stage ??= 1;
      const stage = satelliteStage(game, site);
      const rule = SATELLITE_STAGES[stage - 1];
      if (stage > site.stage) {
        site.hp += rule.hp - site.maxHp;
        site.maxHp = rule.hp;
        site.stage = stage;
        site.rosterIndex = 0;
        if (game.exploration.has(site)) game.notice('孢囊小巢已进化至 ' + stage + ' 阶');
      }
      healNest(site, dt, 0.25);
      site.spawn -= dt;
      const intruder = game.threatTarget(site, rule.radius);
      // the alert zone: whoever steps in wakes the nest and its warden
      const warden = game.enemies.find(e => e.warden === site.cell && e.hp > 0);
      if (warden) warden.pursuer = intruder || (warden.pursuer?.hp > 0 && distance(site, warden.pursuer) < rule.radius + 60 ? warden.pursuer : null);
      if (intruder === game.player && !site.alert && game.exploration.has(site)) {
        game.notice(warden ? '踏入孢囊小巢警戒区，独眼巨人出动' : '踏入孢囊小巢警戒区，守卫出动');
      }
      site.alert = !!intruder;
      if (site.spawn <= 0 && (game.night && !game.openingNight || intruder)) {
        const total = game.enemies.filter(e => e.satellite === site.cell && e.hp > 0).length;
        const limit = game.night ? Math.floor(rule.guards * game.enemyPressure) : rule.guards;
        const count = Math.min(stage, limit - total);
        for (let i = 0; i < count; i++) {
          const index = site.rosterIndex || 0;
          const enemy = makeEnemy(game, site, rule.roster[index % rule.roster.length]);
          if (!enemy) break;
          enemy.satellite = site.cell;
          enemy.satelliteRange = rule.radius;
          enemy.pursuer = intruder;
          site.rosterIndex = index + 1;
        }
        site.spawn = game.night ? 34 / game.enemyPressure : 38;
      }
    }
  }

  function settleSatelliteHit(game, shot) {
    if (!shot.spell) return false;
    const site = game.satelliteNests.find(p => distance(p, shot) < 18);
    if (!site) return false;
    hitSatellite(game, site, shot.damage);
    return true;
  }

  function hitSatellite(game, site, damage) {
    damageNest(site, damage);
    if (site.hp <= 0) {
      game.satelliteNests = game.satelliteNests.filter(p => p !== site);
      game.claimed.delete(site.cell);
      game.notice('肃清孢囊小巢');
    }
  }

  function supportPriority(enemy) {
    return (enemy.heavy ? 1 : 0) + (1 - enemy.hp / enemy.maxHp) + (enemy.shield ? 0 : 0.5);
  }

  function tryAshThrow(game, enemy, target) {
    const d = distance(enemy, target);
    if (target === game.camp || d > 200 || d < 46 || !game.clearShot(enemy, target)) return false;
    enemy.walking = false;
    enemy.angle = angleTo(enemy, target);
    if (enemy.ability <= 0) {
      enemy.ashBomb = { x: target.x, y: target.y, size: 44, left: 1.1 };
      game.animate(enemy, 'cast', 0.38);
      enemy.ability = 8.5;
    }
    return true;
  }

  function shieldedArrow(game, shot) {
    if (shot.source?.role !== 'archer' || shot.cosmetic) return false;
    const carrier = closest(shot, game.enemies, (e, d) => {
      const cover = e.cover;
      return e.hp > 0 && cover?.hp > 0 && d < 32 && distance(shot, cover) < 18 &&
        shot.vx * Math.cos(cover.angle) + shot.vy * Math.sin(cover.angle) < 0;
    });
    if (!carrier) return false;
    carrier.cover.hp -= shot.damage || 1;
    return true;
  }

  function updateCover(game, enemy, dt) {
    if (enemy.cover?.hp > 0 && (enemy.cover.time -= dt) > 0) return;
    enemy.cover = null;
    if (enemy.ability > 0 || enemy.stunned > 0 || enemy.starSeal?.silence > 0) return;
    const target = game.threatTarget(enemy, 154);
    if (!target || distance(enemy, target) < 48 || !game.clearShot(enemy, target)) return;
    const angle = angleTo(enemy, target);
    const point = { x: enemy.x + Math.cos(angle) * 15, y: enemy.y + Math.sin(angle) * 15 };
    if (!game.nav.open(point.x, point.y, 10)) return;
    enemy.angle = angle;
    enemy.walking = false;
    enemy.ability = 18;
    enemy.cover = { ...point, angle, hp: 8 + enemy.threatTier * 2, time: 6.5 };
    game.animate(enemy, 'build', 0.55);
  }

  function updateAbility(game, enemy, dt) {
    if (!enemy.kind || enemy.hp <= 0) return;
    enemy.stunned = Math.max(0, (enemy.stunned || 0) - dt);
    enemy.rally = Math.max(0, (enemy.rally || 0) - dt);
    enemy.ability = Math.max(0, (enemy.ability || 0) - dt);
    if (enemy.kind === 'wanderer') return updateWanderer(game, enemy, dt);
    if (enemy.kind === 'scout' && enemy.dodgeClock > 0) enemy.dodgeClock = Math.max(0, enemy.dodgeClock - dt);
    if (enemy.kind === 'breaker' && !enemy.boss) {
      if (enemy.clubImpact && (enemy.clubImpact.time -= dt) <= 0) enemy.clubImpact = null;
      if (enemy.stunned > 0) { enemy.clubStrike = null; return; }
      return finishBreakerStrike(game, enemy, dt);
    }
    if (enemy.kind === 'cyclops') {
      if (enemy.shock && (enemy.shock.time -= dt) <= 0) enemy.shock = null;
      return updateCyclops(game, enemy, dt);
    }
    if (enemy.kind === 'ash' && enemy.ashBomb && (enemy.ashBomb.left -= dt) <= 0) {
      game.ashFields.push({ x: enemy.ashBomb.x, y: enemy.ashBomb.y, size: enemy.ashBomb.size, time: 4.2 });
      enemy.ashBomb = null;
    }
    if (enemy.kind === 'coffin') return updateCover(game, enemy, dt);
    if (enemy.finalBoss) return;
    if (enemy.stunned > 0 || enemy.ability > 0 || enemy.starSeal?.silence > 0) return;
    if (enemy.kind === 'priest') {
      const range = enemy.boss ? 180 : 135 + (enemy.threatTier || 0) * 12;
      const nearby = game.enemies.filter(e => e !== enemy && e.hp > 0 && !e.finalBoss && !e.retreated && distance(e, enemy) < range)
        .sort((a, b) => supportPriority(b) - supportPriority(a)).slice(0, enemy.boss ? 6 : 4);
      if (nearby.length) game.animate(enemy, 'bless', 0.52);
      for (const ally of nearby) {
        ally.hp = Math.min(ally.maxHp, ally.hp + (enemy.boss ? 7 : 3 + enemy.threatTier));
        ally.shield = Math.max(ally.shield || 0, enemy.boss ? 7 : 2 + enemy.threatTier);
        ally.rally = 6;
        game.effects.push({ from: enemy, to: ally, color: '#a8efbe', life: 0.5 });
      }
      if (enemy.boss && enemy.nest && enemy.nest.hp > 0 && game.threatTarget(enemy, 260) && nearby.length < 2) {
        const target = game.threatTarget(enemy, 260);
        makeEnemy(game, entry(enemy.nest, target), 'grunt', enemy.nest, target);
      }
      enemy.ability = enemy.boss ? 5 : 7;
    }
    if (enemy.kind === 'scout') {
      if (!enemy.boss && enemy.dodgeClock > SCOUT.dodgeRecovery - 0.25) return;
      const target = enemy.pounce ? game.threatTarget(enemy.pounce, 28) : game.scoutTarget(enemy, enemy.boss ? 160 : 118);
      if (!enemy.pounce) {
        if (target && distance(enemy, target) > 36 && game.clearShot(enemy, target)) {
          const fraction = Math.min(1, (enemy.boss ? 158 : SCOUT.leap) / distance(enemy, target));
          enemy.angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
          enemy.pounce = { x: enemy.x + (target.x - enemy.x) * fraction, y: enemy.y + (target.y - enemy.y) * fraction };
          enemy.ability = enemy.boss ? 1.05 : SCOUT.windup;
        }
        return;
      }
      const point = enemy.pounce;
      enemy.pounce = null;
      if (game.nav.open(point.x, point.y, 9) && game.clearShot(enemy, point) &&
          (!enemy.nest || distance(point, enemy.nest) <= radius(enemy.nest) + 100)) {
        game.effects.push({ from: { x: enemy.x, y: enemy.y }, to: point, color: '#ef9878', life: 0.21 });
        enemy.x = point.x; enemy.y = point.y;
        game.animate(enemy, 'dash', 0.28);
        if (target && distance(enemy, target) < 28 && !(target.invuln > 0)) {
          game.hurt(target, enemy.strength);
          if (target === game.player) target.invuln = 0.6;
        }
      }
      enemy.ability = enemy.boss ? 4.5 : 5;
    }
  }

  root.LastStandThreats = { MONSTERS, BOSSES, BREAKER, SCOUT, CYCLOPS, spawnCyclops, windUpCyclops, tryCyclopsStrike, tryBreakerStrike, dodgeMelee, tryAshThrow, shieldedArrow,
    NEST_HEALTH, MINOR_LAIR, SATELLITE_HEALTH, GRUNT_KIT, NEST_HEAL_DELAY, bloodGrowth, bloodCyclopsHealth, damageNest, healNest, edgeNests, cornerSatellites, tier, pressure, radius, satelliteRadius, monsterName, entry, fanWave, makeEnemy,
    spawnWanderer, refugeePeril, spread, updateCarriers, updateSatellites, settleSatelliteHit, hitSatellite, SATELLITE_STAGES, updateAbility };
})(globalThis);
