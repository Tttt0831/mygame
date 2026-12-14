(function (root) {
  'use strict';
  const { cell, distance, center, COLS } = root.LastStandMap;
  const { closest } = root.LongNightGeometry;
  const { STAFF_AWAKEN_COST, CAMP_UPGRADE_COSTS, residentIdentity } = root.LongNightRules;
  const { ready } = root.LongNightRecruitment;

  function reset() {
    return {
      guide: true, milestones: {}, night: report(), eventDay: 0, event: null, previousEvent: '',
      guardSeconds: null, firstDelivery: false, nextWallId: 1, nextQuake: 120, lastBreach: '', weather: null
    };
  }

  function report() { return { kills: 0, losses: 0, walls: 0, crystals: 0, campDamage: 0 }; }

  function cap(game) {
    if (game.tutorial || game.phase === 'blood' || game.raid?.final && !game.raid.returning ||
        game.dangerLeft > 0 || game.stageClear || game.dragon) return 1;
    return game.night ? 2 : 3;
  }

  function danger(game, reason) {
    game.dangerLeft = 4;
    if (game.speed > 1) game.notice(reason + ' · 恢复正常速度');
    game.speed = 1;
  }

  function speed(game, value) {
    const limit = cap(game);
    game.speed = Math.min(value || (game.speed >= limit ? 1 : game.speed + 1), limit);
    if (limit === 1) game.notice('当前锁定正常速度');
  }

  function stats(person) {
    return person.stats ??= { days: 1, kills: 0, damage: 0, hunts: 0, raids: 0 };
  }

  function wallHit(game, wall, previous, enemy) {
    if (previous <= wall.hp || previous <= 0) return;
    wall.absorbed = (wall.absorbed || 0) + previous - Math.max(0, wall.hp);
    wall.recordId ??= game.journey.nextWallId++;
    enemy.blockedBy ??= [];
    if (!enemy.blockedBy.includes(wall.recordId)) {
      enemy.blockedBy.push(wall.recordId);
      wall.blocked = (wall.blocked || 0) + 1;
    }
    if (wall.hp > 0) return;
    const dx = wall.x - game.camp.x, dy = wall.y - game.camp.y;
    const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '东' : '西') : (dy > 0 ? '南' : '北');
    game.journey.lastBreach = side + '侧' + (wall.gate ? '营门' : '城墙');
    if (game.night) game.journey.night.walls++;
    danger(game, game.journey.lastBreach + '被攻破');
  }

  function failure(game) {
    if (game.camp.hp > 0) return '复活需 ' + game.reviveCost + ' 金 · 钱袋剩余 ' + game.coins + ' 金';
    const defenders = game.residents.filter(p => p.hp > 0 && ['archer','warrior','priest'].includes(p.role) &&
      distance(p, game.camp) < 280);
    if (game.journey.lastBreach) return '最近破口在' + game.journey.lastBreach + ' · 营火附近守军 ' + defenders.length + ' 人';
    return '营火附近守军 ' + defenders.length + ' 人 · 其中弓箭手 ' + defenders.filter(p => p.role === 'archer').length + ' 人';
  }

  function dawn(game) {
    const state = game.journey;
    if (game.stage?.lairOnly && game.day === 2 && !game.staffAwake && game.tokens < STAFF_AWAKEN_COST) {
      const gift = STAFF_AWAKEN_COST - game.tokens;
      game.tokens += gift;
      state.night.gift = gift;
    }
    game.dawnReport = { ...state.night, left: 3.5 };
    for (const p of game.residents) if (p.hp > 0) stats(p).days++;
    for (const tower of game.towers.values()) if (tower.garrison) stats(tower.garrison).days++;
    game.soundCue = 'dawn';
  }

  function guide(game) {
    if (!game.stage?.lairOnly || !game.journey.guide || game.stageClear) return null;
    const people = game.residents.filter(p => p.hp > 0);
    const has = role => people.some(p => p.arrived && p.role === role);
    const refugee = closest(game.player, game.map.refugees, ready);
    const passenger = people.find(p => !p.arrived);
    const steps = game.journey.milestones;
    const task = (id, title, hint, target = null) => {
      if (game.touchMode) hint = hint.replace('按 F', '点互动').replace('按 B', '点营地').replace('按 R', '点技能')
        .replace('按 T', '点远征').replace('左键', '点地面').replace('右键指定守位 · V 撤回', '点选位指定守位 · 点撤回');
      if (!refugee && ['rescue', 'helper', 'second', 'recruit'].includes(id)) {
        const next = game.map.refugees.filter(s => s.remaining && !s.waitingFor).sort((a,b) => a.ready - b.ready)[0];
        target = next;
        hint = next ? '下一名难民约 ' + Math.ceil(next.ready) + ' 秒后抵达 · 可先整备营地' : '等待难民补员 · 可先整备营地';
      }
      return { id, title, hint, target, level: game.camp.level };
    };
    if (game.raid) return task('raid', '远征魔窟', '跟随远征队 · 按 T 可撤退', game.raid.target);
    if (game.night) return task('watch', '守住篝火', has('archer') || has('warrior') ?
      '右键指定守位 · V 撤回 · 靠近紫色魔晶自动拾取' : '回到营地 · 让居民领取猎弓，保护篝火', game.camp);
    if (!people.length) return task('rescue', '找到幸存者', game.touchMode ? '用摇杆走到金色标记处 · 点招募（3 金）' : 'WASD 移动 · 跟随金色标记，靠近帐篷按 F 招募（3 金）', refugee);
    if (!people.some(p => p.arrived)) return task('escort', '护送居民', '陪居民走回篝火 · 留意沿途的威胁', passenger);
    const archer = game.workshops.get('archer');
    if (!archer) return task('workshop', '建猎弓工坊', '回到营地按 F · 建造猎弓工坊（5 金）', game.camp);
    if (!has('archer')) {
      if (!archer.tools) return task('bow', '购置猎弓', '靠近猎弓工坊按 F · 购置猎弓（5 金）', archer);
      if (!has('resident') && !passenger) return task('recruit', '补充弓箭手', '猎弓已备好 · 接一名居民回营', refugee);
      return task('train', '等待转职', '居民会自行领取猎弓 · 点击居民查看状态', archer);
    }
    if (!steps.income && game.day === 1 && game.phaseLeft > 45) {
      const hint = game.defending ? (game.touchMode ? '点「撤回」结束驻守，让弓箭手打猎' : '按 V 撤回驻守指令，让弓箭手打猎') :
        steps.hunt ? '弓箭手正在带猎获回营 · 留意钱袋里的金币' : '弓箭手会自动打猎 · 点击弓箭手查看猎获';
      return task('hunt', '第一笔猎获', hint, people.find(p => p.role === 'archer'));
    }
    if (!game.staffAwake && game.tokens >= STAFF_AWAKEN_COST)
      return task('staff', '唤醒法杖', '回到篝火按 R · 花 6 魔晶唤醒法杖', game.camp);
    if (!has('builder') && !steps.builder) {
      if (!has('resident') && !passenger) return task('helper', '再接一名居民', '招募第二名居民 · 准备训练建筑师', refugee);
      const shop = game.workshops.get('builder');
      return task('builder', '培养建筑师', shop ? '在工坊页购置木槌 · 居民会自动领取' : '按 B 打开工坊页 · 建木匠棚、购置木槌', shop || game.camp);
    }
    if (!steps.wall && !game.camp.level) return task('wall', '修建防线', '按 B 进入施工页 · 选木墙，点起点再点终点建墙');
    if (game.day >= 2 && people.filter(p => p.role === 'archer').length < 2 && !has('warrior')) {
      if (!has('resident') && !passenger) return task('second', '补强防守', '再招一名居民 · 第二夜建议配备两名弓箭手', refugee);
      return task('secondBow', '增派弓箭手', archer.tools ? '等待第二位弓箭手领取猎弓' : '靠近猎弓工坊购置第二把猎弓', archer);
    }
    if (game.camp.level < 2) {
      if (game.camp.level && !game.farms.size && !steps.farm && game.coins < CAMP_UPGRADE_COSTS[1])
        return task('farm', '建立农舍', '招人并建农具棚、购置锄头 · 为农民选一块 2×2 空地');
      return task('upgrade', '升级营地', '篝火旁按 B → 升阶 · 升到 ' + (game.camp.level + 1) + ' 级需 ' + CAMP_UPGRADE_COSTS[game.camp.level] + ' 金', game.camp);
    }
    if (!has('warrior')) return task('warrior', '招募战士', '兵营购置剑与盾 · 接居民回营领取装备', game.camp);
    const fighters = people.filter(p => p.role === 'warrior' || p.role === 'archer').length;
    if (fighters < 10 && !game.discoveredNests().length)
      return task('squad', '组建远征队', '弓手和战士 ' + fighters + '/10 · 招募增兵，或先向荒野深处探索', refugee);
    if (!game.discoveredNests().length) return task('discover', '寻找魔窟', '沿金色标记探索荒野 · 找到小型魔窟', game.map.nests[0]);
    return task('attack', '击败独眼巨人', '白天回营按 T · 建议 10–12 人，战士和弓手各半', game.camp);
  }

  function updateGuide(game) {
    const progress = game.journey.milestones;
    if (game.tokens || game.staffAwake) progress.crystals = true;
    if (!game.stage?.lairOnly) return;
    if (game.walls.size) progress.wall = true;
    if (game.farms.size) progress.farm = true;
    if (game.residents.some(p => p.role === 'builder')) progress.builder = true;
    const next = guide(game);
    const old = game.guideTask;
    if (old && next && old.id !== next.id && !progress['shown_' + old.id] &&
        !['raid','watch','rescue'].includes(next.id) && old.id !== 'raid' &&
        (old.id !== 'hunt' || progress.income) && (old.id !== 'wall' || progress.wall) &&
        (old.id !== 'upgrade' || game.camp.level > old.level)) {
      progress['shown_' + old.id] = true;
      game.completedTask = { title: old.title, left: 1.6 };
      game.soundCue ??= 'task';
    }
    game.guideTask = next;
  }

  // A day lasts four minutes. Offer one optional encounter in the morning,
  // with a recoverable target (cell or resident ID) for mid-event saves.
  const encounters = {
    rescue: ['难民求援', '游猎怪在帐篷外徘徊。护送一人回营，获赠 8 金。', '亲自护送'],
    trade: ['流浪商队', '商队愿用 5 枚魔晶换取 8 金。', '交易 · 8 金'],
    relic: ['古代遗迹', '在天黑前到达标记处，取回遗迹中的 8 枚魔晶。', '追踪遗迹'],
    beast: ['巨兽迁徙', '猎杀标记处的熊，额外获得 12 金。', '追踪巨兽'],
    scouts: ['魔窟异动', '黄昏前赶到外围哨点侦察，削减下一夜夜袭的首波兵力。', '出发侦察'],
    rain: ['暴雨将至', '暴雨会损伤城防。花 6 金加固，或让工人在雨后修补。', '加固 · 6 金']
  };

  function offer(game) {
    const state = game.journey;
    const site = closest(game.camp, game.map.refugees, s => ready(s) && game.nav.field(game.camp.cell, false, true)[s.cell] >= 0);
    const pool = ['trade', 'relic', 'scouts'];
    if (site) pool.push('rescue');
    if (game.herds.some(h => h.kind === 'bear' && h.animal?.hp > 0)) pool.push('beast');
    if (game.walls.size) pool.push('rain');
    const choices = pool.filter(k => k !== state.previousEvent && (k !== 'scouts' || game.map.nests.some(n => n.hp > 0)));
    const kind = game.chapter === 2 && game.day === 2 && site ? 'rescue' : choices[Math.floor(Math.random() * choices.length)];
    let point;
    if (kind === 'rescue') point = site;
    if (kind === 'beast') point = game.herds.find(h => h.kind === 'bear' && h.animal?.hp > 0);
    if (kind === 'relic') point = game.chooseSite(460, 880, null, true);
    if (kind === 'scouts') {
      const nest = closest(game.camp, game.map.nests, n => n.hp > 0);
      if (nest) point = game.chooseSite(650, 1020, Math.atan2(nest.y - game.camp.y, nest.x - game.camp.x), true);
    }
    if (!point && (kind === 'relic' || kind === 'scouts')) return;
    state.event = { kind, tile: point?.cell, accepted: false };
    state.previousEvent = kind;
    if (kind === 'rain') state.weather = 'rain';
    if (kind === 'rescue') {
      const ambush = game.chooseSite(430, 720, Math.atan2(site.y - game.camp.y, site.x - game.camp.x), true);
      if (ambush) {
        const scout = root.LastStandThreats.makeEnemy(game, ambush, 'scout');
        if (scout) scout.home = { x: site.x, y: site.y };
      }
    }
    game.notice(encounters[kind][0] + ' · 点击左侧事件查看');
  }

  function finish(game, text) {
    game.journey.event = null;
    if (game.modal === 'encounter') game.modal = null;
    if (text) game.notice(text);
  }

  function choose(game, choice) {
    const state = game.journey, event = state.event;
    if (!event) return;
    if (choice === 'skip') return finish(game);
    if (event.accepted) { game.modal = null; return; }
    if (event.kind === 'trade' || event.kind === 'rain') {
      const price = event.kind === 'trade' ? 8 : 6;
      if (game.coins < price) return game.notice('金币不足');
      game.coins -= price;
      if (event.kind === 'trade') game.tokens += 5;
      else state.weather = null;
      return finish(game, event.kind === 'trade' ? '商队交付 5 魔晶' : '城防已加固');
    }
    if (choice === 'guards') {
      const guards = game.raidCandidates().filter(p => !game.raid?.team.includes(p) && !p.follow &&
        ['archer', 'warrior'].includes(p.role)).slice(0, 2);
      if (guards.length < 2 || game.coins < 3) return game.notice('需要两名空闲战斗居民和 3 金');
      event.guards = guards.map(p => p.id);
    }
    event.accepted = true;
    game.modal = null;
    game.notice(event.guards ? '两名护卫已出发 · 抵达后花 3 金招募' : '天黑前完成 · 跟随金色标记');
  }

  function target(game) {
    const event = game.journey.event;
    if (!event || event.tile == null) return null;
    if (event.person) return game.residents.find(p => p.id === event.person && p.hp > 0);
    if (event.kind === 'beast') return game.herds.find(h => h.cell === event.tile)?.animal;
    return center(event.tile);
  }

  function escort(game, p, dt) {
    const event = game.journey.event;
    if (!event?.guards?.includes(p.id)) return false;
    const goal = target(game);
    if (!goal) {
      finish(game, '救援未能完成 · 护卫归队');
      return true;
    }
    const enemy = game.combatTarget(p, root.LongNightRules.attackRange(p));
    p.activity = '护送难民';
    if (enemy) {
      if (p.cooldown <= 0) game.strike(p, enemy);
    } else if (distance(p, goal) > 36) game.travel(p, goal, 136, dt);
    else if (!event.person) {
      const site = game.map.refugees.find(s => s.cell === event.tile);
      if (site && ready(site) && game.coins >= 3) game.recruit(site);
      else finish(game, '未能招募 · 护卫返营');
    }
    return true;
  }

  function updateEvent(game) {
    const state = game.journey;
    if (game.night || game.gathering || game.dragon || game.raid?.final || state.guardSeconds !== null) {
      if (state.event) finish(game);
      return;
    }
    if (state.eventDay !== game.day && game.phaseLeft <= 118 && game.phaseLeft > 60) {
      state.eventDay = game.day;
      if (game.day >= (game.stage.lairOnly ? 4 : 2)) offer(game);
    }
    const e = state.event;
    if (!e || e.tile == null) return;
    const point = target(game);
    if (!point || e.kind === 'rescue' && !e.person && !game.map.refugees.some(s => s.cell === e.tile && ready(s)))
      return finish(game, '目标已离开');
    if (e.kind === 'rescue' && point.arrived) {
      game.coins += 8;
      finish(game, residentIdentity(point) + ' 平安抵达 · 获赠 8 金');
    } else if (e.accepted && e.kind === 'relic' && distance(game.player, point) < 55) {
      game.tokens += 8;
      finish(game, '遗迹中找到 8 魔晶');
    } else if (e.accepted && e.kind === 'scouts' && distance(game.player, point) < 55) {
      state.scouted = true;
      finish(game, '已侦察敌情 · 今夜首波减半');
    }
  }

  function firstWave(game, count) {
    if (!game.journey.scouted) return count;
    game.journey.scouted = false;
    return Math.ceil(count / 2);
  }

  function damageWalls(game, damage) {
    for (const wall of game.walls.values()) {
      if (wall.gateId != null || wall.temporary || wall.hp <= 1) continue;
      wall.hp = Math.max(1, wall.hp - damage);
    }
  }

  function nightfall(game) {
    const state = game.journey;
    state.night = report();
    state.lastBreach = '';
    if (state.weather === 'rain') {
      damageWalls(game, 2);
      game.notice('暴雨冲刷城防 · 每段损失至多 2 耐久');
      state.weather = null;
    }
    if (state.event) finish(game);
    game.speed = Math.min(game.speed, cap(game));
    game.soundCue = game.phase === 'blood' ? 'blood' : 'night';
  }

  // Flooded ground advances a tile every two days, stopping at the firebreak.
  function marsh(game, tile) {
    if (game.stage?.rule !== 'marsh') return false;
    const p = center(tile);
    if (Math.abs(p.x - game.camp.x) < 22 || Math.abs(p.y - game.camp.y) < 22) return false;
    const x = tile % COLS, y = Math.floor(tile / COLS);
    const edge = 510 - Math.min(7, Math.floor(game.day / 2)) * 40;
    return distance(p, game.camp) > edge && Math.sin(x * .72) + Math.cos(y * .63) > .35;
  }

  function update(game, dt) {
    if (!game.stage) return;
    const state = game.journey;
    updateGuide(game);
    updateEvent(game);
    if (game.stage.rule === 'quake' && game.startedAt >= state.nextQuake) {
      state.nextQuake = game.startedAt + 120;
      damageWalls(game, 3);
      game.notice('地震 · 城防损失至多 3 耐久');
      game.soundCue = 'quake';
    }
    if (game.stage.rule === 'marsh') {
      const priests = game.residents.filter(p => p.role === 'priest' && p.hp > 0);
      for (const person of game.residents) {
        if (!person.arrived || person.hp <= 0) continue;
        const exposed = marsh(game, cell(person.x, person.y)) &&
          !priests.some(p => distance(person, p) < 150);
        person.corrupted = exposed;
        if (exposed && person.hp > 1) person.hp = Math.max(1, person.hp - dt * .14);
      }
    }
  }

  root.LongNightJourney = { reset, cap, speed, danger, stats, wallHit, failure, dawn, guide, updateGuide, update,
    encounters, choose, target, escort, nightfall, firstWave, marsh };
})(globalThis);
