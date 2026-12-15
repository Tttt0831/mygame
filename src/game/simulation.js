(function (root) {
  'use strict';

  const { CanvasGame } = root.LastStand;
  const { project, unproject } = root.LastStandArena;
  const { WIDTH, SIZE, clamp, distance, center, cell, region, Navigation, Exploration } = root.LastStandMap;
  const { ROLES, HOURS, TEAM_MAX, CAMP_RANGE, CAMP_ALERT, residentIdentity, nightPhase, fighterDamage, fighterCooldown } = root.LongNightRules;
  const { angleTo, closest } = root.LongNightGeometry;
  // a short hit effect for the renderer: slash, bash, spark, hex, pellet or dart; `duration` times its animation
  const strikeEffect = (from, to, kind, color, life = kind === 'spark' ? 0.2 : kind === 'dart' ? 0.18 : 0.24) =>
    ({ from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, kind, color, life, duration: life, angle: angleTo(from, to) });
  const PLAYER_RADIUS = 12;

  class Simulation extends CanvasGame {
    constructor(canvas) {
      super(canvas);
      this.chapter = 1;
      this.safe = [];
      this.residentId = 0;
      this.selected = new Set();
    }

    resetSimulation(team) {
      this.resetRuntime();
      this.map = region(this.regionRows, this.regionLayout, this.stage?.rule === 'pass');
      this.camp = this.map.camp;
      this.camp.level = 0;
      this.camp.hp = this.camp.maxHp = 32;
      this.player = { x: this.camp.x, y: this.camp.y + 46, hp: 10, maxHp: 10, angle: -Math.PI / 2, invuln: 0 };
      this.camera = { x: this.player.x - 480, y: this.player.y - 300 };
      this.residents = team.map(person => this.makeResident(this.camp, person.role, person.id, true));
      this.walls = new Map();
      this.nav = new Navigation(this.map.ruins, this.walls, this.map.nestCells, this.map.rows, this.map.cliffs);
      this.exploration = new Exploration(this.map.rows, this.map.cliffs);
      this.exploration.reveal(this.player);
      this.coins = 28;
      this.tokens = 0;
      this.enemies = [];
      this.loot = [];
      this.day = 1;
      this.phase = 'day';
      this.phaseLeft = HOURS.day;
      this.spawnClock = 3;
      this.dragon = null;
      this.gathering = false;
      this.raid = null;
      this.state = 'playing';
    }

    resetRuntime() {
      this.shots = [];
      this.effects = [];
      this.modal = null;
      this.tracked = null;
      this.raidTarget = null;
      this.messageTimer = 0;
      this.page = 0;
      this.retrying = false;
      this.selected.clear();
      this.clearInput();
    }

    makeResident(point, role, id = ++this.residentId, arrived = false) {
      const dx = arrived ? (id % 5 - 2) * 22 : 0;
      return { id, name: residentIdentity({ id }), role, x: point.x + dx, y: point.y + (arrived ? 24 : 0), arrived,
        angle: Math.PI / 2, hp: ROLES[role].hp, cooldown: 0, work: 0, carrying: 0 };
    }

    get night() { return this.phase === 'night' || this.phase === 'blood'; }

    get openingNight() { return this.phase === 'night' && this.day <= 2; }

    get nearCamp() { return distance(this.player, this.camp) < CAMP_RANGE; }

    discoveredNests() { return this.map.nests.filter(nest => this.exploration.has(nest)); }

    clearInput() {
      this.keys.clear();
      this.wallChain = null;
      this.pointer.down = false;
      this.pointer.used = false;
      this.joy = null;
      this.fireTouch = null;
    }

    animate(actor, kind, duration = 0.18) {
      const motion = actor.motion;
      if (motion?.kind === kind && motion.until > this.clock) motion.until = this.clock + duration;
      else actor.motion = { kind, starts: this.clock, until: this.clock + duration };
    }

    hurt(actor, damage) {
      actor.hp -= damage;
      if (damage > 0 && actor !== this.camp) actor.hurtUntil = this.clock + 0.22;
    }

    local(p) { return { x: p.x - this.camera.x, y: p.y - this.camera.y }; }

    screen(p, height = 0) { const at = this.local(p); return project(at.x, at.y, height); }

    worldPoint(x, y, height = 0) {
      const p = unproject(x, y, height);
      return { x: p.x + this.camera.x, y: p.y + this.camera.y };
    }

    changePhase(phase) {
      this.phase = phase;
      this.phaseLeft = HOURS[phase];
      this.spawnClock = 1.5;
      if (this.night) this.notice(phase === 'blood' ? '血月升起，怪物正在集结' : '天黑了，怪物正在向营地进攻');
    }

    updateCycle(dt) {
      this.phaseLeft -= dt;
      if (this.phaseLeft > 0) return;
      if (this.phase === 'day') this.changePhase(nightPhase(this.day));
      else this.nextDay();
    }

    nextDay() {
      this.day++;
      this.changePhase('day');
    }

    placeAhead() {
      const { x, y, angle } = this.player;
      this.buildWall({ x: x + Math.cos(angle) * 70, y: y + Math.sin(angle) * 70 });
    }

    get boarded() { return this.residents.filter(p => p.hp > 0 && distance(p, this.map.altar) < 68); }

    prepareRaid() {
      if (!this.nearCamp) return this.notice('回到主营地后组织远征');
      if (this.raid || this.gathering) return this.notice(this.gathering ? '居民正在集结撤离' : '远征队正在行动');
      const fighters = this.raidCandidates();
      if (!fighters.some(p => p.role === 'warrior') || !fighters.some(p => p.role === 'archer')) {
        return this.notice('远征需要已回营的战士和弓箭手');
      }
      this.raidTarget = closest(this.camp, this.discoveredNests(), n => n.hp > 0);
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

    travel(actor, target, speed, dt, siege = false) {
      const friendly = this.friendlyMovement(actor), radius = actor === this.player ? PLAYER_RADIUS : 9;
      actor.walking = false;
      if (friendly && !this.nav.open(actor.x, actor.y, radius, true)) {
        const safe = this.nav.nearestOpen(actor, radius, true);
        if (!safe) return;
        Object.assign(actor, { ...safe, route: null });
      }
      const from = cell(actor.x, actor.y), goal = cell(target.x, target.y);
      const route = actor.route;
      // monsters move on as soon as they step into the waypoint's tile: with crowds pushing each other
      // apart, two of them can never both stand on its exact centre
      const reached = distance(actor, route?.point || actor) < 1 || (!friendly && route && from === route.next && from !== goal);
      if (!route || route.goal !== goal || route.siege !== siege || route.version !== this.nav.version || reached) {
        const next = from === goal ? from : this.nav.next(from, goal, siege, friendly);
        actor.route = next < 0 ? null : { goal, siege, version: this.nav.version, next, point: next === goal ? target : center(next) };
      }
      if (!actor.route) return;
      const { next } = actor.route;
      if (next === goal) {
        actor.route.point = !this.nav.blocked(goal, friendly) && !this.nav.open(target.x, target.y, radius, friendly) ? center(goal) : target;
      }
      const { point } = actor.route;
      actor.angle = angleTo(actor, point);
      const d = distance(actor, point), step = Math.min(d, speed * dt);
      const wall = siege && this.nav.blocked(next) && this.walls.get(next);
      if (wall && d < 36) return wall;
      if (step <= 0) return;
      this.move(actor, Math.cos(actor.angle) * step, Math.sin(actor.angle) * step, radius);
      if (!actor.walking) {
        const middle = center(from), remaining = distance(actor, middle);
        if (remaining > 1) {
          const fraction = Math.min(1, speed * dt / remaining);
          this.move(actor, (middle.x - actor.x) * fraction, (middle.y - actor.y) * fraction, radius);
        }
        if (!actor.walking) actor.route = null;
      }
    }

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
      if (!this.nav.open(p.x, p.y, PLAYER_RADIUS, true)) {
        // A checkpoint or a terrain change can leave the king intersecting a solid tile.
        const safe = this.nav.nearestOpen(p, PLAYER_RADIUS, true) ||
          this.nav.nearestOpen(this.camp, PLAYER_RADIUS, true) || this.camp;
        Object.assign(p, { x: safe.x, y: safe.y, route: null });
      }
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
        const x = p.x, y = p.y;
        const steps = Math.max(1, Math.ceil(distance(p, target) / (PLAYER_RADIUS / 2)));
        const stepX = (target.x - x) / steps, stepY = (target.y - y) / steps;
        for (let i = 0; i < steps; i++) this.move(p, stepX, stepY, PLAYER_RADIUS);
        p.walking = p.x !== x || p.y !== y;
        if (p.walking) p.angle = Math.atan2(dy, dx);
      }
      const span = this.map.span ? this.map.span.map(col => col * SIZE) : [0, WIDTH];
      this.camera.x = clamp(p.x - 480, span[0] - 85, span[1] - 875);
      this.camera.y = clamp(p.y - 300, -90, this.map.rows * SIZE - 690);
      this.exploration.reveal(p);
    }

    shoot(source, angle, speed, color) {
      this.animate(source, source.role === 'archer' ? 'draw' : 'cast', 0.25);
      this.shots.push({ x: source.x + Math.cos(angle) * 12, y: source.y + Math.sin(angle) * 12,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color, life: 0.75, source });
    }

    updateShots(dt) {
      this.shots = this.shots.filter(shot => {
        shot.life -= dt;
        if (shot.age !== undefined) shot.age += dt;
        const steps = Math.max(1, Math.ceil(Math.hypot(shot.vx, shot.vy) * dt / 10));
        for (let i = 0; i < steps; i++) {
          shot.x += shot.vx * dt / steps;
          shot.y += shot.vy * dt / steps;
          const i = cell(shot.x, shot.y);
          if (this.nav.blocked(i, !shot.hostile) && !this.passesWall(shot.wallPass, i)) { this.hitStructure(shot, i); return false; }
          if (this.hitShotActor(shot)) return false;
          if (this.hitStructure(shot, i)) return false;
        }
        return shot.life > 0;
      });
    }

    hitShotActor(shot) {
      if (shot.cosmetic) return false;
      const enemy = closest(shot, this.enemies, (e, d) => d < (e.hitRadius || 16) && e.hp > 0);
      if (!enemy) return false;
      this.hitEnemy(enemy, shot.damage || 1, shot.source, true, 'shot');
      if (shot.arrow) this.effects.push(strikeEffect(shot, enemy, 'spark', shot.color));
      return true;
    }

    strike(person, target) {
      person.angle = angleTo(person, target);
      person.cooldown = fighterCooldown(person);
      const archer = person.role === 'archer';
      this.animate(person, archer ? 'draw' : 'slash', 0.29);
      if (archer && target.speed) return this.loose(person, target, 560, '#a8e5eb');
      if (archer) this.loose(person, target, 560, '#a8e5eb', true);
      else this.effects.push(strikeEffect(person, target, person.specialty === 'shield' ? 'bash' : 'slash', '#ffe2b0'));
      if (target.speed) {
        if (this.dodgeMelee?.(target)) return;
        this.hitEnemy(target, fighterDamage(person), person);
      }
      else this.hitRaidTarget(target, fighterDamage(person));
    }

    strikeFx(from, to, kind, color, life) { this.effects.push(strikeEffect(from, to, kind, color, life)); }

    // an arrow from a bow: it flies in a low arc and shows on screen; `cosmetic` arrows only show a hit
    // that is dealt at once (structures and nests)
    loose(person, target, speed, color, cosmetic = false) {
      const angle = angleTo(person, target);
      this.shoot(person, angle, speed, color);
      const shot = this.shots[this.shots.length - 1];
      shot.arrow = true;
      shot.flight = Math.max(0.05, distance(person, target) / speed);
      shot.age = 0;
      if (cosmetic) { shot.cosmetic = true; shot.life = shot.flight; }
      return shot;
    }

    updateResidents(dt) {
      for (const person of this.residents) {
        if (person.hp <= 0) continue;
        person.cooldown -= dt;
        person.walking = false;
        person.activity = null;
        if (this.gathering) {
          person.activity = '撤离集结';
          if (distance(person, this.map.altar) > 43) this.travel(person, this.map.altar, 125, dt);
          continue;
        }
        if (!person.arrived) {
          if (this.escortRefugee?.(person, dt)) continue;
          if (distance(person, this.camp) < 48) { person.arrived = true; this.notice('一名居民安全抵达营地'); }
          else this.travel(person, this.camp, 103, dt);
          continue;
        }
        if (this.raid && (!this.night || this.raid.final) && this.raid.team.includes(person)) {
          person.activity = this.raid.returning ? '远征归队' : '远征中';
          if (this.actInExpedition(person, dt)) continue;
          const target = this.raid.target;
          const ranged = person.role === 'archer';
          const range = ranged ? 120 : 30;
          const entrance = closest(person, target.entrances);
          const threat = closest(person, this.enemies, (e, d) => d < range && e.hp > 0 && this.clearShot(person, e));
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
        if (person.hp <= 0) {
          this.recordResidentLoss?.(person);
          this.notice(residentIdentity(person) + ' 遭到袭击，未能幸存');
        }
      }
      this.residents = this.residents.filter(p => p.hp > 0);
      if (this.raid && (this.raid.target.hp <= 0 || this.raid.target.repair > 0)) this.raid.returning = true;
      if (this.raid && (this.dragon || this.raid.team.every(p => p.hp <= 0 || this.raid.returning && distance(p, this.camp) <= 48))) {
        if (this.raid.final && !this.raid.returning) this.endExpedition();
        this.raid = null;
      }
    }

    workOrDefend(person, dt) {
      const guard = person.role === 'warrior' || person.role === 'archer';
      const range = person.role === 'archer' ? 170 : 30;
      const threat = guard && closest(person, this.enemies, (e, d) => d < range && e.hp > 0 && this.clearShot(person, e));
      if (threat) { if (person.cooldown <= 0) this.strike(person, threat); return; }
      if (this.night || person.carrying || person.role === 'resident' || person.role === 'warrior') {
        if (person.carrying && distance(person, this.camp) <= 58) {
          this.coins += person.carrying;
          this.notice(ROLES[person.role].name + ' 带回 ' + person.carrying + ' 金币');
          person.carrying = 0;
          return;
        }
        const defense = guard && this.night && closest(this.camp, this.enemies, (e, d) => d < 135 && e.hp > 0);
        if (defense) { this.travel(person, defense, 113, dt); return; }
        const home = { x: this.camp.x + (person.id % 5 - 2) * 22, y: this.camp.y + 24 + 13 * (person.id % 2) };
        const destination = person.carrying ? this.camp : this.restSpot(home);
        if (distance(person, destination) > 8) this.travel(person, destination, 115, dt);
        return;
      }
    }

    restSpot(point) { return this.nav.open(point.x, point.y, 9, true) ? point : this.camp; }

    spawnEnemy(point, { nest = null, pursuer = null, reinforcement = false } = {}) {
      if (this.enemies.length >= this.enemyLimit(nest)) return null;
      const blood = this.phase === 'blood';
      const heavy = blood || reinforcement;
      const maxHp = reinforcement ? (blood ? 7 : 5) : blood ? 5 : 3;
      const enemy = { x: point.x, y: point.y, hp: maxHp, strength: reinforcement && blood ? 3 : heavy ? 2 : 1,
        maxHp, angle: 0, cooldown: 0, heavy, speed: heavy ? 90 : 75, home: point, nest, pursuer, reinforcement };
      this.enemies.push(enemy);
      return enemy;
    }

    clearShot(a, b, friendly = this.friendlyMovement(a), wallPass = -1) {
      const count = Math.ceil(distance(a, b) / 14);
      for (let i = 1; i <= count; i++) {
        const tile = cell(a.x + (b.x - a.x) * i / count, a.y + (b.y - a.y) * i / count);
        if (this.nav.blocked(tile, friendly) && !this.passesWall(wallPass, tile)) return false;
      }
      return true;
    }

    // `wallPass` lets a shot through one wall tile (archers firing over their own section),
    // or through every wall and gate when it is 'walls' (the king's staff, 2026-12-15); terrain always stops it
    passesWall(wallPass, tile) {
      if (this.nav.terrain(tile)) return false;
      return wallPass === tile || wallPass === 'walls' && this.walls.has(tile);
    }

    updateWorld(dt) {
      const intruders = [this.player, ...this.residents];
      for (const nest of this.map.nests) {
        if (nest.hp <= 0) {
          if (nest.minor) continue;  // a small lair is gone for good
          nest.repair -= dt;
          if (nest.repair <= 0) { nest.hp = nest.maxHp; nest.spawn = 1; }
          continue;
        }
        this.checkNest(nest, intruders, dt);
      }
      if (this.night && !this.openingNight && (this.spawnClock -= dt) <= 0) {
        this.spawnClock = (this.phase === 'blood' ? 30 : 34) / this.enemyPressure;
        for (let i = 0; i < 4; i++) {
          const angle = Math.random() * Math.PI * 2, radius = 380 + Math.random() * 330;
          const spawn = { x: this.camp.x + Math.cos(angle) * radius, y: this.camp.y + Math.sin(angle) * radius };
          if (this.nav.open(spawn.x, spawn.y, 10)) { this.spawnEnemy(spawn); break; }
        }
      }
    }

    defendsNest(enemy) { return enemy.nest && !this.night; }

    get enemyPressure() { return 1; }

    get enemyCapacity() { return 42; }

    enemyLimit(_nest) { return this.enemyCapacity; }

    enemyVictim(enemy, sight, requireSight) {
      return closest(enemy, this.residents, (person, d) =>
        d < sight && person.hp > 0 && !(person.invuln > 0) && (!requireSight || this.clearShot(enemy, person)));
    }

    assaultTarget(_enemy, playerNear, victim) { return playerNear ? this.player : victim || this.camp; }

    assaultWaypoint(_enemy) { return null; }

    assaultRoute(_enemy) { return true; }

    enemySight(enemy, player) {
      if (!player && enemy.kind === 'scout') return 195 + 20 * (enemy.threatTier || 0);
      return this.night ? (enemy.heavy ? 120 : 170) : player ? 150 : 140;
    }

    enemyFell(_enemy) {}

    updateEnemies(dt) {
      const spellBarriers = [...this.walls.values()].filter(wall => wall.temporary);
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0 || enemy.retreated || enemy.doomCore) continue;
        enemy.cooldown -= dt;
        if (enemy.kind === 'wanderer' || enemy.seed || enemy.stunned > 0 || enemy.pounce || enemy.smash || enemy.clubStrike || enemy.retreatTime > 0 ||
          enemy.ashBomb || enemy.cover?.hp > 0) continue;
        const sight = this.enemySight(enemy, false);
        const localGuard = this.defendsNest(enemy);
        const assault = !localGuard && enemy.warden === undefined && (this.night || distance(enemy, this.camp) < CAMP_ALERT);
        let target;
        if (localGuard) {
          if (enemy.nest.hp <= 0 || !this.inPursuit(enemy.nest, enemy.pursuer)) enemy.pursuer = null;
          target = enemy.pursuer || enemy.home;
        } else if (enemy.warden !== undefined) {
          // a nest's warden stands guard by its nest and only leaves it to chase intruders nearby
          target = enemy.pursuer?.hp > 0 ? enemy.pursuer : enemy.home;
        } else if (enemy.flying) {
          target = this.flyerTarget(enemy);
        } else if (enemy.satellite !== undefined && !this.night && enemy.pursuer?.hp > 0 && distance(enemy.home, enemy.pursuer) < (enemy.satelliteRange || 135) + 20) {
          target = enemy.pursuer;
        } else {
          // monsters lock on to the king or a resident they have spotted and keep after them for a few
          // seconds instead of drifting back to the walls or the fire, unless someone much closer turns up
          const victim = this.enemyVictim(enemy, sight, assault);
          const playerNear = this.player.hp > 0 && this.player.invuln <= 0 && distance(enemy, this.player) < this.enemySight(enemy, true) &&
            (!assault || this.clearShot(enemy, this.player));
          target = assault ? this.assaultTarget(enemy, playerNear, victim) : playerNear ? this.player : victim || enemy.home;
          const isPerson = unit => unit === this.player || this.residents.includes(unit);
          const focus = enemy.focus;
          const keep = focus && enemy.focusLeft > 0 && focus.hp > 0 && isPerson(focus) && distance(enemy, focus) < sight * 1.6 &&
            (!assault || this.clearShot(enemy, focus));
          if (keep && target !== focus && !(isPerson(target) && distance(enemy, target) < distance(enemy, focus) * 0.5)) target = focus;
          if (keep && target === focus) enemy.focusLeft -= dt;
          else {
            enemy.focus = isPerson(target) ? target : null;
            enemy.focusLeft = enemy.focus ? 4 : 0;
          }
        }
        if (target === enemy.home && distance(enemy, target) < 15) { enemy.walking = false; continue; }
        if (target !== enemy.home && this.tryRangedAttack(enemy, target)) continue;
        const range = target === this.camp ? 36 : 24;
        if (distance(enemy, target) < range && target !== enemy.home && (enemy.flying || this.clearShot(enemy, target))) {
          enemy.walking = false;
          enemy.angle = angleTo(enemy, target);
          if (enemy.cooldown > 0 || target === this.player && this.player.invuln > 0) continue;
          this.animate(enemy, 'slash', 0.35);
          this.hurt(target, enemy.strength + (enemy.rally > 0 ? 1 : 0));
          // the marching lord swings slowly at the fire itself, leaving the defenders a last window
          enemy.cooldown = enemy.doomBoss && target === this.camp ? 2 : 1.1;
          if (target === this.player) this.player.invuln = 0.6;
          continue;
        }
        const pace = enemy.speed * (enemy.rally > 0 ? 1.15 : 1);
        if (enemy.flying) { this.fly(enemy, target, pace, dt); continue; }
        const goal = assault && target === this.camp ? this.assaultWaypoint(enemy) || target : target;
        let wall = this.travel(enemy, goal, pace, dt, assault && this.assaultRoute(enemy));
        if (!wall && !enemy.walking && target !== enemy.home && spellBarriers.length && !this.clearShot(enemy, target)) {
          const barrier = closest(enemy, spellBarriers, (w, d) => w.hp > 0 && d < 88 &&
            this.clearShot(enemy, target, false, cell(w.x, w.y)));
          if (barrier) wall = this.travel(enemy, barrier, pace, dt, true);
        }
        if (wall && enemy.cooldown <= 0) this.attackWall(enemy, wall, dt);
        else if (!wall) enemy.wallCharge = 0;
      }
      this.separateEnemies();
      const fallen = [];
      this.enemies = this.enemies.filter(enemy => {
        if (enemy.retreated) return false;
        if (enemy.hp > 0) return true;
        if (this.night && this.journey) this.journey.night.kills++;
        fallen.push(enemy);
        if (enemy.doomCore) return false;
        this.loot.push({ x: enemy.x, y: enemy.y, kind: 'tokens', amount: enemy.crystalDrop || (enemy.heavy ? 2 : 1) });
        return false;
      });
      for (const enemy of fallen) this.enemyFell(enemy);
    }

    // Monsters keep their own room (2026-12-11): any two that overlap are pushed apart along the line
    // between them, the lighter one giving way more. Walls and cliffs still stop the push. Fliers only
    // jostle other fliers. A grid keeps it cheap with a blood-moon crowd.
    separateEnemies() {
      const CELL_SIZE = 48, grid = new Map(), live = [], order = new Map();
      // body radii follow the drawn sprites, so neighbours stand shoulder to shoulder rather than inside each other
      const BODY = { grunt: 13, scout: 15, breaker: 22, priest: 12, seeder: 12, whelp: 9, ash: 12, coffin: 15, wanderer: 17, bat: 12, cyclops: 25 };
      const radius = e => e.boss || e.finalBoss ? 27 : BODY[e.kind] || 12;
      const mass = e => (e.boss || e.finalBoss ? 8 : e.kind === 'cyclops' ? 6 : e.heavy ? 3 : 1) *
        (e.smash || e.pounce || e.clubStrike || e.ashBomb || e.cover?.hp > 0 || e.seed || e.rooting > 0 ? 4 : 1);
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.retreated) continue;
        const key = Math.floor(e.x / CELL_SIZE) * 4096 + Math.floor(e.y / CELL_SIZE);
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(e);
        order.set(e, live.length);
        live.push(e);
      }
      const push = (e, dx, dy) => {
        if (e.doomCore) return;
        if (e.flying) { e.x += dx; e.y += dy; return; }
        // same body radius as travel(), or a push could wedge a monster where it can no longer walk
        if (this.nav.open(e.x + dx, e.y, 9)) e.x += dx;
        if (this.nav.open(e.x, e.y + dy, 9)) e.y += dy;
      };
      for (const a of live) {
        const gx = Math.floor(a.x / CELL_SIZE), gy = Math.floor(a.y / CELL_SIZE);
        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
          for (const b of grid.get((gx + ox) * 4096 + gy + oy) || []) {
            if (order.get(b) <= order.get(a) || !!a.flying !== !!b.flying) continue;
            const reach = radius(a) + radius(b);
            let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
            if (d >= reach) continue;
            if (d < 0.01) { const t = order.get(b) * 2.4; dx = Math.cos(t); dy = Math.sin(t); d = 1; }
            // a fixed small twist per pair, so a file of monsters on one line fans out sideways instead
            // of only shoving each other along the line
            const twist = (order.get(a) + order.get(b)) % 2 ? 0.35 : -0.35, cs = Math.cos(twist), sn = Math.sin(twist);
            const overlap = (reach - d) * 0.5, ma = mass(a), mb = mass(b);
            const nx = (dx * cs - dy * sn) / d, ny = (dx * sn + dy * cs) / d;
            push(a, -nx * overlap * mb / (ma + mb) * 2, -ny * overlap * mb / (ma + mb) * 2);
            push(b, nx * overlap * ma / (ma + mb) * 2, ny * overlap * ma / (ma + mb) * 2);
          }
        }
      }
    }

    // fliers pick off the back line first: archers, farmers, builders and priests, then anyone, then the fire.
    // By day they flutter back to their nest.
    flyerTarget(enemy) {
      if (!this.night) return enemy.home || this.camp;
      const open = (p, d, reach) => p.hp > 0 && !(p.invuln > 0) && d < reach;
      const focus = enemy.focus;
      const keep = focus?.hp > 0 && enemy.focusLeft > 0 && distance(enemy, focus) < 420 &&
        (focus === this.player || this.residents.includes(focus)) && focus;
      if (keep) return keep;
      const soft = closest(enemy, this.residents, (p, d) => open(p, d, 380) && p.role !== 'warrior' && p.role !== 'resident');
      const anyone = soft || closest(enemy, [this.player, ...this.residents], (p, d) => open(p, d, 260));
      enemy.focus = anyone || null;
      enemy.focusLeft = anyone ? 5 : 0;
      return anyone || this.camp;
    }

    fly(actor, target, speed, dt) {
      const d = distance(actor, target);
      actor.walking = d > 1;
      if (!actor.walking) return;
      if (actor.focusLeft > 0) actor.focusLeft -= dt;
      const step = Math.min(d, speed * dt);
      actor.angle = angleTo(actor, target);
      actor.x = clamp(actor.x + Math.cos(actor.angle) * step, 10, WIDTH - 10);
      actor.y = clamp(actor.y + Math.sin(actor.angle) * step, 10, this.map.rows * SIZE - 10);
      actor.stride = (actor.stride || 0) + step * 0.16;
    }

    attackWall(enemy, wall, _dt, damage = enemy.strength) {
      enemy.cooldown = 1.1;
      wall.hp -= damage;
      if (wall.hp <= 0) this.removeWallAt(cell(wall.x, wall.y));
    }

    removeWallAt(i) { this.walls.delete(i); this.nav.invalidate(); }

    respawn() {
      const p = this.player;
      const lost = Math.ceil(this.coins * 0.3);
      if (lost) this.loot.push({ x: p.x, y: p.y, kind: 'coins', amount: lost });
      this.coins -= lost;
      p.x = this.camp.x; p.y = this.camp.y; p.hp = p.maxHp; p.invuln = 3;
      this.clearInput();
      this.notice('已在主营地复活' + (lost ? '，倒下处掉落 ' + lost + ' 金币' : ''));
    }

    openModal(name) { this.modal = name; this.page = 0; this.clearInput(); }

    togglePerson(id) {
      if (this.selected.delete(id)) return;
      if (this.state === 'safe' && this.selected.size >= TEAM_MAX) return this.notice('最多选 3 人参加下一轮');
      this.selected.add(id);
    }

    keyUp(code) { this.keys.delete(code); }
  }

  root.LongNightSimulation = Simulation;
})(globalThis);
