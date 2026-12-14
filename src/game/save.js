(function (root) {
  'use strict';

  const { COLS, ROWS, REALM_ROWS, CORNER_ROWS, Navigation, Exploration, distance } = root.LastStandMap;
  const { PARTS, ROLES, HOURS, WILDLIFE, FARM_SIZE, REFUGEE_REST, TOWER_RANKS, RIDING, residentMaxHp, residentIdentity } = root.LongNightRules;
  const SAVE_KEY = 'last-stand-realm-v1';
  const SLOT_COUNT = 3;
  const slotKey = slot => slot === 0 ? SAVE_KEY : SAVE_KEY + ':' + (slot + 1);
  const LEGACY_RAIDERS = { scout: { health: 3, speed: 101, damage: 1 }, breaker: { health: 19, speed: 50, damage: 2 } };

  function rebalanceRaiders(enemies) {
    for (const enemy of enemies) {
      const previous = LEGACY_RAIDERS[enemy.kind];
      if (!previous || enemy.boss || enemy.finalBoss) continue;
      const rule = root.LastStandThreats.MONSTERS[enemy.kind];
      const scale = 1 + (enemy.threatTier || 0) * 0.28;
      const extraHealth = Math.round(rule.health * scale) - Math.round(previous.health * scale);
      enemy.maxHp += extraHealth;
      if (enemy.hp > 0) enemy.hp += extraHealth;
      enemy.speed += rule.speed - previous.speed;
      enemy.strength += rule.damage - previous.damage;
      enemy.hitRadius = rule.hitRadius;
    }
  }

  function readCheckpoint(game, slot = game.saveSlot) {
    if (!game.storage) return null;
    try {
      const save = JSON.parse(game.storage.getItem(slotKey(slot)));
      if (!save || save.version !== 1 || !Array.isArray(save.exploration) ||
        ![COLS * ROWS, COLS * REALM_ROWS, COLS * CORNER_ROWS].includes(save.exploration.length) ||
        !['playing', 'safe', 'won', 'campaign'].includes(save.state)) return null;
      if (save.phase === 'clear') {
        // Old checkpoints in the dawn window already settled interest.
        save.phase = 'day';
        save.day++;
        save.phaseLeft = HOURS.day - 50 + Math.min(50, Math.max(0, save.phaseLeft ?? 50));
        save.defending = false;
      }
      return save;
    } catch (_) { return null; }
  }

  function slotSummaries(game) {
    return Array.from({ length: SLOT_COUNT }, (_, slot) => {
      const save = readCheckpoint(game, slot);
      if (!save) return null;
      const { chapter, day, state, phase } = save;
      return { chapter, day, state, phase };
    });
  }

  function saveCheckpoint(game) {
    if (!game.storage || game.tutorial) return false;
    const actor = ({ route, motion, hurtUntil, healBlock, workMotionAt, farmSearchAt, activity, huntTarget, huntPatrol,
      huntCheckAt, huntNav, huntStuck, skippedPrey, skipPreyUntil, ...rest }) => rest;
    const { altar, ...map } = game.map;
    const save = {
      version: 1, journey: game.journey, state: game.state, chapter: game.chapter, story: !!game.story, stageClear: game.stageClear || 0, doom: game.doom ? { ...game.doom, hazard: null, impact: null } : null, clearedStage: game.clearedStage || 0, caveFelled: !!game.caveFelled,
      safe: game.safe, residentId: game.residentId,
      warriorBaseHp: ROLES.warrior.hp, raiderBalance: 1,
      wildlifeBaseHp: { deer: WILDLIFE.deer.hp, bear: WILDLIFE.bear.hp },
      player: actor(game.player), residents: game.residents.map(actor), casualties: game.casualties, rescued: game.rescued, rescues: game.rescues,
      map: { ...map, helipad: altar, resources: [], occupied: [...game.claimed], ruins: [...map.ruins], nestCells: [...map.nestCells], brush: [...map.brush], ...(map.cliffs ? { cliffs: [...map.cliffs], sea: [...(map.sea || [])] } : {}) },
      walls: [...game.walls], workshops: [...game.workshops], plans: [...game.plans],
      farms: [...game.farms], farmTiles: [...game.farmTiles], towers: [...game.towers], herds: game.herds.map(site => ({ ...site, animal: site.animal && actor(site.animal) })),
      phase: game.phase, phaseLeft: game.phaseLeft, day: game.day, spawnClock: game.spawnClock, bloodGiantDay: game.bloodGiantDay,
      bloodWave: game.bloodWave,
      hasMount: game.hasMount, mountSite: game.mountSite, openingWaves: game.openingWaves,
      enemies: game.enemies.map(({ nest, pursuer, focus, ...enemy }) => ({ ...actor(enemy), nestId: nest && nest.id,
        targetId: pursuer && (pursuer === game.player ? 0 : pursuer === game.elemental ? -1 : pursuer.id) })),
      shots: game.shots.map(({ source, ...shot }) => ({ ...shot, sourceId: source === game.player ? 0 : shot.hostile ? null : source?.id })),
      tracked: game.tracked && { x: game.tracked.x, y: game.tracked.y, cell: game.tracked.cell },
      loot: game.loot, dragon: game.dragon, gathering: game.gathering, parts: game.parts, exploreCargo: game.exploreCargo,
      satelliteNests: game.satelliteNests,
      nightPost: game.nightPost,
      wallAlerts: [...game.wallAlerts],
      bank: game.bank, bankPending: game.bankPending, merchantSite: game.merchantSite, siegeCarts: game.siegeCarts.map(actor), siegeLevel: game.siegeLevel, foundation: game.foundation,
      raid: game.raid && { ...game.raid, target: game.raid.target.id, team: game.raid.team.map(p => p.id) },
      coins: game.coins, tokens: game.tokens, keptTokens: game.keptTokens, staff: game.staff, magic: game.magic,
      staffAwake: game.staffAwake, learnedSpells: game.learnedSpells, spellRanks: game.spellRanks,
      spellSlots: game.spellSlots, elemental: game.elemental && actor(game.elemental),
      spellTimers: game.spellTimers, spells: game.spells, ashFields: game.ashFields,
      relocations: game.relocations, deaths: game.deaths, bossWins: game.bossWins, startedAt: game.startedAt,
      exploration: Array.from(game.exploration.tiles)
    };
    try {
      game.storage.setItem(slotKey(game.saveSlot), JSON.stringify(save));
      game.checkpoint = save;
      return true;
    } catch (_) { game.notice('本地存档不可用'); return false; }
  }

  function restoreBarracks(game) {
    const regular = game.workshops.get('warrior');
    const legacy = game.workshops.get('barracks');
    const barracks = regular || legacy;
    if (barracks) {
      if (legacy) {
        game.workshops.delete('barracks');
        if (regular && legacy.cell !== regular.cell) game.claimed.delete(legacy.cell);
        barracks.kind = 'warrior';
        barracks.rank = 2;
      }
      barracks.rank ??= 1;
      barracks.tools ??= 0;
      game.workshops.set('warrior', barracks);
      game.claimed.add(barracks.cell);
    }
    for (const [tile, job] of game.plans) {
      if (job.kind !== 'barracks') continue;
      game.plans.delete(tile);
      if (barracks?.rank === 1 && !game.plans.has(barracks.cell)) {
        const { x, y, cell } = barracks;
        game.plans.set(cell, { ...job, x, y, cell, kind: 'barracksUpgrade', worker: null });
      } else game.refundPlan(job);
    }
  }

  function resume(game) {
    const s = game.readCheckpoint();
    if (!s) return;
    try {
      game.resetRuntime();
      for (const key of ['state', 'chapter', 'safe', 'residentId', 'player', 'residents', 'rescues', 'rescued', 'phase', 'phaseLeft', 'day',
        'spawnClock', 'loot', 'gathering', 'parts', 'exploreCargo', 'foundation', 'bank', 'merchantSite', 'coins',
        'tokens', 'keptTokens', 'staff', 'magic', 'relocations', 'deaths', 'bossWins', 'startedAt']) game[key] = s[key];
      game.story = !!s.story;  // campaigns from before the story chapters keep the old chapter 1
      game.atlasPick = s.state === 'campaign' ? s.chapter : null;
      Object.assign(game.journey, s.journey);
      game.stageClear = s.stageClear || 0;
      game.doom = s.doom ? { ...s.doom } : null;
      game.clearedStage = s.clearedStage || 0;
      game.caveFelled = !!s.caveFelled;
      game.dragon = s.dragon;
      game.bankPending = !!s.bankPending;
      game.casualties = s.casualties || [];
      game.hasMount = s.hasMount ?? true;
      game.mountSite = s.mountSite || null;
      game.openingWaves = s.openingWaves ?? (game.openingNight ? 3 : 0);
      game.bloodGiantDay = s.bloodGiantDay ?? (s.phase === 'blood' && s.bossDay === s.day ? s.day : 0);
      game.bloodWave = s.bloodWave || { wait: s.phase === 'blood' ? 18 : 7, left: 0, sent: 0 };
      game.huntClaims = new WeakMap();
      for (const person of [...game.residents, ...(game.safe || []), ...game.casualties]) {
        if (person.specialty === 'healer') person.specialty = 'ward';
        person.name = residentIdentity(person);
        game.residentId = Math.max(game.residentId || 0, person.id);
      }
      // saves from before 2026-12-13 kept a single cart
      game.siegeCarts = s.siegeCarts || (s.siegeCart ? [s.siegeCart] : []);
      for (const cart of game.siegeCarts) if (cart.maxHp === undefined) cart.hp = cart.maxHp = 34;
      game.siegeLevel = s.siegeLevel || Math.max(1, ...game.siegeCarts.map(cart => cart.rank || 1));
      game.staffAwake = s.staffAwake ?? (game.staff > 0 || game.magic > 0);
      game.learnedSpells = s.learnedSpells || {};
      game.spellRanks = s.spellRanks || {};
      const savedSlots = s.spellSlots || { KeyQ: 'KeyQ', KeyE: 'KeyE' };
      game.spellSlots = { KeyQ: savedSlots.KeyQ, KeyE: savedSlots.KeyE };
      game.elemental = s.elemental || null;
      game.spellTimers = s.spellTimers || {};
      game.spells = s.spells || [];
      game.ashFields = s.ashFields || [];
      const warriorBonus = ROLES.warrior.hp - (s.warriorBaseHp ?? 9);
      if (warriorBonus !== 0) for (const person of game.residents) {
        if (person.role === 'warrior' && !person.specialty && person.hp > 0) person.hp = Math.min(residentMaxHp(person), person.hp + warriorBonus);
      }
      game.phaseLeft = game.night ? Math.min(game.phaseLeft, HOURS[game.phase]) : game.phaseLeft;
      game.satelliteNests = s.satelliteNests || [];
      const rows = s.exploration.length / COLS;
      const { helipad, resources, ...map } = s.map;
      game.map = { ...map, altar: map.altar ?? helipad ?? null, rows, occupied: new Set(s.map.occupied), ruins: new Set(s.map.ruins), nestCells: new Set(s.map.nestCells),
        ...(s.map.cliffs ? { cliffs: new Set(s.map.cliffs), sea: new Set(s.map.sea || []) } : {}) };
      for (const site of game.map.refugees) site.ready = Math.min(site.ready ?? 0, REFUGEE_REST);
      for (const relic of game.map.materials) relic.name = PARTS.explore;
      game.camp = game.map.camp;
      game.claimed = game.map.occupied;
      for (const key of ['walls', 'workshops', 'plans', 'farms', 'towers']) game[key] = new Map(s[key]);
      for (const [tile, tower] of game.towers) {
        tower.rank ??= 1;
        tower.maxHp ??= TOWER_RANKS[tower.rank].hp;
        tower.hp ??= tower.maxHp;
        game.claimed.add(tile);
        if (tower.garrison) {
          tower.garrison.name = residentIdentity(tower.garrison);
          game.residentId = Math.max(game.residentId || 0, tower.garrison.id);
        }
      }
      for (const [tile, job] of game.plans) {
        if (job.kind === 'tower' && !game.towers.has(tile) && game.walls.has(tile)) job.legacyWallTower = true;
      }
      const oldAltar = game.map.altar;
      const { x, y, cell } = game.camp;
      if (oldAltar) {
        if (oldAltar.cell !== cell) game.claimed.delete(oldAltar.cell);
        game.map.altar = { x, y, cell };
      }
      for (const [tile, job] of game.plans) {
        if (job.kind === 'altar') game.plans.delete(tile);
      }
      for (const slot of s.reservedWorkshops || []) {
        if (game.workshops.get(slot.kind)?.cell !== slot.cell) game.claimed.delete(slot.cell);
      }
      restoreBarracks(game);
      game.farmTiles = new Set();
      for (const [tile, farm] of game.farms) {
        farm.rank ??= farm.size === 4 ? 2 : 1;
        delete farm.size;
        const footprint = game.square(tile, FARM_SIZE);
        for (const cell of footprint) game.farmTiles.add(cell);
        const job = game.plans.get(tile);
        if (job?.kind === 'farm') {
          job.tiles = footprint;
          delete job.destination;
        }
      }
      game.herds = s.herds;
      const wildlifeHp = s.wildlifeBaseHp || { deer: 3, bear: 9 };
      for (const { kind, animal } of game.herds) {
        if (animal?.hp > 0 && wildlifeHp[kind] !== undefined) {
          animal.hp += WILDLIFE[kind].hp - wildlifeHp[kind];
        }
      }
      game.nav = new Navigation(game.map.ruins, game.walls, game.map.nestCells, rows, game.map.cliffs);
      game.map.brush = Array.isArray(s.map.brush) ? new Set(s.map.brush) : game.seedBrush();
      game.exploration = new Exploration(rows, game.map.cliffs);
      game.exploration.tiles.set(s.exploration);
      game.exploration.count = s.exploration.reduce((a, b, i) => a + (b && !game.exploration.solid.has(i) ? 1 : 0), 0);
      game.exploration.radius = game.parts.explore ? 8 : 7;
      const oldMount = game.mountSite;
      if (!game.hasMount && oldMount && !game.exploration.has(oldMount) && distance(game.camp, oldMount) < RIDING.legacyNear) {
        const fartherMount = game.findMountSite();
        if (fartherMount) {
          game.claimed.delete(oldMount.cell);
          game.mountSite = fartherMount;
        }
      }
      game.camera = { x: game.player.x - 480, y: game.player.y - 300 };
      game.tracked = s.tracked === undefined || (oldAltar && s.tracked?.cell === oldAltar.cell) ? game.map.altar : s.tracked;
      game.installAltar();
      const byId = id => game.residents.find(p => p.id === id);
      game.shots = (s.shots || []).map(({ sourceId, ...shot }) => ({ ...shot, source: sourceId === 0 ? game.player : byId(sourceId) }));
      const nestById = id => game.map.nests.find(n => n.id === id);
      game.enemies = s.enemies.filter(e => !e.wardPillar).map(({ nestId, targetId, ...e }) =>
        ({ ...e, nest: nestById(nestId), pursuer: targetId === 0 ? game.player : targetId === -1 ? game.elemental : byId(targetId) }));
      if (!s.raiderBalance) rebalanceRaiders(game.enemies);
      game.raid = s.raid && { ...s.raid, target: nestById(s.raid.target), team: s.raid.team.map(byId).filter(Boolean),
        reinforcementsCalled: s.raid.reinforcementsCalled ?? s.raid.bossCalled ?? false };
      root.LongNightExpedition.restore(game);
      root.LongNightDoom.restore(game);
      game.retireInactiveBosses();
      const giantHealth = root.LastStandThreats.bloodCyclopsHealth(game.bloodGiantDay || game.day);
      for (const enemy of game.enemies) {
        if (!enemy.bloodAssault || enemy.hp <= 0 || !(enemy.maxHp > 0) || enemy.maxHp === giantHealth) continue;
        enemy.hp = Math.max(1, Math.round(giantHealth * enemy.hp / enemy.maxHp));
        enemy.maxHp = giantHealth;
      }
      // an old day-time recall (`defending`) comes back as a standing order at the fire
      game.nightPost = game.canIssueOrders ? s.nightPost || (s.defending && !game.night ? { x: game.camp.x, y: game.camp.y } : null) : null;
      game.wallAlerts = new Map(game.night ? s.wallAlerts || [] : []);
      game.syncGates();
      for (const person of game.residents) if (person.hp <= 0) game.recordResidentLoss(person);
      if (game.stage) root.LongNightJourney.updateGuide(game);
      game.notice('已从最近的存档继续');
    } catch (_) { game.resetRealm([]); game.state = 'menu'; game.checkpoint = null; game.notice('存档无法读取'); }
  }

  root.LongNightSave = { SLOT_COUNT, readCheckpoint, slotSummaries, saveCheckpoint, resume };
})(globalThis);
