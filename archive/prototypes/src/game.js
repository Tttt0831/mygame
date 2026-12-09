(function (root) {
  'use strict';

  const { drawScene, project, unproject, SHOT_HEIGHT } = root.LastStandArena;
  const W = 960, H = 600, SIZE = 40, COLS = 20, ROWS = 10, X0 = 80, Y0 = 100;
  const PLAYER_RADIUS = 12;
  const CORE = { x: 10, y: 5 };
  const SPAWNS = [[0, 1], [19, 2], [0, 8], [19, 8], [10, 0], [10, 9]];
  const CRATES = [[5, 2], [5, 3], [14, 2], [14, 3], [4, 7], [15, 7], [7, 5], [13, 5]];
  const WEAPONS = [
    { name: '手枪', unlock: 0, cooldown: 0.28, speed: 650, damage: 1, pellets: 1, spread: 0, color: '#f5d38a' },
    { name: '霰弹枪', unlock: 100, cooldown: 0.7, speed: 570, damage: 1, pellets: 5, spread: 0.34, color: '#ffad73' },
    { name: '步枪', unlock: 260, cooldown: 0.11, speed: 760, damage: 1, pellets: 1, spread: 0.045, color: '#8fe8e3' }
  ];
  const COUNTS = [9, 12, 15, 19, 24];
  const WALL_COST = 4;
  const GUARD_COST = 10;
  const SCAVENGER_COST = 8;
  const WEAPON_X = 608, WEAPON_STEP = 100, WEAPON_WIDTH = 92;
  const GUARD_SPOTS = [{ x: 440, y: 320 }, { x: 560, y: 320 }, { x: 500, y: 240 }];
  const key = (x, y) => y * COLS + x;
  const center = (x, y) => ({ x: X0 + (x + 0.5) * SIZE, y: Y0 + (y + 0.5) * SIZE });
  const cellAt = (x, y) => ({ x: Math.floor((x - X0) / SIZE), y: Math.floor((y - Y0) / SIZE) });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const MAP = { x: X0, y: Y0, cols: COLS, rows: ROWS, size: SIZE, core: CORE, spawns: SPAWNS, crates: CRATES, center };

  function overlapsCell(x, y, radius, gx, gy) {
    const left = X0 + gx * SIZE, top = Y0 + gy * SIZE;
    const cx = clamp(x, left, left + SIZE), cy = clamp(y, top, top + SIZE);
    return Math.hypot(x - cx, y - cy) < radius;
  }

  class CanvasGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.view = { scale: 1, ox: 0, oy: 0 };
      this.keys = new Set();
      this.pointer = { x: 700, y: 300, down: false, used: false, hover: false };
      this.joy = null;
      this.fireTouch = null;
      this.touchMode = false;
      this.last = 0;
      this.clock = 0;
    }

    resize(width, height) {
      this.canvas.width = Math.max(1, Math.floor(width));
      this.canvas.height = Math.max(1, Math.floor(height));
      const scale = Math.min(this.canvas.width / W, this.canvas.height / H);
      this.view = { scale, ox: (this.canvas.width - W * scale) / 2, oy: (this.canvas.height - H * scale) / 2 };
    }

    point(x, y) {
      return { x: (x - this.view.ox) / this.view.scale, y: (y - this.view.oy) / this.view.scale };
    }

    notice(message) { this.message = message; this.messageTimer = 1.6; }

    pointerMove(x, y, id, touch) {
      if (touch && this.joy && this.joy.id === id) {
        this.joy.x = x; this.joy.y = y;
      } else if (!touch) {
        this.pointer.x = x; this.pointer.y = y;
        this.pointer.used = true;
        this.pointer.hover = true;
      }
    }

    pointerUp(id, touch) {
      if (touch) {
        if (this.joy && this.joy.id === id) this.joy = null;
        if (this.fireTouch === id) this.fireTouch = null;
      } else {
        this.pointer.down = false;
      }
    }

    roundRect(x, y, w, h, r, fill, stroke) {
      const c = this.ctx;
      r = Math.min(r, w / 2, h / 2);
      c.beginPath(); c.moveTo(x + r, y);
      c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.stroke(); }
    }

    text(str, x, y, size, color, align, weight) {
      const c = this.ctx;
      c.font = (weight || '600') + ' ' + size + 'px system-ui, Microsoft YaHei, sans-serif';
      c.textAlign = align || 'left'; c.textBaseline = 'middle';
      c.fillStyle = color; c.fillText(str, x, y);
    }

    drawTouch() {
      const c = this.ctx;
      c.globalAlpha = 0.86;
      const bx = this.joy ? this.joy.baseX : 121, by = this.joy ? this.joy.baseY : 443;
      c.fillStyle = '#14252dc7'; c.strokeStyle = '#7caaa7'; c.lineWidth = 2;
      c.beginPath(); c.arc(bx, by, 52, 0, 7); c.fill(); c.stroke();
      const jx = this.joy ? clamp(this.joy.x - bx, -39, 39) : 0;
      const jy = this.joy ? clamp(this.joy.y - by, -39, 39) : 0;
      c.fillStyle = '#80bcb4'; c.beginPath(); c.arc(bx + jx, by + jy, 22, 0, 7); c.fill();
      c.fillStyle = this.fireTouch !== null ? '#bc7351' : '#6a4137'; c.strokeStyle = '#f2b48a';
      c.beginPath(); c.arc(861, 482, 50, 0, 7); c.fill(); c.stroke();
      this.text('开火', 861, 482, 17, '#fff4e6', 'center', '700');
      c.fillStyle = '#31535a'; c.strokeStyle = '#91c5b8';
      c.beginPath(); c.arc(756, 482, 39, 0, 7); c.fill(); c.stroke();
      this.text('放墙', 756, 482, 13, '#ecf6eb', 'center', '700');
      c.globalAlpha = 1;
    }

    frame(time) {
      const dt = this.last ? Math.min((time - this.last) / 1000, 0.05) : 0;
      this.last = time;
      this.update(dt);
      this.draw();
    }
  }

  class Game extends CanvasGame {
    constructor(canvas) {
      super(canvas);
      this.staticBlocks = new Set(CRATES.map(p => key(p[0], p[1])));
      this.state = 'menu';
      this.reset();
    }

    worldPoint(x, y, height = 0) {
      return unproject(x - this.sceneOffset.x, y - this.sceneOffset.y, height);
    }

    wallCellAt(x, y) {
      const p = this.worldPoint(x, y);
      return cellAt(p.x, p.y);
    }

    reset() {
      this.player = { x: 500, y: 390, hp: 3, invuln: 0, angle: -Math.PI / 2 };
      this.coreHp = 10;
      this.score = 0;
      this.coins = 8;
      this.weapon = 0;
      this.maxUnlocked = 0;
      this.wave = 0;
      this.coreLevel = 0;
      this.guards = [];
      this.scavengers = 0;
      this.enemies = [];
      this.bullets = [];
      this.particles = [];
      this.popups = [];
      this.walls = new Map();
      this.spawnLeft = 0;
      this.spawnTimer = 0;
      this.phase = 'fight';
      this.phaseTimer = 0;
      this.fireTimer = 0;
      this.shake = 0;
      this.sceneOffset = { x: 0, y: 0 };
      this.flash = 0;
      this.message = '';
      this.messageTimer = 0;
      this.rebuildPaths();
    }

    start() {
      this.reset();
      this.state = 'playing';
      this.startWave();
    }

    startWave() {
      this.wave++;
      this.phase = 'fight';
      this.spawnLeft = COUNTS[this.wave - 1];
      this.spawnTimer = 0.6;
      this.message = '第 ' + this.wave + ' 波来袭';
      this.messageTimer = 2.4;
    }

    blocked(x, y) {
      return x < 0 || y < 0 || x >= COLS || y >= ROWS ||
        this.staticBlocks.has(key(x, y)) || this.walls.has(key(x, y));
    }

    rebuildPaths() {
      const distances = new Int16Array(COLS * ROWS);
      distances.fill(-1);
      const queue = [[CORE.x, CORE.y]];
      distances[key(CORE.x, CORE.y)] = 0;
      for (let i = 0; i < queue.length; i++) {
        const [x, y] = queue[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = key(nx, ny);
          if (!this.blocked(nx, ny) && distances[k] === -1) {
            distances[k] = distances[key(x, y)] + 1;
            queue.push([nx, ny]);
          }
        }
      }
      this.paths = distances;
    }

    canWall(gx, gy) {
      if (this.coins < WALL_COST || this.walls.size >= 6 || this.blocked(gx, gy) || gx === CORE.x && gy === CORE.y) return false;
      const p = center(gx, gy);
      if (dist(p, this.player) > 165 || overlapsCell(this.player.x, this.player.y, PLAYER_RADIUS, gx, gy)) return false;
      if (SPAWNS.some(s => s[0] === gx && s[1] === gy)) return false;
      if (this.enemies.some(e => dist(e, p) < 25)) return false;
      if (GUARD_SPOTS.some(g => dist(g, p) < 28)) return false;
      this.walls.set(key(gx, gy), { x: gx, y: gy, hp: 4 });
      this.rebuildPaths();
      const reachable = SPAWNS.every(s => this.paths[key(s[0], s[1])] >= 0);
      this.walls.delete(key(gx, gy));
      this.rebuildPaths();
      return reachable;
    }

    placeWall(gx, gy) {
      if (!this.canWall(gx, gy)) {
        this.message = overlapsCell(this.player.x, this.player.y, PLAYER_RADIUS, gx, gy)
          ? '离路障太近，退一步再放' : '这里不能放置路障';
        this.messageTimer = 1.3;
        return;
      }
      this.walls.set(key(gx, gy), { x: gx, y: gy, hp: 4 });
      this.coins -= WALL_COST;
      this.rebuildPaths();
      this.burst(center(gx, gy), '#d2a473', 10);
    }

    upgradeCost() { return 12 + this.coreLevel * 4; }

    purchase(kind) {
      if (kind === 'guard') {
        if (this.guards.length >= 3) return this.notice('守卫已满');
        if (this.coins < GUARD_COST) return this.notice('金币不足');
        this.coins -= GUARD_COST;
        const spot = GUARD_SPOTS[this.guards.length];
        this.guards.push({ x: spot.x, y: spot.y, cooldown: 0.2 });
        this.notice('招募守卫：自动射击');
      } else if (kind === 'scavenger') {
        if (this.scavengers >= 2) return this.notice('拾荒者已满');
        if (this.coins < SCAVENGER_COST) return this.notice('金币不足');
        this.coins -= SCAVENGER_COST;
        this.scavengers++;
        this.notice('招募拾荒者：每波获得金币');
      } else if (kind === 'core') {
        if (this.coreLevel >= 2) return this.notice('发电机已升满');
        const cost = this.upgradeCost();
        if (this.coins < cost) return this.notice('金币不足');
        this.coins -= cost;
        this.coreLevel++;
        this.coreHp = Math.min(this.maxCoreHp(), this.coreHp + 4);
        this.notice('发电机升级：耐久 +4');
        this.burst(center(CORE.x, CORE.y), '#a8f3d4', 18);
      }
    }

    maxCoreHp() { return 10 + this.coreLevel * 4; }
    placeAhead() {
      const nearest = this.nearestEnemy();
      const angle = nearest ? Math.atan2(nearest.y - this.player.y, nearest.x - this.player.x) : this.player.angle;
      const offsets = [0, -0.5, 0.5, -1, 1];
      for (const offset of offsets) {
        const c = cellAt(this.player.x + Math.cos(angle + offset) * 82, this.player.y + Math.sin(angle + offset) * 82);
        if (this.canWall(c.x, c.y)) { this.placeWall(c.x, c.y); return; }
      }
      this.message = '附近没有可放墙的格子';
      this.messageTimer = 1.3;
    }

    nearestEnemy() {
      let best = null, distance = Infinity;
      for (const enemy of this.enemies) {
        const d = dist(enemy, this.player);
        if (d < distance) { best = enemy; distance = d; }
      }
      return best;
    }

    changeWeapon(index) {
      if (index < 0 || index > 2) return;
      if (this.score >= WEAPONS[index].unlock) {
        this.weapon = index;
        this.message = '装备：' + WEAPONS[index].name;
        this.messageTimer = 1.2;
      } else {
        this.message = '需要 ' + WEAPONS[index].unlock + ' 分';
        this.messageTimer = 1.2;
      }
    }

    pointerDown(x, y, id, touch, button) {
      if (touch) this.touchMode = true;
      else this.pointer.hover = true;
      if (this.state !== 'playing') { this.start(); return; }
      if (y < 76 && x >= WEAPON_X) {
        const i = Math.floor((x - WEAPON_X) / WEAPON_STEP);
        if (i < WEAPONS.length && x - WEAPON_X - i * WEAPON_STEP < WEAPON_WIDTH && y >= 28 && y <= 69) this.changeWeapon(i);
        return;
      }
      if (y > 520 && x >= 480 && x < 708) {
        const i = Math.floor((x - 480) / 76);
        this.purchase(['guard', 'scavenger', 'core'][i]);
        return;
      }
      if (touch) {
        if (x < 350 && y > 350 && this.joy === null) {
          this.joy = { id, baseX: x, baseY: y, x, y };
          return;
        }
        if (x > 708 && y > 410 && x < 802) { this.placeAhead(); return; }
        if (x > 800 && y > 395) { this.fireTouch = id; return; }
        this.pointer.x = x; this.pointer.y = y; this.pointer.used = true;
      } else {
        this.pointer.x = x; this.pointer.y = y; this.pointer.used = true;
        if (button === 2) {
          const c = this.wallCellAt(x, y);
          this.placeWall(c.x, c.y);
        } else {
          this.pointer.down = true;
        }
      }
    }

    keyDown(code) {
      this.keys.add(code);
      if ((code === 'Enter' || code === 'Space') && this.state !== 'playing') this.start();
      if (this.state === 'playing') {
        if (code === 'Digit1') this.changeWeapon(0);
        if (code === 'Digit2') this.changeWeapon(1);
        if (code === 'Digit3') this.changeWeapon(2);
        if (code === 'KeyE') this.placeAhead();
        if (code === 'KeyQ') this.purchase('guard');
        if (code === 'KeyF') this.purchase('scavenger');
        if (code === 'KeyR') this.purchase('core');
      }
    }
    keyUp(code) { this.keys.delete(code); }

    openAt(x, y, radius) {
      const c = cellAt(x, y);
      for (let gy = c.y - 1; gy <= c.y + 1; gy++) {
        for (let gx = c.x - 1; gx <= c.x + 1; gx++) {
          if (this.blocked(gx, gy) && overlapsCell(x, y, radius, gx, gy)) return false;
        }
      }
      return true;
    }

    movePlayer(dx, dy) {
      const p = this.player;
      const nx = clamp(p.x + dx, X0 + PLAYER_RADIUS, X0 + COLS * SIZE - PLAYER_RADIUS);
      if (this.openAt(nx, p.y, PLAYER_RADIUS)) p.x = nx;
      const ny = clamp(p.y + dy, Y0 + PLAYER_RADIUS, Y0 + ROWS * SIZE - PLAYER_RADIUS);
      if (this.openAt(p.x, ny, PLAYER_RADIUS)) p.y = ny;
    }

    spawnEnemy() {
      const s = SPAWNS[Math.floor(Math.random() * SPAWNS.length)];
      const p = center(s[0], s[1]);
      const heavy = this.wave >= 3 && Math.random() < 0.13 + this.wave * 0.045;
      this.enemies.push({ x: p.x, y: p.y, gx: s[0], gy: s[1], target: null, hp: heavy ? 5 : 2,
        maxHp: heavy ? 5 : 2, speed: heavy ? 37 : rnd(54, 68) + this.wave * 2,
        attackTimer: 0, heavy, stride: rnd(0, 6.28) });
    }

    shoot() {
      const gun = WEAPONS[this.weapon], p = this.player;
      this.fireTimer = gun.cooldown;
      this.shake = Math.max(this.shake, gun.pellets > 1 ? 3 : 1);
      for (let i = 0; i < gun.pellets; i++) {
        const angle = p.angle + (gun.pellets > 1 ? ((i / (gun.pellets - 1)) - 0.5) * gun.spread * 2 : 0) + rnd(-gun.spread * 0.25, gun.spread * 0.25);
        this.bullets.push({ x: p.x + Math.cos(angle) * 22, y: p.y + Math.sin(angle) * 22,
          vx: Math.cos(angle) * gun.speed, vy: Math.sin(angle) * gun.speed, life: gun.pellets > 1 ? 0.42 : 0.9,
          damage: gun.damage, color: gun.color });
      }
      this.burst({ x: p.x + Math.cos(p.angle) * 25, y: p.y + Math.sin(p.angle) * 25 }, gun.color, 3, SHOT_HEIGHT);
    }

    burst(p, color, count, height = 0) {
      for (let i = 0; i < count; i++) {
        const a = rnd(0, 6.283), v = rnd(25, 120);
        this.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: rnd(0.2, 0.55), max: 0.55, color, size: rnd(2, 5), height });
      }
    }

    update(dt) {
      this.clock += dt;
      this.shake = Math.max(0, this.shake - dt * 16);
      this.sceneOffset.x = Math.sin(this.clock * 105) * this.shake * 0.6;
      this.sceneOffset.y = Math.cos(this.clock * 83) * this.shake * 0.48;
      this.flash = Math.max(0, this.flash - dt * 2.5);
      this.messageTimer = Math.max(0, this.messageTimer - dt);
      if (this.state !== 'playing') return;
      const p = this.player;
      p.invuln = Math.max(0, p.invuln - dt);
      this.fireTimer = Math.max(0, this.fireTimer - dt);
      let mx = 0, my = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx--;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx++;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my--;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my++;
      if (this.joy) {
        mx += clamp((this.joy.x - this.joy.baseX) / 42, -1, 1);
        my += clamp((this.joy.y - this.joy.baseY) / 42, -1, 1);
      }
      const mag = Math.hypot(mx, my);
      p.walking = false;
      if (mag > 0.08) {
        const screen = project(p.x, p.y);
        const direction = unproject(screen.x + mx, screen.y + my);
        const step = Math.min(mag, 1) * 180 * dt / dist(direction, p);
        const target = unproject(screen.x + mx * step, screen.y + my * step);
        const oldX = p.x, oldY = p.y;
        this.movePlayer(target.x - oldX, target.y - oldY);
        const traveled = Math.hypot(p.x - oldX, p.y - oldY);
        p.walking = traveled > 0;
        p.stride = (p.stride || 0) + traveled * 0.15;
      }
      const nearest = this.nearestEnemy();
      if (this.touchMode && nearest) p.angle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      else if (this.pointer.used) {
        const aim = this.worldPoint(this.pointer.x, this.pointer.y, SHOT_HEIGHT);
        p.angle = Math.atan2(aim.y - p.y, aim.x - p.x);
      }
      else if (nearest) p.angle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      if ((this.pointer.down || this.fireTouch !== null || this.keys.has('Space')) && this.fireTimer <= 0) this.shoot();

      for (const guard of this.guards) {
        guard.cooldown -= dt;
        if (guard.cooldown <= 0) {
          let target = null, nearest = 245;
          for (const enemy of this.enemies) {
            const d = dist(guard, enemy);
            if (d < nearest) { nearest = d; target = enemy; }
          }
          if (target) {
            const angle = Math.atan2(target.y - guard.y, target.x - guard.x);
            guard.angle = angle;
            this.bullets.push({ x: guard.x + Math.cos(angle) * 16, y: guard.y + Math.sin(angle) * 16,
              vx: Math.cos(angle) * 580, vy: Math.sin(angle) * 580,
              life: 0.55, damage: 1, color: '#8ed2e2' });
            guard.cooldown = 1.15;
          }
        }
      }

      if (this.phase === 'fight') {
        this.spawnTimer -= dt;
        if (this.spawnLeft > 0 && this.spawnTimer <= 0) {
          this.spawnEnemy();
          this.spawnLeft--;
          this.spawnTimer = Math.max(0.42, 0.94 - this.wave * 0.1);
        }
      } else {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) this.startWave();
      }

      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || b.x < X0 || b.x > X0 + COLS * SIZE || b.y < Y0 || b.y > Y0 + ROWS * SIZE || this.blocked(cellAt(b.x, b.y).x, cellAt(b.x, b.y).y)) {
          this.bullets.splice(i, 1); continue;
        }
        let hit = false;
        for (const e of this.enemies) {
          if (Math.hypot(b.x - e.x, b.y - e.y) < (e.heavy ? 21 : 15)) {
            e.hp -= b.damage;
            this.burst(b, e.heavy ? '#d4a269' : '#89c287', 4, SHOT_HEIGHT);
            hit = true; break;
          }
        }
        if (hit) this.bullets.splice(i, 1);
      }

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.hp <= 0) {
          const gained = e.heavy ? 35 : 20;
          this.score += gained;
          const payout = e.heavy ? 4 : 2;
          this.coins += payout;
          this.popups.push({ x: e.x, y: e.y, text: '+' + gained + '分  +' + payout + '金币', life: 0.8 });
          this.burst(e, e.heavy ? '#caa06c' : '#80bb87', 12);
          this.enemies.splice(i, 1);
          const next = this.maxUnlocked + 1;
          if (next < WEAPONS.length && this.score >= WEAPONS[next].unlock) {
            this.maxUnlocked = next;
            this.weapon = next;
            this.message = '已解锁 ' + WEAPONS[next].name + '！';
            this.messageTimer = 2.2;
          }
          continue;
        }
        e.attackTimer -= dt;
        e.walking = false;
        const core = center(CORE.x, CORE.y);
        if (dist(e, core) < 28) {
          if (e.attackTimer <= 0) {
            this.coreHp--;
            e.attackTimer = e.heavy ? 1.2 : 1.8;
            this.flash = 0.3; this.shake = 6;
            this.burst(core, '#fa796c', 8);
          }
        } else {
          if (!e.target || this.blocked(e.target[0], e.target[1])) {
            const current = cellAt(e.x, e.y);
            const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
              .map(d => [current.x + d[0], current.y + d[1]])
              .filter(c => !this.blocked(c[0], c[1]) && this.paths[key(c[0], c[1])] >= 0)
              .sort((a, b) => this.paths[key(a[0], a[1])] - this.paths[key(b[0], b[1])]);
            if (options.length) e.target = options[0];
          }
          if (e.target) {
            const target = center(e.target[0], e.target[1]);
            const d = dist(e, target), step = e.speed * dt;
            e.walking = step > 0 && d > 0;
            e.stride = (e.stride || 0) + Math.min(step, d) * 0.15;
            if (d <= step + 1) {
              e.x = target.x; e.y = target.y; e.gx = e.target[0]; e.gy = e.target[1]; e.target = null;
            } else {
              e.x += (target.x - e.x) / d * step; e.y += (target.y - e.y) / d * step;
            }
          }
        }
        if (dist(e, p) < (e.heavy ? 26 : 21) && p.invuln <= 0) {
          p.hp--; p.invuln = 1.2; this.flash = 0.55; this.shake = 7;
          this.burst(p, '#f29c89', 10);
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const f = this.particles[i]; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.94; f.vy *= 0.94; f.life -= dt;
        if (f.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const f = this.popups[i]; f.life -= dt;
        if (f.life <= 0) this.popups.splice(i, 1);
      }

      if (p.hp <= 0 || this.coreHp <= 0) { this.state = 'lost'; this.pointer.down = false; this.fireTouch = null; }
      else if (this.phase === 'fight' && this.spawnLeft === 0 && this.enemies.length === 0) {
        if (this.wave >= COUNTS.length) { this.state = 'won'; this.pointer.down = false; this.fireTouch = null; }
        else {
          this.phase = 'break'; this.phaseTimer = 8;
          const income = this.scavengers * 5;
          this.coins += income;
          this.message = income ? '守住了！拾荒者带回 ' + income + ' 金币' : '守住了！准备下一波';
          this.messageTimer = 2.4;
        }
      }
    }

    drawHud() {
      const c = this.ctx;
      this.roundRect(45, 16, 870, 65, 11, '#101d25ee', '#45616c');
      this.text('长夜归途', 63, 37, 19, '#f3e9d4', 'left', '800');
      this.text('波次  ' + this.wave + '/5', 63, 65, 12, '#9fc0c0');
      this.text('玩家', 220, 35, 11, '#9fb5b9');
      for (let i = 0; i < 3; i++) this.text(i < this.player.hp ? '♥' : '♡', 224 + i * 22, 58, 22, i < this.player.hp ? '#f28b7d' : '#52636b');
      this.text('发电机', 310, 35, 11, '#9fb5b9');
      this.roundRect(310, 53, 125, 10, 5, '#35474d');
      this.roundRect(310, 53, 125 * Math.max(0, this.coreHp) / this.maxCoreHp(), 10, 5, this.coreHp > 3 ? '#7fd0bc' : '#f18d73');
      this.text('得分 ' + this.score, 470, 48, 17, '#f4dc9a', 'left', '700');
      WEAPONS.forEach((w, i) => {
        const x = WEAPON_X + i * WEAPON_STEP;
        const mid = x + WEAPON_WIDTH / 2;
        const unlocked = this.score >= w.unlock;
        this.roundRect(x, 28, WEAPON_WIDTH, 41, 7, this.weapon === i ? '#476c72' : '#20323c', this.weapon === i ? '#bce5d1' : '#50646b');
        this.text((i + 1) + '  ' + w.name, mid, 43, 12, unlocked ? '#f2ecdf' : '#82949b', 'center');
        this.text(unlocked ? (this.weapon === i ? '装备中' : '可切换') : w.unlock + '分解锁', mid, 60, 9, unlocked ? '#a7dfc6' : '#7e9298', 'center', '500');
      });
      this.roundRect(43, 523, 325, 50, 9, '#101d25cc', '#405963');
      this.text('▣  建墙 ' + WALL_COST + ' 金币  ' + this.walls.size + '/6', 60, 548, 14, '#e6bd8e');
      this.text(this.phase === 'break' ? '下一波 ' + Math.ceil(this.phaseTimer) + 's' : '敌人 ' + (this.enemies.length + this.spawnLeft), 258, 548, 12, '#b2c8c9');
      this.roundRect(379, 523, 336, 50, 9, '#101d25e8', '#405963');
      this.text('金币', 392, 538, 10, '#a5bec2');
      this.text(String(this.coins), 392, 558, 20, '#f8d88a', 'left', '800');
      const shops = [
        { label: '守卫', note: GUARD_COST + '金 ' + this.guards.length + '/3', cost: GUARD_COST, full: this.guards.length >= 3 },
        { label: '拾荒者', note: SCAVENGER_COST + '金 ' + this.scavengers + '/2', cost: SCAVENGER_COST, full: this.scavengers >= 2 },
        { label: '升级', note: this.coreLevel >= 2 ? '已满级' : this.upgradeCost() + '金 Lv' + (this.coreLevel + 1), cost: this.upgradeCost(), full: this.coreLevel >= 2 }
      ];
      shops.forEach((shop, i) => {
        const x = 480 + i * 76, ready = !shop.full && this.coins >= shop.cost;
        this.roundRect(x, 529, 70, 38, 6, ready ? '#476d69' : '#293b42', ready ? '#9fd5b8' : '#536b71');
        this.text(shop.label, x + 35, 541, 12, ready ? '#f3f3df' : '#a6b7b6', 'center');
        this.text(shop.note, x + 35, 558, 9, ready ? '#c5dfbd' : '#849ca0', 'center', '500');
      });
      if (this.messageTimer > 0) {
        this.roundRect(346, 96, 268, 40, 9, '#142630dc', '#8ab9b3');
        this.text(this.message, 480, 116, 17, '#e9efe2', 'center');
      }
    }

    drawOverlay() {
      const c = this.ctx;
      const shade = c.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, '#09151de8');
      shade.addColorStop(0.5, '#09151d44');
      shade.addColorStop(1, '#09151df2');
      c.fillStyle = shade; c.fillRect(0, 0, W, H);
      if (this.state === 'menu') {
        this.roundRect(271, 164, 418, 245, 14, '#11232aee', '#799390');
        this.text('长夜归途', 480, 230, 58, '#f6edda', 'center', '800');
        this.text('抵御 5 波僵尸，守住发电机', 480, 285, 18, '#bdd4d1', 'center', '500');
        this.roundRect(372, 324, 216, 54, 8, '#db9c70', '#f5d1a3');
        this.text('开始防守', 480, 351, 20, '#222c30', 'center', '800');
        this.text('移动 WASD / 左摇杆   ·   射击 左键 / 开火   ·   放墙 右键 / 放墙', 480, 460, 14, '#bdd4d1', 'center', '500');
      } else {
        this.roundRect(271, 164, 418, 254, 14, '#11232aee', '#799390');
        this.text(this.state === 'won' ? '防线守住了' : '防线失守', 480, 210, 50, this.state === 'won' ? '#a8e7cf' : '#f6a08d', 'center', '800');
        this.text('到达第 ' + this.wave + ' 波  ·  得分 ' + this.score, 480, 275, 20, '#e7e3d4', 'center');
        this.roundRect(362, 334, 236, 58, 12, '#c28261', '#f5d1a3');
        this.text('再来一局', 480, 363, 20, '#fff6e7', 'center', '700');
      }
    }

    draw() {
      const c = this.ctx, v = this.view;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#101b23'; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
      c.setTransform(v.scale, 0, 0, v.scale, v.ox, v.oy);
      drawScene(this, MAP, WEAPONS[this.weapon].color);
      this.drawHud();
      if (this.touchMode && this.state === 'playing') this.drawTouch();
      if (this.flash > 0) { c.fillStyle = 'rgba(235,99,78,' + this.flash * 0.2 + ')'; c.fillRect(0, 0, W, H); }
      if (this.state !== 'playing') this.drawOverlay();
    }

  }

  root.LastStand = { Game, CanvasGame };
})(globalThis);
