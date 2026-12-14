// 试玩记录器：挂在一局游戏上，按时间采样、按夜结算、记关键节点和异常。只读，不改规则。
(function (root) {
  'use strict';
  const { distance } = root.LastStandMap;
  const COMBAT = ['archer', 'warrior', 'priest'];

  function attach(game, bot = null) {
    const rec = {
      chapter: game.chapter, story: !!game.story, samples: [], nights: [], milestones: {}, notices: {}, losses: [],
      kingDeaths: 0, breaches: [], parts: {}, raids: [], result: null, lostReason: null, hoard: 0, idleResidents: 0,
      errors: [], night: null, nightLog: null
    };
    const at = () => ({ day: game.day, t: Math.round(game.startedAt) });
    const mark = key => { if (!rec.milestones[key]) rec.milestones[key] = at(); };
    const wrap = (name, after, before) => {
      const original = game[name];
      game[name] = function (...args) {
        const ctx = before ? before.apply(this, args) : undefined;
        const out = original.apply(this, args);
        if (after) after.call(this, out, ctx, ...args);
        return out;
      };
    };

    wrap('notice', null, message => {
      const key = String(message).replace(/\d+/g, '#');
      rec.notices[key] = (rec.notices[key] || 0) + 1;
    });
    wrap('respawn', () => { rec.kingDeaths++; });
    wrap('recordResidentLoss', (out, before, person, reason = '阵亡') => {
      if (game.casualties.length > before) rec.losses.push({ ...at(), role: person.role, tier: person.tier || 0, reason, night: game.night });
    }, () => game.casualties.length);
    wrap('collectPart', (out, ctx, kind) => { rec.parts[kind] = at(); mark('part:' + kind); });
    wrap('completeStage', () => { rec.result = 'clear'; mark('clear'); });
    wrap('evacuate', () => { if (game.state === 'safe' || game.state === 'won') { rec.result = 'clear'; mark('evacuate'); } });
    wrap('fail', (out, ctx, reason) => { rec.result = 'lost'; rec.lostReason = reason; });
    wrap('dispatchRaid', (out, before, final) => {
      if (game.raid && game.raid !== before) {
        rec.raids.push({ ...at(), final: !!final, team: game.raid.team.length, target: game.raid.target.minor ? 'minor' : 'main', end: null });
        mark(final ? 'finalRaid' : 'raid');
      }
    }, () => game.raid);
    wrap('changePhase', (out, ctx, phase) => {
      if (game.night) startNight();
      else endNight();
    });

    const journey = root.LongNightJourney, wallHit = journey.wallHit;
    journey.wallHit = function (g, wall, previous, enemy) {
      const out = wallHit.apply(this, arguments);
      if (g === game && previous > 0 && wall.hp <= 0) rec.breaches.push({ ...at(), gate: !!(wall.gate || wall.gateId != null), night: game.night });
      return out;
    };

    function census() {
      const people = game.residents.filter(p => p.hp > 0 && !p.merchant);
      const roles = {};
      for (const p of people) roles[p.role] = (roles[p.role] || 0) + 1;
      const walls = [...game.walls.values()].filter(w => !w.temporary);
      return {
        people: people.length, roles, fighters: people.filter(p => COMBAT.includes(p.role)).length,
        walls: walls.length, wallRank: walls.length ? +(walls.reduce((s, w) => s + (w.rank || 1), 0) / walls.length).toFixed(2) : 0,
        towers: game.towers.size, farms: game.farms.size, carts: game.siegeCarts.length, camp: game.camp.level
      };
    }

    function startNight() {
      rec.night = { day: game.day, phase: game.phase, start: census(), campMin: game.camp.hp, campMax: game.camp.maxHp,
        kingMin: game.player.hp, peakEnemies: 0, deathsBefore: rec.losses.length, breachesBefore: rec.breaches.length,
        kingDeathsBefore: rec.kingDeaths, coins: game.coins };
    }

    function endNight() {
      const n = rec.night;
      if (!n) return;
      const report = game.journey?.night || {};
      rec.nights.push({
        day: n.day, blood: n.phase === 'blood', doom: !!game.doom, campMinPct: +(n.campMin / Math.max(1, n.campMax)).toFixed(2),
        kingMinPct: +(n.kingMin / Math.max(1, game.player.maxHp)).toFixed(2), peakEnemies: n.peakEnemies,
        losses: rec.losses.length - n.deathsBefore, breaches: rec.breaches.length - n.breachesBefore,
        kingDeaths: rec.kingDeaths - n.kingDeathsBefore, kills: report.kills ?? null, crystals: report.crystals ?? null,
        people: n.start.people, fighters: n.start.fighters, walls: n.start.walls, towers: n.start.towers
      });
      rec.night = null;
    }

    let clock = 0, sampleClock = 0;
    rec.tick = dt => {
      if (game.state !== 'playing') return;
      clock += dt;
      if (rec.night) {
        rec.night.campMin = Math.min(rec.night.campMin, game.camp.hp);
        rec.night.kingMin = Math.min(rec.night.kingMin, game.player.hp);
        rec.night.peakEnemies = Math.max(rec.night.peakEnemies, game.enemies.filter(e => e.hp > 0).length);
      }
      if (clock < 1) return;
      const span = clock;
      clock = 0;
      const c = census();
      // 金币闲置：攒着超过 150 又不是为了升营地
      const nextCamp = root.LongNightRules.CAMP_UPGRADE_COSTS[game.camp.level];
      if (game.coins > Math.max(150, (game.camp.level < game.campCap ? nextCamp || 0 : 0) + 40)) rec.hoard += span;
      rec.idleResidents += game.residents.filter(p => p.hp > 0 && p.arrived && p.role === 'resident' && !p.merchant).length * span;
      if (game.camp.level) mark('camp' + game.camp.level);
      for (const kind of game.workshops.keys()) mark('ws:' + kind);
      if (c.walls) mark('firstWall');
      if (c.towers) mark('firstTower');
      if (c.farms) mark('firstFarm');
      if (game.staffAwake) mark('staffAwake');
      if (game.hasMount) mark('mount');
      for (const n of [5, 10, 15, 20, 30]) if (c.people >= n) mark('people' + n);
      for (const raid of rec.raids) if (!raid.end && (!game.raid || game.raid.returning)) raid.end = at();
      if ((sampleClock += span) >= 10) {
        sampleClock = 0;
        rec.samples.push({ ...at(), phase: game.phase, coins: game.coins, tokens: game.tokens, ...c,
          campHp: Math.round(game.camp.hp), enemies: game.enemies.filter(e => e.hp > 0).length,
          plans: game.plans.size, parts: Object.keys(game.parts).filter(k => game.parts[k]).length,
          king: Math.round(game.player.hp), botGoal: bot?.goal?.kind || null });
      }
    };

    rec.finish = () => {
      endNight();
      if (!rec.result) rec.result = game.state === 'lost' ? 'lost' : game.state === 'safe' || game.state === 'won' ? 'clear' : 'timeout';
      if (game.state === 'lost' && !rec.lostReason) rec.lostReason = game.lostReason;
      const c = census();
      return {
        chapter: game.chapter, story: rec.story, result: rec.result, lostReason: rec.lostReason, day: game.day,
        seconds: Math.round(game.startedAt), final: c, milestones: rec.milestones, nights: rec.nights, samples: rec.samples,
        losses: rec.losses, kingDeaths: rec.kingDeaths, breaches: rec.breaches.length, parts: rec.parts, raids: rec.raids,
        hoardSeconds: Math.round(rec.hoard), idleResidentSeconds: Math.round(rec.idleResidents),
        notices: Object.entries(rec.notices).sort((a, b) => b[1] - a[1]).slice(0, 25),
        bot: bot ? { strategy: bot.plan.name, actions: bot.actions, idle: Math.round(bot.idle), busy: Math.round(bot.busy),
          stuck: bot.stuck.count, notes: bot.notes.slice(-40) } : null,
        doom: game.doom ? { stage: game.doom.stage, bossHp: Math.round(root.LongNightDoom.boss(game)?.hp || 0) } : null,
        errors: rec.errors
      };
    };
    return rec;
  }

  // 开一局：主线章节（story）或旧战役；chapter>1 时可带老兵
  function start(game, { chapter = 1, story = true, veterans = 0 } = {}) {
    game.state = 'menu';
    game.modal = null;
    game.tutorial = null;
    game.story = story;
    game.safe = [];
    game.casualties = [];
    game.chapter = chapter;
    game.staff = game.magic = game.keptTokens = game.residentId = 0;
    game.staffAwake = false;
    game.learnedSpells = {};
    game.spellRanks = {};
    game.hasMount = false;
    const team = [];
    const roles = ['archer', 'warrior', 'archer', 'builder', 'archer', 'farmer', 'warrior', 'archer'];
    for (let i = 0; i < veterans; i++) team.push({ id: ++game.residentId, role: roles[i % roles.length], tier: 1, name: null });
    game.resetRealm(team);
    game.state = 'playing';
    game.speed = 1;
    game.clearInput();
    return game;
  }

  // 每章默认最多玩到第几天（终局在第 40 夜，召龙章节放到 42 天）
  const DAY_LIMIT = { lairBoss: 14, bloodMoon: 8, relicCave: 22, battle: 26, evacuate: 42 };

  // 一局完整会话：开局 + 机器人 + 记录器；run(秒) 分段推进，便于外部汇报进度
  function session(opts = {}) {
    const game = globalThis.lastStandGame;
    start(game, opts);
    const bot = root.LongNightBot.create(game, opts.strategy || 'balanced', opts.overrides || {});
    const rec = attach(game, bot);
    const dt = opts.dt || 1 / 20;
    const maxDay = opts.maxDay || DAY_LIMIT[game.stage?.goal] || 42;
    const s = { game, bot, rec, dt, maxDay, done: false, error: null };
    s.run = seconds => {
      let left = seconds;
      // 每段最多占用 60 秒真实时间，让外部的超时检查有机会介入
      const wall = performance.now() + 60000;
      try {
        while (left > 0 && !s.done && performance.now() < wall) {
          bot.step(dt);
          game.speed = 1;
          game.update(dt);
          rec.tick(dt);
          left -= dt;
          if (game.state !== 'playing' && game.state !== 'campaign') s.done = true;
          if (game.day > maxDay) s.done = true;
        }
      } catch (error) {
        s.error = String(error && error.stack || error).slice(0, 1200);
        rec.errors.push(s.error);
        s.done = true;
      }
      return { done: s.done, day: game.day, phase: game.phase, people: game.residents.filter(p => p.hp > 0).length,
        coins: game.coins, state: game.state, t: Math.round(game.startedAt), error: s.error };
    };
    s.finish = () => rec.finish();
    return s;
  }

  root.LongNightPlaytest = { attach, start, session, DAY_LIMIT };
})(globalThis);
