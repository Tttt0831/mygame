(function (root) {
  'use strict';

  const SIZE = 40, COLS = 100, ROWS = 50, REALM_ROWS = 100;
  const WIDTH = COLS * SIZE;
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

  function region(rows = REALM_ROWS) {
    const campRow = Math.floor(rows / 2);
    const campCell = index(50, campRow);
    const regions = [[15, 6], [57, -17], [88, -4]];
    const [relicX, relicY] = regions[Math.floor(Math.random() * regions.length)];
    const jitter = () => Math.floor(Math.random() * 5) - 2;
    const relicCell = index(relicX + jitter(), campRow + relicY + jitter());
    const occupied = new Set([campCell, relicCell]);
    const ruins = new Set();
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < COLS - 2; x++) {
        const i = index(x, y);
        if (Math.abs(x - 50) + Math.abs(y - campRow) < 10 || occupied.has(i)) continue;
        if (Math.random() < 0.026) ruins.add(i);
      }
    }
    return {
      rows, occupied, ruins, nestCells: new Set(), nests: [], refugees: [], altar: null,
      camp: { ...center(campCell), cell: campCell },
      materials: [{ ...center(relicCell), cell: relicCell, taken: false }]
    };
  }

  function overlaps(point, radius, i) {
    const p = center(i), half = SIZE / 2;
    const x = clamp(point.x, p.x - half, p.x + half);
    const y = clamp(point.y, p.y - half, p.y + half);
    return Math.hypot(point.x - x, point.y - y) < radius;
  }

  class Navigation {
    constructor(ruins, walls, nestCells, rows = REALM_ROWS) {
      this.ruins = ruins;
      this.walls = walls;
      this.nestCells = nestCells;
      this.cache = new Map();
      this.rows = rows;
      this.length = COLS * rows;
      this.queue = new Int16Array(this.length);
      this.version = 0;
      this.gatesClosed = false;
    }

    invalidate() {
      this.cache.clear();
      this.version++;
    }

    terrain(i) { return i < 0 || i >= this.length || this.ruins.has(i) || this.nestCells.has(i); }

    blocked(i, friendly = false) {
      const wall = this.walls.get(i);
      return this.terrain(i) || !!wall && (!wall.gate || (this.gatesClosed && !friendly));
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

    nearestOpen(point, radius, friendly = false) {
      const col = clamp(Math.floor(point.x / SIZE), 0, COLS - 1);
      const row = clamp(Math.floor(point.y / SIZE), 0, this.rows - 1);
      let best = null, closestDistance = Infinity;
      for (let y = Math.max(0, row - 4); y <= Math.min(this.rows - 1, row + 4); y++) {
        for (let x = Math.max(0, col - 4); x <= Math.min(COLS - 1, col + 4); x++) {
          if (this.blocked(index(x, y), friendly)) continue;
          const candidate = {
            x: clamp(point.x, x * SIZE + radius, (x + 1) * SIZE - radius),
            y: clamp(point.y, y * SIZE + radius, (y + 1) * SIZE - radius)
          };
          const d = distance(point, candidate);
          if (d < closestDistance && this.open(candidate.x, candidate.y, radius, friendly)) {
            best = candidate;
            closestDistance = d;
          }
        }
      }
      return best;
    }

    field(goal, throughWalls, friendly = false) {
      const key = goal + this.length * (throughWalls ? 1 : friendly && this.gatesClosed ? 2 : 0);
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
        const detour = siege === 'flank' ? 14 : siege === 'breach' ? 4 : 7;
        if (openRoute[from] < 0 || openRoute[from] > shortRoute[from] + detour) route = shortRoute;
      }
      if (route[from] <= 0) return -1;
      const options = neighbors[from].filter(i => route[i] === route[from] - 1);
      if (siege && route !== openRoute) {
        const wallStrength = i => {
          if (!this.blocked(i)) return 0;
          const wall = this.walls.get(i);
          return (this.walls.get(wall?.gateId) || wall)?.hp ?? Infinity;
        };
        options.sort((a, b) => wallStrength(a) - wallStrength(b));
      }
      return options[0] ?? -1;
    }
  }

  class Exploration {
    constructor(rows = REALM_ROWS) {
      this.rows = rows;
      this.tiles = new Uint8Array(COLS * rows);
      this.count = 0;
      this.origin = -1;
      this.radius = 7;
      this.lastRadius = this.radius;
      this.cachedRuns = [];
      this.cachedCount = -1;
    }

    reveal(point) {
      const origin = cell(point.x, point.y);
      if (origin < 0 || origin >= this.tiles.length || (origin === this.origin && this.radius === this.lastRadius)) return;
      this.origin = origin;
      this.lastRadius = this.radius;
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

    revealedRuns() {
      if (this.cachedCount === this.count) return this.cachedRuns;
      const runs = [];
      for (let row = 0; row < this.rows; row++) {
        for (const [start, end] of this.spans(row, 0, COLS, 1)) runs.push([row, start, end]);
      }
      this.cachedCount = this.count;
      this.cachedRuns = runs;
      return runs;
    }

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

  root.LastStandMap = { SIZE, COLS, ROWS, REALM_ROWS, WIDTH, clamp, distance, index, center, cell, region, overlaps, Navigation, Exploration };
})(globalThis);
