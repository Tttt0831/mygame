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

  // Corner layout: an irregular patch of land inside a 100 x 60 grid. Two L-shaped borders meet
  // around it: mountains along the west and south behind the camp's corner, and an L-shaped
  // coastline along the north and east, with open sea behind the cave's far corner. The camp
  // sits in the south-west corner with a sheltered pocket for farms; the main cave holds the far
  // north-east corner by the sea and wild spore nests the other two corners.
  // `cliffs` holds every impassable tile (mountains and sea); `sea` marks the water among them.
  // `span` is the column range the camera and map show: the sea past it is never scrolled to.
  // Coordinates below are for a south-west camp; half the maps are mirrored.
  const CORNER_ROWS = 60;
  // the two side corners each hold a small lair with a stage-2 spore nest on its inland side (2026-12-11)
  const CORNER = { camp: [12, 46], cave: [57, 11], lairs: [[11, 11], [57, 49]], spores: [[15, 15], [53, 45]],
    relics: [[14, 23], [35, 28], [52, 37]] };

  function blob(set, cx, cy, r) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x >= 0 && y >= 0 && x < COLS && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) set.add(index(x, y));
    }
  }

  function cornerTerrain(rows) {
    const phase = Array.from({ length: 12 }, () => Math.random() * Math.PI * 2);
    const wave = (t, k) => Math.sin(t * 0.17 + phase[k]) * 2.2 + Math.sin(t * 0.43 + phase[k + 1]) * 1.1;
    const [cx, cy] = CORNER.camp;
    const wild = (x, y) => clamp((Math.hypot(x - cx, y - cy) - 10) / 10, 0, 1);  // calm cliff line around the camp pocket
    const cliffs = new Set(), sea = new Set();
    for (let y = 0; y < rows; y++) for (let x = 0; x < COLS; x++) {
      const k = wild(x, y);
      const left = 2.5 + Math.abs(wave(y, 0)) * k;
      const coast = 65 + wave(y, 2) * 1.4 + Math.sin(y * 0.11 + phase[4]) * 2.5;
      const top = 2.5 + Math.abs(wave(x, 5)) * 1.3;
      const bottom = rows - 4.5 - Math.abs(wave(x, 8)) * k;
      const i = index(x, y);
      // the north and east rims are coast; the west and south rims (behind the camp) are mountains
      if (x > coast || (y < top && x >= left)) { cliffs.add(i); sea.add(i); }
      else if (x < left || y > bottom) cliffs.add(i);
    }
    const far = (x, y, spots, gap) => spots.every(([sx, sy]) => Math.hypot(x - sx, y - sy) >= gap);
    const keep = [CORNER.camp, CORNER.cave, ...CORNER.lairs, ...CORNER.spores];
    // bays cutting in from the northern and eastern coast
    for (let n = 0, made = 0; n < 40 && made < 3; n++) {
      const north = Math.random() < 0.5;
      const x = north ? 18 + Math.random() * 30 : 64, y = north ? 3 : 18 + Math.random() * 22;
      if (!far(x, y, keep, 13)) continue;
      const bite = new Set();
      blob(bite, x, y, 3 + Math.random() * 2.5);
      for (const i of bite) { cliffs.add(i); sea.add(i); }
      made++;
    }
    // ridges: short rock spines in the open field that make choke points
    for (let n = 0, made = 0; n < 60 && made < 4; n++) {
      const x = 20 + Math.random() * 38, y = 12 + Math.random() * 34;
      if (!far(x, y, keep, 14) || !far(x, y, [CORNER.camp], 22)) continue;
      const angle = Math.random() * Math.PI, length = 3 + Math.random() * 4;
      for (let t = -length / 2; t <= length / 2; t += 0.8) blob(cliffs, x + Math.cos(angle) * t, y + Math.sin(angle) * t, 1.1 + Math.random() * 0.7);
      made++;
    }
    return { cliffs, sea };
  }

  // nearest spot to (x, y) whose surrounding square of radius r is land
  function landSpot(cliffs, x, y, r) {
    for (let d = 0; d <= 12; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      const px = x + dx, py = y + dy;
      let ok = px - r >= 1 && py - r >= 1 && px + r < COLS - 1;
      for (let j = -r; ok && j <= r; j++) for (let i = -r; ok && i <= r; i++) if (cliffs.has(index(px + i, py + j))) ok = false;
      if (ok) return [px, py];
    }
    return [x, y];
  }

  function cornerRegion(rows, pass) {
    for (let attempt = 0; ; attempt++) {
      const { cliffs, sea } = cornerTerrain(rows);
      if (pass) {
        // Parallel ridges leave a three-tile gap on the main approach.
        for (let x = 21; x <= 40; x++) {
          if (x >= 28 && x <= 30) continue;
          for (let y = 34; y <= 36; y++) cliffs.add(index(x, y));
        }
      }
      const camp = CORNER.camp;
      const cave = landSpot(cliffs, ...CORNER.cave, 3);
      const lairs = CORNER.lairs.map(([x, y]) => landSpot(cliffs, x, y, 2));
      const spores = CORNER.spores.map(([x, y]) => landSpot(cliffs, x, y, 1));
      const relics = CORNER.relics.map(([x, y]) => landSpot(cliffs, x, y, 1));
      // flood from the camp; land it cannot reach becomes mountain, or sea where it touches the sea
      const reach = new Uint8Array(COLS * rows), queue = [index(...camp)];
      reach[queue[0]] = 1;
      while (queue.length) {
        const i = queue.pop();
        for (const j of neighbors[i]) if (j < reach.length && !reach[j] && !cliffs.has(j)) { reach[j] = 1; queue.push(j); }
      }
      const targets = [[cave[0], cave[1] + 3], ...lairs.map(([x, y]) => [x, y + 2]), ...spores, ...relics];
      if (attempt < 12 && targets.some(([x, y]) => !reach[index(x, y)])) continue;
      for (let i = 0; i < reach.length; i++) {
        if (reach[i] || cliffs.has(i)) continue;
        cliffs.add(i);
        if (neighbors[i].some(j => sea.has(j))) sea.add(i);
      }
      const flip = Math.random() < 0.5;
      const at = ([x, y]) => index(flip ? COLS - 1 - x : x, y);
      const mirror = set => flip ? new Set([...set].map(i => index(COLS - 1 - i % COLS, Math.floor(i / COLS)))) : set;
      // show about ten columns of sea past the furthest land
      let last = 0;
      for (let i = 0; i < reach.length; i++) if (reach[i]) last = Math.max(last, i % COLS);
      const end = Math.min(COLS, last + 11);
      return { cliffs: mirror(cliffs), sea: mirror(sea), camp: at(camp), cave: at(cave), lairs: lairs.map(at), spores: spores.map(at), relics: relics.map(at),
        span: flip ? [COLS - end, COLS] : [0, end], facing: flip ? -Math.PI * 3 / 4 : -Math.PI / 4 };
    }
  }

  function region(rows = REALM_ROWS, layout = 'classic', pass = false) {
    const corner = layout === 'corner' ? cornerRegion(rows, pass) : null;
    const campCell = corner ? corner.camp : index(50, Math.floor(rows / 2));
    const campRow = Math.floor(campCell / COLS), campCol = campCell % COLS;
    const regions = [[15, 6], [57, -17], [88, -4]];
    const jitter = () => Math.floor(Math.random() * 5) - 2;
    const [relicX, relicY] = regions[Math.floor(Math.random() * regions.length)];
    const relicCell = corner ? corner.relics[Math.floor(Math.random() * corner.relics.length)]
      : index(relicX + jitter(), campRow + relicY + jitter());
    const occupied = new Set([campCell, relicCell]);
    const ruins = new Set();
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < COLS - 2; x++) {
        const i = index(x, y);
        if (Math.abs(x - campCol) + Math.abs(y - campRow) < 10 || occupied.has(i) || corner?.cliffs.has(i)) continue;
        if (Math.random() < 0.026) ruins.add(i);
      }
    }
    return {
      rows, occupied, ruins, nestCells: new Set(), nests: [], refugees: [], altar: null,
      ...(corner ? { layout: 'corner', cliffs: corner.cliffs, sea: corner.sea, span: corner.span, facing: corner.facing, cornerPlan: { cave: corner.cave, lairs: corner.lairs, spores: corner.spores } } : {}),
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
    constructor(ruins, walls, nestCells, rows = REALM_ROWS, cliffs = null) {
      this.ruins = ruins;
      this.cliffs = cliffs || new Set();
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

    terrain(i) { return i < 0 || i >= this.length || this.cliffs.has(i) || this.ruins.has(i) || this.nestCells.has(i); }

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
    // `solid` tiles (cliffs) are revealed like land but not counted toward the explored share
    constructor(rows = REALM_ROWS, solid = null) {
      this.rows = rows;
      this.tiles = new Uint8Array(COLS * rows);
      this.solid = solid || new Set();
      this.land = COLS * rows - this.solid.size;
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
            if (!this.solid.has(i)) this.count++;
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

  root.LastStandMap = { SIZE, COLS, ROWS, REALM_ROWS, CORNER_ROWS, WIDTH, clamp, distance, index, center, cell, region, overlaps, Navigation, Exploration };
})(globalThis);
