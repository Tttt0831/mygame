(function (root) {
  'use strict';

  const SIZE = 40, COLS = 100, ROWS = 50, REALM_ROWS = 100;
  const WIDTH = COLS * SIZE, HEIGHT = ROWS * SIZE;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const index = (x, y) => y * COLS + x;
  const center = i => ({ x: (i % COLS + 0.5) * SIZE, y: (Math.floor(i / COLS) + 0.5) * SIZE });
  const cell = (x, y) => x >= 0 && y >= 0 && x < WIDTH && y < REALM_ROWS * SIZE
    ? index(Math.floor(x / SIZE), Math.floor(y / SIZE)) : -1;
  const neighbors = Array.from({ length: COLS * REALM_ROWS }, (_, i) => {
    const x = i % COLS, y = Math.floor(i / COLS), cells = [];
    if (x > 0) cells.push(i - 1);
    if (x < COLS - 1) cells.push(i + 1);
    if (y > 0) cells.push(i - COLS);
    if (y < REALM_ROWS - 1) cells.push(i + COLS);
    return cells;
  });

  function region(rows = ROWS) {
    const occupied = new Set();
    const offsetY = (rows - ROWS) / 2;
    function site(x, y, properties = {}) {
      const i = index(x, y + offsetY);
      occupied.add(i);
      return { ...center(i), cell: i, ...properties };
    }
    function jitter() { return Math.floor(Math.random() * 5) - 2; }
    const camp = site(50, 25);
    const resources = [
      site(56, 20, { role: 'archer' }), site(42, 26, { role: 'archer' }),
      site(44, 19, { role: 'builder' }), site(57, 30, { role: 'builder' }),
      site(48, 29, { role: 'farmer' }), site(53, 28, { role: 'farmer' })
    ];
    const helipad = site(83 + jitter(), 36 + jitter());
    const refugees = [[40, 21], [60, 29], [49, 37], [28, 30], [73, 18]].map(([x, y]) =>
      site(x + jitter(), y + jitter(), { count: 3, replenish: 0 }));
    const nestCells = new Set();
    const nests = [[27, 15], [74, 12], [64, 39]].map(([x, y], id) => {
      const nest = site(x + jitter(), y + jitter(), { id: id + 1, hp: 16, maxHp: 16, repair: 0, spawn: 0 });
      nest.footprint = [nest.cell, ...neighbors[nest.cell]];
      for (const i of nest.footprint) { occupied.add(i); nestCells.add(i); }
      const entrances = [-COLS - 1, -COLS + 1, COLS - 1, COLS + 1].map(offset => nest.cell + offset);
      for (const i of entrances) occupied.add(i);
      nest.entrances = entrances.map(center);
      return nest;
    });
    const materials = [[15, 31, '发光剂'], [57, 8, '弹壳'], [88, 21, '引信']].map(([x, y, name]) =>
      site(x + jitter(), y + jitter(), { name, taken: false }));
    const ruins = new Set();
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < COLS - 2; x++) {
        const i = index(x, y);
        if (Math.abs(x - 50) + Math.abs(y - 25 - offsetY) < 10 || occupied.has(i)) continue;
        if (Math.random() < 0.026) ruins.add(i);
      }
    }
    return { rows, camp, helipad, refugees, nests, materials, resources, occupied, ruins, nestCells };
  }

  function overlaps(point, radius, i) {
    const p = center(i), half = SIZE / 2;
    const x = clamp(point.x, p.x - half, p.x + half);
    const y = clamp(point.y, p.y - half, p.y + half);
    return Math.hypot(point.x - x, point.y - y) < radius;
  }

  class Navigation {
    constructor(ruins, walls, nestCells, rows = ROWS) {
      this.ruins = ruins;
      this.walls = walls;
      this.nestCells = nestCells;
      this.cache = new Map();
      this.rows = rows;
      this.length = COLS * rows;
      this.queue = new Int16Array(this.length);
      this.version = 0;
    }

    invalidate() {
      this.cache.clear();
      this.version++;
    }

    terrain(i) { return i < 0 || i >= this.length || this.ruins.has(i) || this.nestCells.has(i); }

    blocked(i, friendly = false) {
      const wall = this.walls.get(i);
      return this.terrain(i) || !!wall && !(friendly && wall.gate);
    }

    open(x, y, radius, friendly = false) {
      if (x < radius || y < radius || x > WIDTH - radius || y > this.rows * SIZE - radius) return false;
      for (let cy = Math.floor((y - radius) / SIZE); cy <= Math.min(this.rows - 1, Math.floor((y + radius) / SIZE)); cy++) {
        for (let cx = Math.floor((x - radius) / SIZE); cx <= Math.min(COLS - 1, Math.floor((x + radius) / SIZE)); cx++) {
          if (this.blocked(index(cx, cy), friendly) && overlaps({ x, y }, radius, index(cx, cy))) return false;
        }
      }
      return true;
    }

    field(goal, throughWalls, friendly = false) {
      const key = goal + this.length * (throughWalls ? 1 : friendly ? 2 : 0);
      const cached = this.cache.get(key);
      if (cached) return cached;
      const field = new Int16Array(this.length).fill(-1);
      let head = 0, tail = 1;
      this.queue[0] = goal;
      field[goal] = 0;
      while (head < tail) {
        const i = this.queue[head++];
        for (const next of neighbors[i]) {
          if (field[next] >= 0 || (throughWalls ? this.terrain(next) : this.blocked(next, friendly))) continue;
          field[next] = field[i] + 1;
          this.queue[tail++] = next;
        }
      }
      if (this.cache.size >= 36) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(key, field);
      return field;
    }

    next(from, goal, siege, friendly = false) {
      if (from < 0 || from >= this.length || (siege ? this.terrain(goal) : this.blocked(goal, friendly))) return -1;
      const openRoute = this.field(goal, false, friendly);
      let route = openRoute;
      if (siege) {
        const shortRoute = this.field(goal, true);
        if (openRoute[from] < 0 || openRoute[from] > shortRoute[from] + 4) route = shortRoute;
      }
      if (route[from] <= 0) return -1;
      return neighbors[from].find(i => route[i] === route[from] - 1) ?? -1;
    }
  }

  class Exploration {
    constructor(rows = ROWS) {
      this.rows = rows;
      this.tiles = new Uint8Array(COLS * rows);
      this.count = 0;
      this.origin = -1;
      this.radius = 7;
    }

    reveal(point) {
      const origin = cell(point.x, point.y);
      if (origin < 0 || origin >= this.tiles.length || origin === this.origin) return;
      this.origin = origin;
      const x = origin % COLS, y = Math.floor(origin / COLS), radius = this.radius;
      for (let row = Math.max(0, y - radius); row <= Math.min(this.rows - 1, y + radius); row++) {
        for (let col = Math.max(0, x - radius); col <= Math.min(COLS - 1, x + radius); col++) {
          const i = index(col, row);
          if ((col - x) ** 2 + (row - y) ** 2 <= radius ** 2 && !this.tiles[i]) {
            this.tiles[i] = 1;
            this.count++;
          }
        }
      }
    }

    has(point) { return this.tiles[cell(point.x, point.y)] === 1; }

    *spans(row, start, end, discovered) {
      const offset = index(0, row);
      let first = start;
      while (first < end) {
        if (this.tiles[offset + first] !== discovered) { first++; continue; }
        let last = first + 1;
        while (last < end && this.tiles[offset + last] === discovered) last++;
        yield [first, last];
        first = last;
      }
    }
  }

  root.LastStandMap = { SIZE, COLS, ROWS, REALM_ROWS, WIDTH, HEIGHT, clamp, distance, index, center, cell, region, overlaps, Navigation, Exploration };
})(globalThis);
