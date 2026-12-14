// 自动试玩机器人：在页面里驱动国王，按真实玩家能做的操作推进一局。
// 移动走虚拟摇杆（game.joy），攻击按住空格（自动瞄准），交互和建造调用玩家按钮背后的同一批方法。
// 不改游戏状态以外的任何规则；只读 nav / exploration 做寻路和探索决策。
(function (root) {
  'use strict';
  const { COLS, SIZE, cell, center, distance } = root.LastStandMap;
  const R = root.LongNightRules;
  const { WORKSHOPS, WORKSHOP_UPGRADES, CAMP_UPGRADE_COSTS, TOWER_RANKS, FARM_UPGRADES, SIEGE_RANKS, STAFF_RANGE,
    STAFF_AWAKEN_COST, ROLES, REFUGEE_COST, MAX_CAMP_LEVEL } = R;

  // 策略：兵种比例、留底金币、远征门槛、城墙圈数等。数值是“普通玩家”的粗略画像，可在命令行覆盖。
  const STRATEGIES = {
    balanced: { label: '均衡', mix: { archer: 0.42, warrior: 0.26, builder: 0.12, farmer: 0.2 }, reserve: 6,
      raidAt: 12, finalAt: 15, rings: [5, 7], towers: 4, carts: 2, farmsPerFarmer: 1, explore: 1, stone: true, bank: true, spells: true,
      order: ['builderUpgrade', 'camp', 'archerUpgrade', 'barracksUpgrade'] },
    turtle: { label: '龟缩种田', mix: { archer: 0.4, warrior: 0.15, builder: 0.18, farmer: 0.27 }, reserve: 10,
      raidAt: 14, finalAt: 18, rings: [5, 7, 9], towers: 6, carts: 3, farmsPerFarmer: 1, explore: 0.6, stone: true, bank: true, spells: true,
      order: ['builderUpgrade', 'camp', 'archerUpgrade', 'barracksUpgrade'] },
    rush: { label: '速攻', mix: { archer: 0.45, warrior: 0.38, builder: 0.08, farmer: 0.09 }, reserve: 3,
      raidAt: 8, finalAt: 15, rings: [5], towers: 2, carts: 1, farmsPerFarmer: 1, explore: 1.3, stone: false, bank: false, spells: true,
      order: ['camp', 'barracksUpgrade', 'archerUpgrade'] },
    lazy: { label: '只守不建', mix: { archer: 0.7, warrior: 0.3, builder: 0, farmer: 0 }, reserve: 0,
      raidAt: 99, finalAt: 99, rings: [], towers: 0, carts: 0, farmsPerFarmer: 0, explore: 0.3, stone: false, bank: false, spells: false,
      order: ['camp'] }
  };

  const THINK = 0.5;
  const tileOf = (dx, dy, base) => base + dy * COLS + dx;
  const col = i => i % COLS, row = i => Math.floor(i / COLS);

  function create(game, name = 'balanced', overrides = {}) {
    const plan = { ...STRATEGIES[name] || STRATEGIES.balanced, ...overrides, name };
    const bot = {
      game, plan, goal: null, think: 0, banned: new Map(), stuck: { at: null, time: 0, count: 0 },
      castWait: 0, raidCooldown: 0, raidStarted: 0, raidPenalty: 0, lastRaid: null, lastAction: '', idle: 0, busy: 0, actions: {}, notes: [],
      step(dt) { step(bot, dt); }, release() { release(bot); }
    };
    return bot;
  }

  function release(bot) {
    const g = bot.game;
    g.joy = null;
    g.keys.delete('Space');
  }

  function count(bot, key) { bot.actions[key] = (bot.actions[key] || 0) + 1; bot.lastAction = key; }

  // ---------- 每帧：移动 + 开火；每 0.5 秒：决策 ----------
  function step(bot, dt) {
    const g = bot.game;
    if (g.state === 'campaign') { g.beginChapter(); return; }
    if (g.state !== 'playing') { release(bot); return; }
    if (g.modal) { handleModal(bot); if (g.modal) return; }
    bot.think -= dt;
    if (bot.think <= 0) {
      bot.think = THINK;
      decide(bot);
    }
    fire(bot);
    move(bot, dt);
    if (bot.goal?.kind === 'idle') bot.idle += dt; else bot.busy += dt;
  }

  // 机器人自己打开的远征面板在 launchRaid 里当场处理；其余弹窗（事件、维修、富商等）一律关掉，记一笔
  function handleModal(bot) {
    const g = bot.game;
    count(bot, 'closeModal:' + g.modal);
    g.modal = null;
  }

  // ---------- 开火：射程内有怪就按住空格（游戏自带自动瞄准） ----------
  function fire(bot) {
    const g = bot.game, p = g.player;
    if (!g.staffAwake) { g.keys.delete('Space'); return; }
    const target = g.enemies.some(e => e.hp > 0 && !e.flying && distance(e, p) < STAFF_RANGE - 15) ||
      g.enemies.some(e => e.hp > 0 && distance(e, p) < STAFF_RANGE - 15);
    if (target) g.keys.add('Space'); else g.keys.delete('Space');
    if (target && bot.plan.spells) castAtCrowd(bot);
  }

  // 施法：落雷砸最密的一团（至少 3 只），旋风在怪多且贴近篝火时拉怪
  function castAtCrowd(bot) {
    const g = bot.game, p = g.player;
    if (g.tokens < 2 || bot.castWait > g.clock) return;
    bot.castWait = g.clock + 0.5;
    const near = g.enemies.filter(e => e.hp > 0 && distance(e, p) < STAFF_RANGE - 10 && g.exploration.has(e));
    if (near.length < 3) return;
    for (const key of ['KeyQ', 'KeyE']) {
      if (!g.spellRank(key) || g.spellTimers?.[key] > 0) continue;
      const rule = R.SPELLS[key].ranks[g.spellRank(key) - 1];
      let best = null, most = 0;
      for (const e of near) {
        const n = near.filter(o => distance(o, e) <= rule.radius).length;
        if (n > most) { most = n; best = e; }
      }
      const need = key === 'KeyQ' ? 3 : 5;
      if (!best || most < need || !g.clearShot(p, best)) continue;
      if (key === 'KeyE' && distance(best, g.camp) > 260) continue;
      if (g.castSpell(key, false, { x: best.x, y: best.y })) { count(bot, 'cast:' + key); return; }
    }
  }

  // ---------- 移动：沿友方寻路场走下一格，用摇杆向量表达方向 ----------
  function openTile(g, i, from) {
    if (i >= 0 && i < g.nav.length && !g.nav.blocked(i, true)) return i;
    let best = -1, bestD = Infinity;
    for (const d of [1, -1, COLS, -COLS, COLS + 1, COLS - 1, -COLS + 1, -COLS - 1]) {
      const j = i + d;
      if (j < 0 || j >= g.nav.length || Math.abs(col(j) - col(i)) > 1 || g.nav.blocked(j, true)) continue;
      const dd = Math.hypot(col(j) - col(from), row(j) - row(from));
      if (dd < bestD) { best = j; bestD = dd; }
    }
    return best;
  }

  function move(bot, dt) {
    const g = bot.game, p = g.player, goal = bot.goal;
    if (!goal?.at || distance(p, goal.at) <= (goal.range || 30) * 0.7) { g.joy = null; bot.stuck.time = 0; return; }
    const from = cell(p.x, p.y), to = openTile(g, cell(goal.at.x, goal.at.y), from);
    let point = goal.at;
    if (to >= 0 && to !== from) {
      const next = g.nav.next(from, to, false, true);
      if (next >= 0 && next !== to) point = center(next);
      else if (next === to) point = g.nav.blocked(cell(goal.at.x, goal.at.y), true) ? center(to) : goal.at;
    }
    const a = g.screen(p), b = g.screen(point);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 1) { g.joy = null; return; }
    const far = distance(p, goal.at) > 260 && g.hasMount && !p.mountResting;
    const push = far ? 60 : 42;
    g.joy = { id: 'bot', baseX: 0, baseY: 0, x: dx / len * push, y: dy / len * push };
    // 卡住检测：3 秒挪不到 8 像素就放弃这个目标一阵子
    const s = bot.stuck;
    if (!s.at || s.goal !== goal.key) { s.at = { x: p.x, y: p.y }; s.time = 0; s.goal = goal.key; return; }
    s.time += dt;
    if (s.time >= 3) {
      if (distance(s.at, p) < 8) {
        s.count++;
        bot.banned.set(goal.key, g.clock + 40);
        bot.notes.push({ t: Math.round(g.clock), day: g.day, note: '卡住：' + goal.key });
        bot.goal = null;
      }
      s.at = { x: p.x, y: p.y }; s.time = 0;
    }
  }

  // ---------- 决策 ----------
  function decide(bot) {
    const g = bot.game;
    reviewRaid(bot);
    economy(bot);
    if (g.modal) return;
    bot.goal = chooseGoal(bot);
    const goal = bot.goal;
    if (goal?.act && distance(g.player, goal.at) <= goal.range) {
      goal.act();
      count(bot, goal.kind);
      if (goal.once) bot.banned.set(goal.key, g.clock + (goal.cooldown || 4));
    }
  }

  // 留底：策略留底 + 国王复活费（复活费随死亡次数上涨，封顶按 17 金计）
  const reserve = bot => bot.plan.reserve + Math.min(bot.game.reviveCost, 17);
  // 存钱目标：快要买得起的大件（营地升级 > 猎弓工坊 > 木匠棚 > 兵营）。低优先级开销要先给它留够
  // 血月当天和前一天：防御优先，不为升级攒钱
  const bloodSoon = g => !g.night && (g.day % R.BLOOD_CYCLE === 0 || g.day % R.BLOOD_CYCLE === R.BLOOD_CYCLE - 1);

  function saving(bot) {
    const g = bot.game, next = CAMP_UPGRADE_COSTS[g.camp.level];
    if (bloodSoon(g)) return { kind: null, cost: 0 };
    for (const kind of bot.plan.order) {
      if (kind === 'camp') {
        if (g.camp.level < g.campCap && next != null && campUpgradeWanted(bot, 4)) return { kind: 'camp', cost: next };
        continue;
      }
      if (kind === 'builderUpgrade' && !bot.plan.stone) continue;
      const q = g.inspectWorkshopUpgrade(kind);
      if (!q.problem || /金币/.test(q.problem)) return { kind, cost: WORKSHOP_UPGRADES[kind].price };
    }
    return { kind: null, cost: 0 };
  }
  // 低优先级开销可动用的钱
  const spare = bot => bot.game.coins - reserve(bot) - saving(bot).cost;
  const banned = (bot, key) => (bot.banned.get(key) || 0) > bot.game.clock;
  const alive = g => g.residents.filter(p => p.hp > 0 && !p.merchant);
  const roleCount = (g, role) => g.residents.filter(p => p.hp > 0 && p.role === role).length;
  const fighters = g => g.raidCandidates().filter(p => ['archer', 'warrior'].includes(p.role)).length;
  const home = g => g.nav.field(g.camp.cell, false, true);

  // 从当前位置回营要多少秒
  function walkBack(g, from = g.player) {
    const steps = home(g)[cell(from.x, from.y)];
    const tiles = steps >= 0 ? steps : distance(from, g.camp) / SIZE * 1.4;
    return tiles * SIZE / Math.max(80, g.playerPace) + 6;
  }

  function reachable(g, point) {
    const field = home(g), i = cell(point.x, point.y);
    if (field[i] >= 0) return true;
    for (const d of [1, -1, COLS, -COLS]) if (field[i + d] >= 0) return true;
    return false;
  }

  // 白天还剩多少秒可以在外面活动
  function daylight(g) { return g.night ? 0 : g.phaseLeft; }

  function chooseGoal(bot) {
    const g = bot.game, p = g.player, plan = bot.plan;
    const goal = (kind, at, range, act, extra = {}) => ({ kind, at, range, act, key: extra.key || kind, ...extra });
    const campGoal = (kind, act) => goal(kind, g.camp, 70, act);
    const light = daylight(g);
    const lowHp = p.hp < p.maxHp * 0.35;

    // 跟随出征队
    if (g.raid && !g.raid.returning) {
      const team = g.raid.team.filter(m => m.hp > 0);
      if (team.length) {
        const cx = team.reduce((s, m) => s + m.x, 0) / team.length, cy = team.reduce((s, m) => s + m.y, 0) / team.length;
        if (g.clock - bot.raidStarted > 240 && !g.raid.final) { g.cancelRaid(); count(bot, 'cancelRaid'); }
        // 打不动就撤：队伍倒下一半而巢穴还剩三成以上
        const start = bot.lastRaid?.team.length || team.length, target = g.raid.target;
        // 首领已倒、只剩拆核心时不撤
        const bossDown = g.raid.stage === 'siege' || g.raid.stage === 'boss' && !g.enemies.some(e => e.hp > 0 && e.finalBoss && e.nest === target);
        if (team.length < start / 2 && target && target.hp > target.maxHp * 0.3 && !bot.retreated && !bossDown) {
          bot.retreated = true;
          g.cancelRaid();
          count(bot, 'retreat');
          const boss = g.enemies.find(e => e.hp > 0 && e.finalBoss && e.nest === target);
          const phase = g.raid.stage === 'guards' ? '守军第 ' + ((g.raid.waveIndex ?? 0) + 1) + ' 波' :
            g.raid.stage === 'boss' ? '首领余 ' + Math.round(100 * (boss ? boss.hp / boss.maxHp : 0)) + '%' : g.raid.stage || '';
          bot.notes.push({ t: Math.round(g.clock), day: g.day, note: '远征撤退 · 剩 ' + team.length + '/' + start + ' · ' + phase });
        }
        return goal('followRaid', lowHp ? g.camp : { x: cx, y: cy }, 90, null);
      }
    }
    // 夜里或低血：回篝火
    if (g.night || lowHp || light < walkBack(g) + 12) {
      const post = g.night ? nightPost(g) : g.camp;
      return goal('defend', post, 40, null);
    }
    // 终局倒计时、召龙
    if (g.map.altar && (!g.dragon || g.dragon.arrival <= 0) && !(g.journey.guardSeconds > 0) &&
        (!g.raid || g.raid.returning) && !banned(bot, 'altar')) {
      return goal('altar', g.map.altar, 50, () => g.summon(), { once: true, cooldown: 3 });
    }
    if (g.dragon) return goal('waitDragon', g.map.altar || g.camp, 40, null);
    // 战利品：心核
    const battle = g.loot.find(item => item.kind === 'battle');
    if (battle && reachable(g, battle) && light > walkBack(g, battle) * 2 + 10) return goal('pickBattle', battle, 18, null);
    // 交付古符
    if (g.exploreCargo) return campGoal('deliverRelic', () => g.interact());
    // 营地升级
    const cost = CAMP_UPGRADE_COSTS[g.camp.level], save = saving(bot);
    if (g.camp.level < g.campCap && cost != null && campUpgradeWanted(bot) &&
        g.coins >= cost + reserve(bot) + (save.kind && save.kind !== 'camp' ? save.cost : 0)) {
      return campGoal('campUpgrade', () => g.upgrade());
    }
    // 唤醒法杖 / 强化
    if (!g.staffAwake && g.tokens >= STAFF_AWAKEN_COST) return campGoal('awakenStaff', () => g.awakenStaff());
    // 法杖强化：伤害和攻速交替升；修道院和牧师需要魔晶时先留着
    const keepTokens = g.workshops.has('priest') || g.parts.explore ? 20 : 4;
    const evolve = g.staff <= g.magic ? 'staff' : 'magic';
    if (g.staffAwake && g[evolve] < 4 && g.tokens >= keepTokens + 5 + g[evolve] * 3) return campGoal('evolve:' + evolve, () => g.evolve(evolve));
    if (g.staffAwake && g.staff < 4 && g.tokens >= keepTokens + 5 + g.staff * 3) return campGoal('evolve:staff', () => g.evolve('staff'));
    // 招募难民
    const refugee = bestRefugee(bot);
    if (refugee) return goal('recruit', refugee, 70, () => g.recruit(refugee), { key: 'recruit' + refugee.cell, once: true, cooldown: 2 });
    // 古符
    const relic = g.map.materials.find(m => !m.taken && g.exploration.has(m));
    if (relic && !banned(bot, 'relic') && reachable(g, relic) && light > walkBack(g, relic) * 2 + 15) {
      return goal('relic', relic, 50, () => g.interact(), { key: 'relic', once: true, cooldown: 3 });
    }
    // 远征
    const raid = raidGoal(bot);
    if (raid) return raid;
    // 富商与银行
    if (plan.bank && g.merchantSite && g.exploration.has(g.merchantSite) && spare(bot) >= 30 &&
        reachable(g, g.merchantSite) && light > walkBack(g, g.merchantSite) * 2.5 + 20 && !banned(bot, 'merchant')) {
      return goal('merchant', g.merchantSite, 70, () => g.recruitMerchant(), { once: true, cooldown: 5 });
    }
    if (g.bank && g.bank.deposited !== g.day && spare(bot) >= 10) {
      return goal('deposit', g.bankLocation || g.camp, 50, () => g.deposit(), { once: true, cooldown: 20 });
    }
    // 打造基座
    if (g.stage?.goal === 'evacuate' || !g.stage) {
      if (!g.parts.craft && !g.foundation && g.camp.level >= 3 && roleCount(g, 'builder') >= 2) {
        return campGoal('craftFoundation', () => g.craftFoundation());
      }
    }
    // 马
    if (!g.hasMount && g.mountSite && g.exploration.has(g.mountSite) && spare(bot) >= 5 &&
        reachable(g, g.mountSite) && light > walkBack(g, g.mountSite) * 2 + 15 && !banned(bot, 'mount')) {
      return goal('mount', g.mountSite, 50, () => g.mountHorse(), { once: true, cooldown: 5 });
    }
    // 探索
    const frontier = exploreTarget(bot);
    if (frontier) return goal('explore', frontier, 30, null, { key: 'explore' + cell(frontier.x, frontier.y) });
    return goal('idle', g.camp, 70, null);
  }

  // 夜里站在篝火和最近的威胁之间，离篝火不超过 70
  function nightPost(g) {
    const threat = g.enemies.filter(e => e.hp > 0).sort((a, b) => distance(a, g.camp) - distance(b, g.camp))[0];
    if (!threat || distance(threat, g.camp) > 500) return g.camp;
    const d = distance(threat, g.camp), k = Math.min(70, d * 0.4) / d;
    return { x: g.camp.x + (threat.x - g.camp.x) * k, y: g.camp.y + (threat.y - g.camp.y) * k };
  }

  function campUpgradeWanted(bot, slack = 0) {
    const g = bot.game, people = alive(g).length + slack;
    if (g.camp.level === 0) return roleCount(g, 'archer') >= 2 && (roleCount(g, 'builder') >= 1 || !bot.plan.mix.builder) &&
      (g.walls.size >= 8 || !bot.plan.rings.length);
    if (g.camp.level === 1) return people >= 6 && roleCount(g, 'builder') >= 1;
    if (g.camp.level === 2) return people >= 12;
    return people >= 18;
  }

  function bestRefugee(bot) {
    const g = bot.game, ready = root.LongNightRecruitment.ready, light = daylight(g);
    if (g.coins < REFUGEE_COST) return null;
    let best = null, bestScore = Infinity;
    for (const site of g.map.refugees) {
      if (!ready(site) || !g.exploration.has(site) || banned(bot, 'recruit' + site.cell) || !reachable(g, site)) continue;
      const back = walkBack(g, site), there = walkBack(g) + back;
      if (light < there + back + 15) continue;
      const score = distance(g.player, site) + distance(site, g.camp) * 0.5;
      if (score < bestScore) { best = site; bestScore = score; }
    }
    return best;
  }

  // 探索：挑一块未揭开、能走到、离营地不太远的地块；远离已知巢穴
  function exploreTarget(bot) {
    const g = bot.game, plan = bot.plan, light = daylight(g);
    if (plan.explore <= 0 || light < 45) return null;
    const field = home(g), tiles = g.exploration.tiles, nests = g.map.nests.filter(n => n.hp > 0 && g.exploration.has(n));
    // 兵够了却还没找到要打的巢穴：朝它的方向探（第一章有金色引导，其他章节玩家也能从地图方位判断）
    const seek = raidReady(bot) && wantedNests(bot).find(n => !g.exploration.has(n));
    const limit = seek ? 60 : Math.min(40, (9 + g.day * 2.5) * plan.explore);
    const pace = Math.max(80, g.playerPace) / SIZE;
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < tiles.length; i += 1) {
      if (tiles[i] || field[i] < 0 || field[i] > limit) continue;
      if (banned(bot, 'explore' + i)) continue;
      const at = center(i);
      if (nests.some(n => distance(n, at) < (n.minor ? 200 : 280))) continue;
      if (g.satelliteNests.some(n => n.hp > 0 && distance(n, at) < 180)) continue;
      const trip = field[i] / pace * 2 + 15;
      if (trip > light) continue;
      const score = seek ? distance(seek, at) / SIZE * 3 + field[i] * 0.3 : distance(g.player, at) / SIZE + field[i] * 0.6;
      if (score < bestScore) { best = i; bestScore = score; }
    }
    return best >= 0 ? center(best) : null;
  }

  // ---------- 远征 ----------
  // 本章要打的巢穴（不管是否已发现）
  function wantedNests(bot) {
    const g = bot.game, goal = g.stage?.goal;
    const live = g.map.nests.filter(n => n.hp > 0);
    if (goal === 'lairBoss') return live.filter(n => n.minor);
    if (goal === 'bloodMoon') return [];
    if (goal === 'relicCave' && !g.parts.explore) return [];
    if (goal === 'evacuate' && g.parts.battle) return [];
    return live.filter(n => !n.minor).sort((a, b) => distance(a, g.camp) - distance(b, g.camp));
  }

  // 出征门槛：人数够、战士至少三成（全是弓手的队伍打魔窟基本是送）；吃过大亏后门槛 +2
  function raidReady(bot) {
    const g = bot.game, goal = g.stage?.goal, n = fighters(g) - bot.raidPenalty;
    const warriors = g.raidCandidates().filter(p => p.role === 'warrior').length;
    const need = goal === 'lairBoss' || goal === 'relicCave' ? bot.plan.raidAt : bot.plan.finalAt;
    if (n < need || warriors < Math.ceil(need * 0.3)) return false;
    return goal === 'lairBoss' || goal === 'relicCave' || g.camp.level >= MAX_CAMP_LEVEL;
  }

  // 远征回来后看损失：折损过半就把门槛提高
  function reviewRaid(bot) {
    const g = bot.game, last = bot.lastRaid;
    if (!last || g.raid && !g.raid.returning) return;
    if (g.raid?.returning) return;
    const back = last.team.filter(p => p.hp > 0).length;
    if (back < last.team.length / 2) {
      bot.raidPenalty += back <= last.team.length / 4 ? 4 : 2;
      bot.raidCooldown = g.day + 2;
      bot.notes.push({ t: Math.round(g.clock), day: g.day, note: '远征折损 ' + (last.team.length - back) + '/' + last.team.length + '，提高门槛' });
    }
    bot.lastRaid = null;
  }

  function raidGoal(bot) {
    const g = bot.game, plan = bot.plan, goal = g.stage?.goal;
    if (g.raid || g.night || g.phaseLeft < 110 || bot.raidCooldown > g.day || banned(bot, 'raid')) return null;
    const nests = g.discoveredNests().filter(n => n.hp > 0 && !(n.repair > 0));
    if (!nests.length) return null;
    const minor = nests.find(n => n.minor), main = nests.filter(n => !n.minor);
    if (!raidReady(bot)) return null;
    let target = null, final = false;
    if (goal === 'lairBoss') target = minor || null;
    else if (goal === 'battle' || goal === 'evacuate' || !g.stage) {
      const needBattle = goal === 'battle' || !g.parts.battle;
      if (needBattle && main.length) { target = main[0]; final = true; }
    } else if (goal === 'relicCave') {
      if (g.parts.explore && main.length) target = main[0];
    }
    if (!target) return null;
    return { kind: 'raid', key: 'raid', at: g.camp, range: 70, once: true, cooldown: 30, act: () => launchRaid(bot, target, final) };
  }

  function launchRaid(bot, target, final) {
    const g = bot.game;
    g.prepareRaid();
    if (g.modal !== 'raid') return;
    g.raidTarget = target;
    g.assembleExpedition();
    if (!final) for (const p of g.raidCandidates()) if (['builder', 'priest'].includes(p.role)) g.selected.delete(p.id);
    const before = g.raid;
    g.dispatchRaid(final);
    if (g.modal === 'raid') g.modal = null;
    if (g.raid && g.raid !== before) {
      bot.lastRaid = { team: [...g.raid.team] };
      bot.retreated = false;
      bot.raidStarted = g.clock;
      bot.raidCooldown = g.day + 1;
      bot.notes.push({ t: Math.round(g.clock), day: g.day, note: (final ? '主巢决战' : '远征') + ' · ' + g.raid.team.length + ' 人' });
    }
  }

  // ---------- 经济：不需要走动的操作（工坊、目标人数、城墙、弓塔、农舍、升级） ----------
  function withReserve(g, reserve, fn) {
    const keep = Math.min(reserve, g.coins);
    g.coins -= keep;
    try { return fn(); } finally { g.coins += keep; }
  }

  function economy(bot) {
    const g = bot.game, plan = bot.plan;
    if (g.raid && g.raid.final && !g.raid.returning) return;
    if (g.journey.event && !g.journey.event.accepted) {
      const kind = g.journey.event.kind;
      if (kind === 'trade' && spare(bot) >= 8 + 10) { root.LongNightJourney.choose(g, 'take'); count(bot, 'event:trade'); }
      else if (kind === 'rain' && g.coins >= 6 + reserve(bot)) { root.LongNightJourney.choose(g, 'take'); count(bot, 'event:rain'); }
    }
    magic(bot);
    workshops(bot);
    staffing(bot);
    // 还有空闲居民等着领工具时，先把钱留给工具
    const waiting = g.residents.some(p => p.hp > 0 && p.arrived && p.role === 'resident' && !p.merchant);
    if (roleCount(g, 'builder') > 0 && (!waiting || g.coins >= 25 + reserve(bot))) {
      walls(bot);
      upgrades(bot);
      towers(bot);
      siege(bot);
    }
    farms(bot);
    if (g.bankPending && !g.bank) { g.selectBankSite(); count(bot, 'bank'); }
  }

  // 法术：拿到古符后学赏金猎人、落雷、旋风并升阶；多余魔晶用赏金猎人换金币
  function magic(bot) {
    const g = bot.game, plan = bot.plan;
    if (!plan.spells || !g.parts.explore || !g.staffAwake) return;
    const keep = g.workshops.has('priest') ? 24 : 12;
    for (const [key, rank] of [['bounty', 1], ['KeyQ', 1], ['KeyE', 1], ['KeyQ', 2], ['bounty', 2], ['KeyQ', 3], ['KeyE', 2], ['bounty', 3], ['KeyE', 3]]) {
      if (g.spellRank(key) >= rank) continue;
      const cost = R.SPELLS[key].ranks[rank - 1].cost;
      if (g.tokens < cost + keep) return;
      if (rank === 1) g.learnSpell(key); else g.upgradeSpell(key);
      if (g.spellRank(key) >= rank) count(bot, 'learn:' + key + rank);
      return;
    }
    if (!g.spellRank('bounty')) return;
    const want = saving(bot).cost + reserve(bot) + 80;
    for (let k = 0; k < 20 && g.tokens >= keep + 5 && g.coins < want; k++) {
      if (!g.castSpell('bounty')) break;
      count(bot, 'cast:bounty');
    }
  }

  function workshops(bot) {
    const g = bot.game, plan = bot.plan;
    const order = plan.mix.builder > 0 ? ['archer', 'builder', 'farmer', 'warrior', 'priest'] : ['archer', 'warrior'];
    for (const kind of order) {
      if (g.workshops.has(kind) || [...g.plans.values()].some(p => p.kind === kind)) continue;
      const rule = WORKSHOPS[kind];
      if (g.camp.level < rule.level || g.workshopLock(kind)) continue;
      if (kind === 'priest' && (!g.parts.explore || g.tokens < (rule.crystalCost || 0))) continue;
      if (kind === 'builder' && alive(g).length < 2) continue;
      if (kind === 'farmer' && plan.mix.farmer <= 0) continue;
      if (g.coins < rule.price + (kind === 'archer' ? 0 : reserve(bot))) return;
      g.selectWorkshop(kind);
      count(bot, 'workshop:' + kind);
      return;
    }
  }

  function staffing(bot) {
    const g = bot.game, plan = bot.plan, people = alive(g).length;
    const want = {};
    const kinds = ['archer', 'warrior', 'builder', 'farmer'].filter(k => g.workshops.has(k));
    if (!kinds.length) return;
    let total = 0;
    for (const k of kinds) total += plan.mix[k];
    for (const k of kinds) want[k] = Math.floor(people * plan.mix[k] / (total || 1));
    if (g.workshops.has('builder') && plan.mix.builder > 0) want.builder = Math.max(want.builder, people >= 2 ? 1 : 0, g.camp.level >= 3 && people >= 10 ? 2 : 0);
    if (g.workshops.has('archer')) want.archer = Math.max(want.archer || 0, 1);
    if (g.workshops.has('priest') && g.tokens >= ROLES.priest.cost) want.priest = Math.min(2, Math.floor(people / 10));
    // 剩下的人给弓箭手
    const assigned = Object.values(want).reduce((s, v) => s + v, 0);
    if (want.archer != null && assigned < people) want.archer += people - assigned;
    for (const [kind, n] of Object.entries(want)) {
      const ws = g.workshops.get(kind);
      if (!ws || !ROLES[kind]?.cost) continue;
      const target = Math.max(0, Math.min(20, n));
      if ((ws.target || 0) !== target) { g.setStaffTarget(kind, target - (ws.target || 0)); count(bot, 'staff'); }
    }
  }

  // 同心方形城墙：每圈四条边分开画（金币不够时能先建一部分），营门由游戏自动放在道路上
  function ringPlan(g, half) {
    const c = g.camp.cell, cc = col(c), cr = row(c);
    if (cc - half < 1 || cc + half > COLS - 2 || cr - half < 1 || cr + half > g.map.rows - 2) return [];
    const a = tileOf(-half, -half, c), b = tileOf(half, -half, c), d = tileOf(half, half, c), e = tileOf(-half, half, c);
    return [[a, b], [b, d], [d, e], [e, a]];
  }

  function ringsWanted(bot) {
    const g = bot.game, plan = bot.plan;
    if (!plan.rings.length) return [];
    // 钱花不完时多加一圈外墙（最多三圈）
    const rings = spare(bot) > 150 && plan.rings.length < 3 && g.camp.level >= 3 ? [...plan.rings, plan.rings.at(-1) + 2] : plan.rings;
    const people = alive(g).length;
    const n = g.camp.level >= 3 ? rings.length : g.camp.level >= 2 ? Math.min(2, rings.length) : 1;
    return rings.slice(0, people >= 3 || g.day >= 2 ? n : 0);
  }

  function walls(bot) {
    const g = bot.game, plan = bot.plan;
    const pending = [...g.plans.values()].filter(p => p.kind === 'wall' || p.kind === 'gate').length;
    if (pending > 16) return;
    for (const [k, half] of ringsWanted(bot).entries()) {
      const keep = reserve(bot) + (k ? saving(bot).cost : 0);
      for (const [from, to] of ringPlan(g, half)) {
        if (!g.exploration.has(center(from)) && !g.exploration.has(center(to))) continue;
        const line = withReserve(g, keep, () => g.inspectLine('wall', center(from), center(to)));
        if (line.problem || !line.plans.length) continue;
        const done = withReserve(g, keep, () => g.commitWalls(line));
        if (done) { count(bot, 'walls'); return; }
      }
    }
  }

  function upgrades(bot) {
    const g = bot.game, plan = bot.plan;
    const order = ['builderUpgrade', 'archerUpgrade', 'barracksUpgrade', 'monasteryUpgrade'];
    for (const kind of order) {
      const rule = WORKSHOP_UPGRADES[kind];
      if (!g.workshops.get(rule.role)) continue;
      if (kind === 'builderUpgrade' && !plan.stone) continue;
      const quote = g.inspectWorkshopUpgrade(kind), save = saving(bot);
      const ahead = save.kind && save.kind !== kind ? save.cost : 0;
      if (quote.problem || g.coins < rule.price + reserve(bot) + ahead) continue;
      g.planWorkshopUpgrade(kind);
      count(bot, 'upgrade:' + kind);
      return;
    }
    // 石墙：内圈先升
    if (!plan.stone || spare(bot) < 30) return;
    const rank = g.camp.level >= 3 ? 3 : 2;
    if ([...g.plans.values()].filter(p => p.kind === 'stone').length > 8) return;
    for (const half of ringsWanted(bot)) {
      for (const [from, to] of ringPlan(g, half)) {
        const path = g.linePath(from, to);
        const weak = path.find(i => { const w = g.walls.get(g.walls.get(i)?.gateId ?? i); return w && !w.temporary && (w.rank || 1) < rank; });
        if (weak == null) continue;
        const keep = reserve(bot) + saving(bot).cost + 10;
        const line = withReserve(g, keep, () => g.upgradeQuote(weak, true));
        if (line.problem || !line.plans.length) continue;
        if (withReserve(g, keep, () => g.commitWalls(line))) { count(bot, 'stone'); return; }
      }
    }
  }

  function towers(bot) {
    const g = bot.game, plan = bot.plan;
    if (!plan.towers || g.camp.level < TOWER_RANKS[1].level) return;
    const half = ringsWanted(bot)[0];
    if (!half) return;
    const c = g.camp.cell, k = half - 1;
    const cap = spare(bot) > 150 ? 8 : plan.towers;
    const spots = [[-k, -k], [k, -k], [-k, k], [k, k], [-k, 2], [k, -2], [2, -k], [-2, k]]
      .map(([x, y]) => tileOf(x, y, c)).slice(0, cap);
    const pending = [...g.plans.values()].some(p => p.kind === 'tower');
    if (pending) return;
    for (const i of spots) {
      const tower = g.towers.get(i);
      if (!tower) {
        if (g.coins < TOWER_RANKS[1].price + reserve(bot)) return;
        const q = g.inspectPlacement('tower', center(i));
        if (q.problem) continue;
        g.plan('tower', center(i));
        count(bot, 'tower');
        return;
      }
    }
    for (const i of spots) {
      const tower = g.towers.get(i);
      const next = tower && TOWER_RANKS[(tower.rank || 1) + 1];
      if (!next || g.camp.level < next.level || spare(bot) < next.price) continue;
      if (g.inspectPlacement('tower', center(i)).problem) continue;
      g.plan('tower', center(i));
      count(bot, 'towerUp');
      return;
    }
  }

  function siege(bot) {
    const g = bot.game, plan = bot.plan, rule = R.PLANS.siege;
    if (!plan.carts || !rule || g.camp.level < rule.level) return;
    const carts = g.siegeCarts.length + [...g.plans.values()].filter(p => p.kind === 'siege').length;
    if (carts < plan.carts && spare(bot) >= rule.price) {
      const c = g.camp.cell;
      for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 1], [-2, 1]]) {
        const i = tileOf(x, y, c);
        if (g.inspectPlacement('siege', center(i)).problem) continue;
        g.plan('siege', center(i));
        count(bot, 'siege');
        return;
      }
    }
    const q = g.inspectSiegeUpgrade?.();
    if (q && !q.problem && spare(bot) >= q.cost) { g.upgradeSiege(); count(bot, 'siegeUp'); }
  }

  function farms(bot) {
    const g = bot.game, plan = bot.plan;
    if (!plan.farmsPerFarmer || g.camp.level < R.PLANS.field.level || !g.workshops.has('farmer')) return;
    const farmers = roleCount(g, 'farmer');
    if (g.farms.size < Math.ceil(farmers * plan.farmsPerFarmer)) {
      const outer = Math.max(4, ...plan.rings) + 2;
      const c = g.camp.cell;
      let best = null, bestD = Infinity;
      for (let dy = -outer - 5; dy <= outer + 5; dy++) for (let dx = -outer - 5; dx <= outer + 5; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        // 不压在任何一圈城墙上，也不贴着
        if (plan.rings.some(h => Math.abs(ring - h) <= 1 || Math.abs(Math.max(Math.abs(dx + 1), Math.abs(dy + 1)) - h) <= 1)) continue;
        if (ring < 3) continue;
        const i = tileOf(dx, dy, c);
        if (col(i) !== col(c) + dx) continue;
        const d = Math.hypot(dx, dy);
        if (d >= bestD) continue;
        const q = g.inspectField(center(i));
        if (q.problem) continue;
        best = i; bestD = d;
      }
      if (best != null) { g.layField(g.inspectField(center(best)).i); count(bot, 'farm'); return; }
    }
    for (const farm of g.farms.values()) {
      const next = FARM_UPGRADES[farm.rank + 1];
      if (!next || farm.buildLeft > 0 || g.camp.level < next.level || spare(bot) < next.price) continue;
      if (g.inspectPlacement('farm', farm).problem) continue;
      g.plan('farm', farm);
      count(bot, 'farmUp');
      return;
    }
  }

  root.LongNightBot = { create, STRATEGIES };
})(globalThis);
