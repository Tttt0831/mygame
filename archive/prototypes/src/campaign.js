(function (root) {
  'use strict';

  const { CanvasGame } = root.LastStand;
  const { project, unproject, SHOT_HEIGHT } = root.LastStandArena;
  const { WIDTH, SIZE, ROWS, clamp, distance, center, cell, region, overlaps, Navigation, Exploration } = root.LastStandMap;
  const ROLES = {
    resident: { name: '居民', hp: 4 },
    archer: { name: '弓箭手', hp: 5, cost: 5, yield: 3 },
    warrior: { name: '战士', hp: 9, cost: 6 },
    builder: { name: '建筑工人', hp: 5, cost: 4, yield: 4 },
    farmer: { name: '农民', hp: 5, cost: 4, yield: 3 }
  };
  const JOBS = ['archer', 'warrior', 'builder', 'farmer'];
  const PHASES = { day: ['白昼', 52], night: ['夜袭', 26], blood: ['血月', 31], clear: ['清明之时', 30] };
  const WALL_COST = 4, RECRUIT_COST = 3, START_GOLD = 17, TEAM_MAX = 3;
  const CAMP_RANGE = 108, CAMP_ALERT = 155, NEST_RANGE = 150, NEST_LEASH = 245, REPAIR_SECONDS = 155;
  const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

  function closest(origin, items, max = Infinity, valid = () => true) {
    let result = null;
    for (const item of items) {
      const d = distance(origin, item);
      if (d < max && valid(item)) { result = item; max = d; }
    }
    return result;
  }

  class Campaign extends CanvasGame {
    constructor(canvas) {
      super(canvas);
      this.chapter = 1;
      this.safe = [];
      this.residentId = 0;
      this.selected = new Set();
      this.resetRegion([]);
      this.state = 'menu';
    }

    resetRegion(team) {
      this.map = region(this.regionRows);
      this.camp = this.map.camp;
      this.camp.level = 1;
      this.camp.hp = this.camp.maxHp = 24;
      this.player = { x: this.camp.x, y: this.camp.y + 46, hp: 8, maxHp: 8, angle: -Math.PI / 2, invuln: 0 };
      this.camera = { x: this.player.x - 480, y: this.player.y - 300 };
      this.residents = team.map(person => this.makeResident(this.camp, person.role, person.id, true));
      this.walls = new Map();
      this.nav = new Navigation(this.map.ruins, this.walls, this.map.nestCells, this.map.rows);
      this.exploration = new Exploration(this.map.rows);
      this.exploration.reveal(this.player);
      this.coins = START_GOLD;
      this.tokens = 0;
      this.enemies = [];
      this.shots = [];
      this.loot = [];
      this.effects = [];
      this.day = 1;
      this.phase = 'day';
      this.phaseLeft = PHASES.day[1];
      this.spawnClock = 3;
      this.fireTimer = 0;
      this.flare = false;
      this.helicopter = null;
      this.gathering = false;
      this.raid = null;
      this.modal = null;
      this.tracked = null;
      this.messageTimer = 0;
      this.page = 0;
      this.retrying = false;
      this.clearInput();
      for (const site of this.map.resources) {
        site.stock = 4;
        site.regrow = 0;
      }
      this.state = 'playing';
    }

    makeResident(point, role, id = ++this.residentId, arrived = false) {
      const dx = arrived ? (id % 5 - 2) * 22 : 0;
      return { id, role, x: point.x + dx, y: point.y + (arrived ? 24 : 0), arrived,
        angle: Math.PI / 2, hp: ROLES[role].hp, cooldown: 0, work: 0, carrying: 0 };
    }

    get night() { return this.phase === 'night' || this.phase === 'blood'; }
    get regionRows() { return ROWS; }
    get nearCamp() { return distance(this.player, this.camp) < CAMP_RANGE; }
    get materialCount() { return this.map.materials.filter(site => site.taken).length; }
    get assembled() { return this.map.materials.every(site => site.taken); }

    discoveredNests() { return this.map.nests.filter(nest => this.exploration.has(nest)); }

    clearInput() {
      this.keys.clear();
      this.pointer.down = false;
      this.pointer.used = false;
      this.joy = null;
      this.fireTouch = null;
      this.fireQueued = false;
    }

    local(p) { return { x: p.x - this.camera.x, y: p.y - this.camera.y }; }
    screen(p, height = 0) { const at = this.local(p); return project(at.x, at.y, height); }
    worldPoint(x, y, height = 0) {
      const p = unproject(x, y, height);
      return { x: p.x + this.camera.x, y: p.y + this.camera.y };
    }

    changePhase(phase) {
      this.phase = phase;
      this.phaseLeft = PHASES[phase][1];
      this.spawnClock = 1.5;
      if (this.night) this.notice(phase === 'blood' ? '血月升起，怪物正在集结' : '天黑了，怪物正在向营地进攻');
      if (phase === 'clear') this.notice('清明之时，信号弹可以发射');
    }

    updateCycle(dt) {
      this.phaseLeft -= dt;
      if (this.phaseLeft > 0) return;
      if (this.phase === 'day') this.changePhase(this.day % 3 === 0 ? 'blood' : 'night');
      else if (this.night) this.changePhase('clear');
      else { this.day++; this.changePhase('day'); }
    }

    buildWall(point) {
      if (distance(this.player, point) > 136) return this.notice('靠近目标格后建造');
      const i = cell(point.x, point.y);
      if (this.walls.delete(i)) { this.nav.invalidate(); return this.notice('已拆除路障'); }
      if (this.coins < WALL_COST) return this.notice('建造路障需要 4 金币');
      if (this.nav.blocked(i) || this.map.occupied.has(i)) return this.notice('这里无法建墙');
      if (overlaps(this.player, 12, i) || this.residents.some(person => overlaps(person, 9, i)) ||
          this.enemies.some(enemy => overlaps(enemy, 10, i))) return this.notice('路障会挡住单位，换一个格子');
      this.walls.set(i, { ...center(i), hp: 4 });
      this.coins -= WALL_COST;
      this.nav.invalidate();
    }

    placeAhead() {
      const { x, y, angle } = this.player;
      this.buildWall({ x: x + Math.cos(angle) * 70, y: y + Math.sin(angle) * 70 });
    }

    recruit(site) {
      if (!site.count) return this.notice('暂时没有难民，稍后再来');
      if (this.coins < RECRUIT_COST) return this.notice('招募需要 3 金币');
      this.coins -= RECRUIT_COST;
      site.count--;
      site.replenish = 24;
      this.residents.push(this.makeResident(site, 'resident'));
      this.tracked = this.camp;
      this.notice('居民正在回营，留意途中怪物');
    }

    train(role) {
      if (!this.nearCamp) return this.notice('回到主营地后转职');
      const person = this.residents.find(unit => unit.hp > 0 && unit.arrived && unit.role === 'resident');
      if (!person) return this.notice('需要一名已回营的普通居民');
      if (this.coins < ROLES[role].cost) return this.notice('金币不足');
      this.coins -= ROLES[role].cost;
      person.role = role;
      person.hp = ROLES[role].hp;
      this.notice('居民已转职为' + ROLES[role].name);
    }

    upgrade() {
      if (!this.nearCamp) return this.notice('回到主营地后维护');
      const cap = this.camp.level === 3;
      if (cap && this.camp.hp >= this.camp.maxHp) return this.notice('营地已满级且完好');
      const cost = cap ? 6 : 8 + this.camp.level * 4;
      if (this.coins < cost) return this.notice('金币不足');
      this.coins -= cost;
      if (!cap) { this.camp.level++; this.camp.maxHp += 9; }
      this.camp.hp = Math.min(this.camp.maxHp, this.camp.hp + 13);
      this.notice(cap ? '主营地已修复' : '主营地升到 ' + this.camp.level + ' 级');
    }

    interaction() {
      const p = this.player;
      if (distance(p, this.map.helipad) < 100) return { kind: 'pad', label: this.helicopter ? '登机' : '发射信号弹' };
      const material = closest(p, this.map.materials, 68, site => !site.taken);
      if (material) return { kind: 'material', site: material, label: '拾取' + material.name };
      const refugees = closest(p, this.map.refugees, 88);
      if (refugees) return { kind: 'recruit', site: refugees, label: '招募 · 3 金' };
      if (this.nearCamp && this.assembled && !this.flare && !this.helicopter) return { kind: 'craft', label: '组装信号弹' };
      return null;
    }

    interact() {
      const action = this.interaction();
      if (!action) return this.notice('靠近难民营、材料点或着陆点后互动');
      if (action.kind === 'recruit') this.recruit(action.site);
      else if (action.kind === 'material') {
        action.site.taken = true;
        this.tracked = closest(this.player, this.map.materials, Infinity, site => !site.taken && this.exploration.has(site)) ||
          (this.assembled ? this.camp : null);
        this.notice('已收集' + action.site.name + ' · ' + this.materialCount + '/3');
      } else if (action.kind === 'craft') {
        if (this.camp.level < 2) return this.notice('升到 2 级营地后组装信号弹');
        this.flare = true;
        this.tracked = this.exploration.has(this.map.helipad) ? this.map.helipad : null;
        this.notice('信号弹已组装，寻找东南方向的着陆点');
      } else if (this.helicopter) this.evacuate();
      else {
        if (!this.flare) return this.notice('需要先回营地组装信号弹');
        if (this.phase !== 'clear') return this.notice('等待清明之时再发射信号弹');
        this.flare = false;
        this.helicopter = { arrival: 12 };
        this.gathering = true;
        this.tracked = this.map.helipad;
        this.notice('已呼叫直升机，居民开始向着陆点集结');
      }
    }

    get boarded() { return this.residents.filter(p => p.hp > 0 && distance(p, this.map.helipad) < 68); }

    toggleGather() {
      if (!this.flare || this.helicopter) return;
      this.gathering = !this.gathering;
      this.notice(this.gathering ? '居民开始向着陆点集结' : '已取消集结，居民恢复工作');
    }

    evacuate() {
      if (this.helicopter.arrival > 0) return this.notice('直升机还有 ' + Math.ceil(this.helicopter.arrival) + ' 秒抵达');
      const boarding = this.boarded;
      const missing = this.residents.filter(p => p.hp > 0).length - boarding.length;
      if (missing) return this.notice('还有 ' + missing + ' 名居民在路上');
      this.safe.push(...boarding.map(({ id, role }) => ({ id, role })));
      this.rescued = boarding.length;
      this.selected.clear();
      this.page = 0;
      this.clearInput();
      this.state = 'safe';
    }

    prepareRaid() {
      if (!this.nearCamp) return this.notice('回到主营地后组织远征');
      if (this.raid || this.gathering) return this.notice(this.gathering ? '居民正在集结撤离' : '远征队正在行动');
      const fighters = this.raidCandidates();
      if (!fighters.some(p => p.role === 'warrior') || !fighters.some(p => p.role === 'archer')) {
        return this.notice('远征需要已回营的战士和弓箭手');
      }
      this.raidTarget = closest(this.camp, this.discoveredNests(), Infinity, n => n.hp > 0);
      if (!this.raidTarget) return this.notice('需要先找到一座可进攻的巢穴');
      this.selected = new Set(['warrior', 'archer'].map(role => fighters.find(p => p.role === role).id));
      this.openModal('raid');
    }

    raidCandidates() { return this.residents.filter(p => p.hp > 0 && p.arrived && (p.role === 'archer' || p.role === 'warrior')); }

    dispatchRaid() {
      const team = this.raidCandidates().filter(p => this.selected.has(p.id));
      if (!team.some(p => p.role === 'warrior') || !team.some(p => p.role === 'archer')) {
        return this.notice('队伍需要至少一名战士和一名弓箭手');
      }
      if (!this.raidTarget || this.raidTarget.hp <= 0) return this.notice('请选择一座有效巢穴');
      this.raid = { target: this.raidTarget, team };
      this.tracked = this.raidTarget;
      this.modal = null;
      this.selected.clear();
      this.notice('远征队出发 · 巢穴 ' + this.raid.target.id);
    }

    destroyNest(nest) {
      nest.hp = 0;
      nest.repair = REPAIR_SECONDS;
      nest.alert = false;
      nest.reinforced = false;
      if (this.map.nests.every(n => n.hp <= 0)) {
        this.changePhase('clear');
        this.notice(this.flare ? '所有巢穴被摧毁，携带信号弹前往着陆点' : '所有巢穴被摧毁，清明之时已开启');
      } else this.notice('摧毁巢穴 ' + nest.id + '，远征队开始返营');
    }

    travel(actor, target, speed, dt, siege = false) {
      const from = cell(actor.x, actor.y), goal = cell(target.x, target.y);
      const route = actor.route;
      if (!route || route.goal !== goal || route.siege !== siege || route.version !== this.nav.version || distance(actor, route.point) < 1) {
        const next = from === goal ? from : this.nav.next(from, goal, siege, this.friendlyMovement(actor));
        actor.route = next < 0 ? null : { goal, siege, version: this.nav.version, next, point: next === goal ? target : center(next) };
      }
      actor.walking = false;
      if (!actor.route) return;
      const { point, next } = actor.route;
      actor.angle = angleTo(actor, point);
      const d = distance(actor, point), step = Math.min(d, speed * dt);
      const wall = siege && this.walls.get(next);
      if (wall && d < 36) return wall;
      if (step <= 0) return;
      this.move(actor, Math.cos(actor.angle) * step, Math.sin(actor.angle) * step, actor === this.player ? 12 : 9);
    }

    friendlyMovement() { return false; }

    get playerPace() { return 220; }

    move(actor, dx, dy, radius) {
      const x = actor.x, y = actor.y;
      const friendly = this.friendlyMovement(actor);
      if (this.nav.open(x + dx, y, radius, friendly)) actor.x += dx;
      if (this.nav.open(actor.x, y + dy, radius, friendly)) actor.y += dy;
      const step = Math.hypot(actor.x - x, actor.y - y);
      actor.walking = step > 0;
      actor.stride = (actor.stride || 0) + step * 0.16;
    }

    updatePlayer(dt) {
      const p = this.player;
      p.invuln = Math.max(0, p.invuln - dt);
      this.fireTimer -= dt;
      let dx = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
      let dy = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - Number(this.keys.has('KeyW') || this.keys.has('ArrowUp'));
      if (this.joy) {
        dx += clamp((this.joy.x - this.joy.baseX) / 42, -1, 1);
        dy += clamp((this.joy.y - this.joy.baseY) / 42, -1, 1);
      }
      p.walking = false;
      if (Math.hypot(dx, dy) > 0.08) {
        const screen = this.screen(p), direction = this.worldPoint(screen.x + dx, screen.y + dy);
        const speed = Math.min(1, Math.hypot(dx, dy)) * this.playerPace * dt / distance(p, direction);
        const target = this.worldPoint(screen.x + dx * speed, screen.y + dy * speed);
        this.move(p, target.x - p.x, target.y - p.y, 12);
        if (p.walking) p.angle = Math.atan2(dy, dx);
      }
      this.camera.x = clamp(p.x - 480, -85, WIDTH - 875);
      this.camera.y = clamp(p.y - 300, -90, this.map.rows * SIZE - 690);
      this.exploration.reveal(p);
      const shooting = this.fireQueued || this.pointer.down || this.fireTouch !== null || this.keys.has('Space');
      const target = (this.touchMode || this.keys.has('Space')) && closest(p, this.enemies, 470, enemy => this.exploration.has(enemy));
      if (target && shooting) p.angle = angleTo(p, target);
      else if (!this.touchMode && this.pointer.used) p.angle = angleTo(p, this.worldPoint(this.pointer.x, this.pointer.y, SHOT_HEIGHT));
      if (shooting && this.fireTimer <= 0) {
        this.fireTimer = 0.24;
        this.fireQueued = false;
        this.shoot(p, p.angle, 690, '#ffe0a1');
      }
    }

    shoot(source, angle, speed, color) {
      this.shots.push({ x: source.x + Math.cos(angle) * 12, y: source.y + Math.sin(angle) * 12,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color, life: 0.75, source });
    }

    updateShots(dt) {
      this.shots = this.shots.filter(shot => {
        shot.life -= dt;
        const steps = Math.max(1, Math.ceil(Math.hypot(shot.vx, shot.vy) * dt / 10));
        for (let i = 0; i < steps; i++) {
          shot.x += shot.vx * dt / steps;
          shot.y += shot.vy * dt / steps;
          const i = cell(shot.x, shot.y);
          if (this.nav.blocked(i)) { this.hitStructure(shot, i); return false; }
          if (this.hitShotActor(shot)) return false;
          if (this.hitStructure(shot, i)) return false;
        }
        return shot.life > 0;
      });
    }

    hitShotActor(shot) {
      const enemy = closest(shot, this.enemies, 16, e => e.hp > 0);
      if (!enemy) return false;
      this.hitEnemy(enemy, shot.damage || 1, shot.source);
      return true;
    }

    hitStructure() { return false; }

    strike(person, target) {
      person.angle = angleTo(person, target);
      person.cooldown = person.role === 'warrior' ? 0.7 : 1.0;
      if (person.role === 'archer' && target.speed) this.shoot(person, person.angle, 560, '#a8e5eb');
      else if (target.speed) this.hitEnemy(target, 2 + (person.tier || 0), person);
      else this.hitRaidTarget(target, (person.role === 'warrior' ? 2 : 1) + (person.tier || 0));
      this.effects.push({ from: { x: person.x, y: person.y }, to: { x: target.x, y: target.y }, life: 0.16,
        color: person.role === 'archer' ? '#a8e5eb' : '#ffd0a1' });
    }

    hitRaidTarget(target, damage) { target.hp -= damage; }

    updateResidents(dt) {
      for (const person of this.residents) {
        if (person.hp <= 0) continue;
        person.cooldown -= dt;
        person.walking = false;
        if (this.gathering) {
          if (distance(person, this.map.helipad) > 43) this.travel(person, this.map.helipad, 125, dt);
          continue;
        }
        if (!person.arrived) {
          if (distance(person, this.camp) < 48) { person.arrived = true; this.notice('一名居民安全抵达营地'); }
          else this.travel(person, this.camp, 103, dt);
          continue;
        }
        if (this.raid && this.raid.team.includes(person)) {
          const target = this.raid.target;
          const ranged = person.role === 'archer';
          const range = ranged ? 120 : 30;
          const entrance = closest(person, target.entrances);
          const threat = closest(person, this.enemies, range, e => e.hp > 0 && this.clearShot(person, e));
          if (threat) { if (person.cooldown <= 0) this.strike(person, threat); }
          else if (!this.raid.returning && target.hp > 0 && distance(person, entrance) < (ranged ? 92 : 27) && this.clearShot(person, entrance)) {
            if (person.cooldown <= 0) {
              this.strike(person, target);
              if (target.hp <= 0) this.destroyNest(target);
            }
          } else if (!this.raid.returning && target.hp > 0) this.travel(person, entrance, 137, dt);
          else if (distance(person, this.camp) > 48) this.travel(person, this.camp, 137, dt);
          continue;
        }
        this.workOrDefend(person, dt);
      }
      for (const person of this.residents) {
        if (person.hp <= 0) this.notice(ROLES[person.role].name + ' #' + person.id + ' 遭到袭击，未能幸存');
      }
      this.residents = this.residents.filter(p => p.hp > 0);
      if (this.raid && (this.raid.target.hp <= 0 || this.raid.target.repair > 0)) this.raid.returning = true;
      if (this.raid && (this.helicopter || this.raid.team.every(p => p.hp <= 0 || this.raid.returning && distance(p, this.camp) <= 48))) {
        this.raid = null;
      }
    }

    workOrDefend(person, dt) {
      const guard = person.role === 'warrior' || person.role === 'archer';
      const range = person.role === 'archer' ? 170 : 30;
      const threat = guard && closest(person, this.enemies, range, e => e.hp > 0 && this.clearShot(person, e));
      if (threat) { if (person.cooldown <= 0) this.strike(person, threat); return; }
      if (this.night || person.carrying || person.role === 'resident' || person.role === 'warrior') {
        if (person.carrying && distance(person, this.camp) <= 58) {
          this.coins += person.carrying;
          this.notice(ROLES[person.role].name + ' 带回 ' + person.carrying + ' 金币');
          person.carrying = 0;
          return;
        }
        const defense = guard && this.night && closest(this.camp, this.enemies, 135, e => e.hp > 0);
        if (defense) { this.travel(person, defense, 113, dt); return; }
        const home = { x: this.camp.x + (person.id % 5 - 2) * 22, y: this.camp.y + 24 + 13 * (person.id % 2) };
        if (person.carrying || this.nav.blocked(cell(home.x, home.y))) this.travel(person, this.camp, 115, dt);
        else if (distance(person, home) > 8) this.travel(person, home, 115, dt);
        return;
      }
      const site = closest(person, this.map.resources, Infinity, p => p.role === person.role && p.stock > 0);
      if (!site) return;
      if (distance(person, site) > 18) { this.travel(person, site, 115, dt); return; }
      person.work += dt;
      if (person.work < (person.role === 'farmer' ? 5.5 : 3.0)) return;
      person.work = 0;
      person.carrying = ROLES[person.role].yield;
      site.stock--;
    }

    spawnEnemy(point, { nest = null, pursuer = null, reinforcement = false } = {}) {
      if (this.enemies.length >= 42) return null;
      const blood = this.phase === 'blood';
      const heavy = blood || reinforcement;
      const maxHp = reinforcement ? (blood ? 7 : 5) : blood ? 5 : 3;
      const enemy = { x: point.x, y: point.y, hp: maxHp, strength: reinforcement && blood ? 3 : heavy ? 2 : 1,
        maxHp, angle: 0, cooldown: 0, heavy, speed: heavy ? 90 : 75, home: point, nest, pursuer, reinforcement };
      this.enemies.push(enemy);
      return enemy;
    }

    hitEnemy(enemy, damage, source) {
      enemy.hp -= damage;
      const nest = enemy.nest;
      if (!nest || nest.hp <= 0 || !source || source.hp <= 0) return;
      enemy.pursuer = source;
      if (nest.reinforced || enemy.reinforcement) return;
      let guard = this.enemies.find(e => e.nest === nest && e.reinforcement && e.hp > 0);
      if (!guard) {
        const entrance = closest(source, nest.entrances, Infinity, point => point !== enemy.home);
        guard = this.spawnEnemy(entrance, { nest, reinforcement: true });
      }
      if (!guard) return;
      guard.pursuer = source;
      nest.reinforced = true;
      if (source === this.player) this.notice('巢穴派出了更强的增援');
    }

    inPursuit(nest, target) {
      return target && target.hp > 0 && distance(nest, target) < NEST_LEASH;
    }

    checkNest(nest, intruders, dt) {
      const guards = this.enemies.filter(e => e.hp > 0 && e.nest === nest);
      const intruder = closest(nest, intruders, NEST_RANGE, person => person.hp > 0);
      if (intruder && !nest.alert) {
        let guard = guards.find(e => !e.reinforcement);
        if (!guard) guard = this.spawnEnemy(closest(intruder, nest.entrances), { nest });
        if (guard) {
          guard.pursuer = intruder;
          nest.alert = true;
          if (intruder === this.player) this.notice('进入巢穴警戒区，守卫已出动');
        }
      } else if (!intruder && !guards.some(e => this.inPursuit(nest, e.pursuer))) {
        nest.alert = false;
        nest.reinforced = false;
      }
      if (this.night && (nest.spawn -= dt) <= 0) {
        this.spawnEnemy(closest(this.camp, nest.entrances));
        nest.spawn = this.phase === 'blood' ? 5.5 : 8;
      }
    }

    clearShot(a, b) {
      const count = Math.ceil(distance(a, b) / 14);
      for (let i = 1; i <= count; i++) {
        if (this.nav.blocked(cell(a.x + (b.x - a.x) * i / count, a.y + (b.y - a.y) * i / count))) return false;
      }
      return true;
    }

    updateWorld(dt) {
      for (const site of this.map.refugees) {
        if (site.count < 3 && (site.replenish -= dt) <= 0) { site.count++; site.replenish = 24; }
      }
      for (const site of this.map.resources) {
        if (site.stock < 4 && (site.regrow += dt) >= 11) { site.stock++; site.regrow = 0; }
      }
      const intruders = [this.player, ...this.residents];
      for (const nest of this.map.nests) {
        if (nest.hp <= 0) {
          nest.repair -= dt;
          if (nest.repair <= 0) { nest.hp = nest.maxHp; nest.spawn = 1; }
          continue;
        }
        this.checkNest(nest, intruders, dt);
      }
      if (this.night && (this.spawnClock -= dt) <= 0) {
        this.spawnClock = this.phase === 'blood' ? 8 : 11;
        for (let i = 0; i < 4; i++) {
          const angle = Math.random() * Math.PI * 2, radius = 380 + Math.random() * 330;
          const spawn = { x: this.camp.x + Math.cos(angle) * radius, y: this.camp.y + Math.sin(angle) * radius };
          if (this.nav.open(spawn.x, spawn.y, 10)) { this.spawnEnemy(spawn); break; }
        }
      }
    }

    defendsNest(enemy) { return enemy.nest && !this.night; }

    tryRangedAttack() { return false; }

    enemySight(enemy, player) {
      if (!player && enemy.kind === 'scout') return 195 + 20 * (enemy.threatTier || 0);
      return this.night ? 48 : player ? 140 : 135;
    }

    updateEnemies(dt) {
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0) continue;
        enemy.cooldown -= dt;
        if (enemy.seed || enemy.stunned > 0 || enemy.pounce) continue;
        const victim = closest(enemy, this.residents, this.enemySight(enemy, false), p => p.hp > 0);
        const playerNear = this.player.invuln <= 0 && distance(enemy, this.player) < this.enemySight(enemy, true);
        const localGuard = this.defendsNest(enemy);
        const assault = !localGuard && (this.night || distance(enemy, this.camp) < CAMP_ALERT);
        if (localGuard && (enemy.nest.hp <= 0 || !this.inPursuit(enemy.nest, enemy.pursuer))) enemy.pursuer = null;
        const target = localGuard ? enemy.pursuer || enemy.home : enemy.satellite !== undefined && !this.night && enemy.pursuer && enemy.pursuer.hp > 0 && distance(enemy.home, enemy.pursuer) < 155
          ? enemy.pursuer : playerNear ? this.player : victim || (assault ? this.camp : enemy.home);
        if (target === enemy.home && distance(enemy, target) < 15) { enemy.walking = false; continue; }
        if (target !== enemy.home && this.tryRangedAttack(enemy, target)) continue;
        const range = target === this.camp ? 36 : 24;
        if (distance(enemy, target) < range && target !== enemy.home) {
          enemy.walking = false;
          enemy.angle = angleTo(enemy, target);
          if (enemy.cooldown > 0 || target === this.player && this.player.invuln > 0) continue;
          target.hp -= enemy.strength + (enemy.rally > 0 ? 1 : 0);
          enemy.cooldown = 1.1;
          if (target === this.player) this.player.invuln = 0.6;
          continue;
        }
        const wall = this.travel(enemy, target, enemy.speed * (enemy.rally > 0 ? 1.15 : 1), dt, assault);
        if (wall && enemy.cooldown <= 0) this.attackWall(enemy, wall, dt);
        else if (!wall) enemy.wallCharge = 0;
      }
      this.enemies = this.enemies.filter(enemy => {
        if (enemy.hp > 0) return true;
        this.loot.push({ x: enemy.x, y: enemy.y, kind: 'tokens', amount: enemy.heavy ? 2 : 1 });
        return false;
      });
    }

    attackWall(enemy, wall, _dt, damage = enemy.strength) {
      enemy.cooldown = 1.1;
      wall.hp -= damage;
      if (wall.hp <= 0) { this.walls.delete(cell(wall.x, wall.y)); this.nav.invalidate(); }
    }

    respawn() {
      const p = this.player;
      const lost = Math.ceil(this.coins * 0.3);
      if (lost) this.loot.push({ x: p.x, y: p.y, kind: 'coins', amount: lost });
      this.coins -= lost;
      p.x = this.camp.x; p.y = this.camp.y; p.hp = p.maxHp; p.invuln = 3;
      this.clearInput();
      this.notice('已在主营地复活' + (lost ? '，倒下处掉落 ' + lost + ' 金币' : ''));
    }

    update(dt) {
      this.clock += dt;
      this.messageTimer = Math.max(0, this.messageTimer - dt);
      if (this.state !== 'playing' || this.modal) return;
      this.updateCycle(dt);
      this.updatePlayer(dt);
      this.updateWorld(dt);
      if (this.helicopter) this.helicopter.arrival = Math.max(0, this.helicopter.arrival - dt);
      this.updateResidents(dt);
      this.updateShots(dt);
      this.updateEnemies(dt);
      this.effects = this.effects.filter(effect => (effect.life -= dt) > 0);
      this.loot = this.loot.filter(item => {
        if (distance(item, this.player) > 24) return true;
        this[item.kind] += item.amount;
        return false;
      });
      if (this.player.hp <= 0) this.respawn();
      if (this.camp.hp <= 0) { this.state = 'lost'; this.clearInput(); }
    }

    openModal(name) { this.modal = name; this.page = 0; this.clearInput(); }

    togglePerson(id) {
      if (this.selected.delete(id)) return;
      if (this.state === 'safe' && this.selected.size >= TEAM_MAX) return this.notice('最多选 3 人参加下一轮');
      this.selected.add(id);
    }

    depart() {
      const team = this.safe.filter(person => this.selected.has(person.id));
      this.safe = this.safe.filter(person => !this.selected.has(person.id));
      this.selected.clear();
      if (!this.retrying) this.chapter++;
      this.resetRegion(team);
    }

    restart() {
      if (this.state === 'lost' && this.safe.length) {
        this.retrying = true;
        this.rescued = 0;
        this.selected.clear();
        this.page = 0;
        this.state = 'safe';
      } else this.resetRegion([]);
    }

    keyUp(code) { this.keys.delete(code); }

    keyDown(code) {
      if (this.state === 'menu' || this.state === 'lost') {
        if (code === 'Enter' || code === 'Space') this.restart();
        return;
      }
      if (this.state === 'safe') return;
      if (this.modal) { if (code === 'Escape' || code === 'KeyM') this.modal = null; return; }
      this.keys.add(code);
      if (code === 'KeyF') this.interact();
      if (code === 'KeyE') this.placeAhead();
      if (code === 'KeyR') this.upgrade();
      if (code === 'KeyQ') this.prepareRaid();
      if (code === 'KeyX') this.toggleGather();
      if (code === 'KeyM') this.openModal('map');
      const job = JOBS[Number(code.replace('Digit', '')) - 1];
      if (job) this.train(job);
    }

    pointerDown(x, y, id, touch, button) {
      this.touchMode = touch;
      const action = root.LastStandCampaignView.buttons(this).find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
      if (action && button === 0) { action.run(); return; }
      if (this.state !== 'playing' || this.modal) return;
      if (touch) {
        if (x < 350 && y > 350 && this.joy === null) this.joy = { id, x, y, baseX: x, baseY: y };
        else if (x > 800 && y > 415) { this.fireTouch = id; this.fireQueued = true; }
        else if (x > 709 && y > 425) this.placeAhead();
        return;
      }
      if (y < 100 || y > 539) return;
      this.pointer.x = x; this.pointer.y = y; this.pointer.used = true; this.pointer.hover = true;
      if (button === 2) this.buildWall(this.worldPoint(x, y));
      else if (button === 0) { this.pointer.down = true; this.fireQueued = true; }
    }

    draw() { root.LastStandCampaignView.draw(this); }
  }

  root.LastStandCampaign = { Campaign, ROLES, JOBS, PHASES, TEAM_MAX, CAMP_ALERT, NEST_RANGE, NEST_LEASH };
})(globalThis);
