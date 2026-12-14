(function (root) {
  'use strict';
  const { COLS, SIZE, cell, center, distance } = root.LastStandMap;
  const { PLANS } = root.LongNightRules;
  const LIMIT = 48;
  const offsets = [1, -1, COLS, -COLS];
  const col = i => i % COLS, row = i => Math.floor(i / COLS);
  const tile = p => cell(p.x, p.y);
  const steps = (a, b) => Math.abs(col(a) - col(b)) + Math.abs(row(a) - row(b));
  const inside = (game, i) => i >= 0 && i < game.nav.length;
  const neighbour = (game, i, d) => inside(game, i + d) && steps(i, i + d) === 1;
  const isWall = w => w && !w.temporary;
  const building = job => job?.kind === 'gate' || job?.kind === 'wall';
  const plain = wall => isWall(wall) && !wall.gate && wall.gateId == null;

  // Both the live defense and the construction overlay flood from the fire.
  // Closed gates block attackers, while cliffs and the shore complete a ring for free.
  function enclosure(game, solid) {
    const queue = [game.camp.cell], seen = new Set(queue);
    const end = game.nav.length - COLS;
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head];
      if (i < COLS || i >= end || !col(i) || col(i) === COLS - 1) return { open: true };
      for (const d of offsets) {
        const next = i + d;
        if (seen.has(next) || solid.has(next) || game.nav.cliffs.has(next)) continue;
        queue.push(next);
        seen.add(next);
      }
    }
    for (const n of [...game.map.nests, ...game.satelliteNests]) {
      if (!seen.has(tile(n)) && !n.footprint?.some(i => seen.has(i))) continue;
      // Cliffs ring some regions on their own. If no wall cuts anything off
      // from the fire's side, the line is still open rather than a ring around the lair.
      const cuts = [...solid].some(i => offsets.some(d => seen.has(i + d)) &&
        offsets.some(d => neighbour(game, i, d) && !seen.has(i + d) && !solid.has(i + d) && !game.nav.cliffs.has(i + d)));
      return cuts ? { nest: true } : { open: true };
    }
    return { area: seen };
  }

  // Only call something a breach if plugging the short gaps would enclose the fire.
  function forecast(game, solid) {
    const result = enclosure(game, solid);
    if (!result.open) return result;
    const holes = new Set();
    for (const i of solid) for (const d of offsets) {
      const run = [];
      let j = i;
      while (run.length <= 3 && neighbour(game, j, d)) {
        j += d;
        if (solid.has(j) || game.nav.cliffs.has(j)) {
          for (const k of run) holes.add(k);
          break;
        }
        if (j === game.camp.cell || !game.exploration.tiles[j]) break;
        run.push(j);
      }
    }
    if (!holes.size) return result;
    const sealed = enclosure(game, new Set([...solid, ...holes]));
    if (!sealed.area) return result;
    result.gaps = [...holes].filter(i => offsets.some(d => sealed.area.has(i + d) &&
      !sealed.area.has(i - d) && !solid.has(i - d) && !game.nav.cliffs.has(i - d)));
    return result;
  }

  class Fortifications extends root.LongNightSettlement {
    // tiles on a straight segment between two tiles, stepping one row or column at a time so a
    // slanted wall is a closed staircase with no diagonal gaps
    linePath(from, to) {
      const c0 = from % COLS, r0 = Math.floor(from / COLS), c1 = to % COLS, r1 = Math.floor(to / COLS);
      const nx = Math.abs(c1 - c0), ny = Math.abs(r1 - r0), sx = Math.sign(c1 - c0), sy = Math.sign(r1 - r0);
      const tiles = [from];
      for (let c = c0, r = r0, ix = 0, iy = 0; ix < nx || iy < ny;) {
        if ((0.5 + ix) / nx < (0.5 + iy) / ny) { c += sx; ix++; } else { r += sy; iy++; }
        tiles.push(r * COLS + c);
      }
      return tiles;
    }


    updateDefense() {
      if (this.defenseVersion === this.nav.version) return;
      this.defenseVersion = this.nav.version;
      const built = new Set(), live = new Set();
      for (const [i, wall] of this.walls) {
        if (!wall.temporary) built.add(i);
        if (this.nav.blocked(i)) live.add(i);
      }
      const actual = enclosure(this, live);
      this.defenseArea = actual.area || new Set();
      const enclosed = live.size === built.size && [...built].every(i => live.has(i)) ? actual : enclosure(this, built);
      if (enclosed.area && this.fortClosed === false) this.notice('防区已形成 · 夜间营门自动关闭');
      this.fortClosed = !!enclosed.area;
    }

    previewDefense(line) {
      const solid = new Set();
      for (const [i, wall] of this.walls) if (isWall(wall)) solid.add(i);
      for (const job of this.plans.values()) {
        if (building(job)) for (const i of job.tiles || [job.cell]) solid.add(i);
        if (job.kind === 'clear') for (const i of this.walls.get(job.cell)?.tiles || [job.cell]) solid.delete(i);
      }
      if (line.kind === 'wall') for (const plan of line.plans) {
        for (const i of plan.tiles || [plan.i]) solid.add(i);
      }
      const key = [this.nav.version, this.exploration.count, ...this.satelliteNests.map(tile), '/', ...solid].join(',');
      if (this.fortPreview?.key !== key) this.fortPreview = { key, result: forecast(this, solid) };
      return this.fortPreview.result;
    }

    snapWall(point) {
      const raw = tile(point), chain = this.wallChain;
      if (this.shiftHeld || !this.wallSnap || !inside(this, raw)) return raw;
      const anchor = i => isWall(this.walls.get(i)) || building(this.planAt(i)) ||
        (this.buildMode === 'wall' && this.nav.cliffs.has(i) && this.exploration.tiles[i]);
      if (anchor(raw)) return raw;
      let best = raw, radius = SIZE * .8;
      // Catch the visible edges of posts, walls and natural anchors without
      // stealing clicks aimed at the centre of the next empty tile.
      for (const step of offsets) {
        const i = raw + step;
        if (neighbour(this, raw, step) && i !== chain?.last && anchor(i) && distance(point, center(i)) < radius) {
          radius = distance(point, center(i));
          best = i;
        }
      }
      if (best !== raw || !chain || this.buildMode === 'stone') return best;
      const start = chain.last, dx = Math.abs(col(raw) - col(start)), dy = Math.abs(row(raw) - row(start));
      if (dx >= 3 && dy === 1) return row(start) * COLS + col(raw);
      if (dy >= 3 && dx === 1) return row(raw) * COLS + col(start);
      return raw;
    }

    // a straight wall from one tile to another (the two clicks of the wall tool)
    inspectLine(kind, fromPoint, toPoint) {
      const from = tile(fromPoint), to = tile(toPoint);
      const line = { line: true, kind, from, to, plans: [], skipped: [], cost: 0 };
      const invalid = problem => ({ ...line, problem });
      if (!inside(this, from) || !inside(this, to)) return invalid('地块超出地图边界');
      if (steps(from, to) >= LIMIT) return invalid('一次最多规划 ' + LIMIT + ' 格');
      return this.quoteWalls(line, this.linePath(from, to));
    }

    quoteWalls(line, path) {
      const { kind, plans, skipped } = line;
      const gates = new Map(), covered = new Set();
      const whole = line.segment;
      const addGate = k => {
        const i = path[k], step = i - path[k - 1];
        if (path[k + 1] - i !== step || this.walls.has(i) || this.planAt(i)) return;
        const along = Math.abs(step) === 1 ? 'h' : 'v';
        const result = this.inspectPlacement('gate', center(i), this.player, along, whole);
        if (result.problem || result.tiles.some(t => covered.has(t))) return;
        gates.set(i, { ...result, along });
        for (const t of result.tiles) covered.add(t);
      };
      if (kind === 'wall') {
        for (let k = 1; k < path.length - 1; k++) {
          const i = path[k], horizontal = row(i) === row(path[k - 1]);
          if (horizontal ? col(i) === col(this.camp.cell) : row(i) === row(this.camp.cell)) addGate(k);
        }
      }
      const seen = new Set();
      for (const i of path) {
        let plan = gates.get(i);
        if (!plan) {
          if (covered.has(i)) continue;
          const wall = this.walls.get(i);
          const root = wall?.gateId ?? i;
          if (seen.has(root)) continue;
          seen.add(root);
          if (kind === 'wall' && (isWall(wall) || building(this.planAt(i))) ||
              kind === 'stone' && (!isWall(wall) || this.walls.get(root)?.rank >= 3 || this.planAt(root)) ||
              this.nav.cliffs.has(i)) continue;
          plan = this.inspectPlacement(kind, center(i), this.player, null, whole);
        }
        if (!whole && line.cost + plan.cost > this.coins) plan.problem = '金币不足';
        if (plan.problem) { skipped.push({ i, problem: plan.problem }); continue; }
        line.cost += plan.cost;
        plans.push(plan);
      }
      if (!plans.length && skipped.length) line.problem = skipped[0].problem;
      else if (whole && line.cost > this.coins) line.problem = '还差 ' + (line.cost - this.coins) + ' 金';
      return line;
    }

    // before the first click the preview is the tile under the pointer; after it, the line from the start
    wallPreview(point) {
      const chain = this.wallChain;
      const to = point ? this.snapWall(point) : chain?.last;
      const from = chain?.last ?? to;
      let line = { line: true, kind: this.buildMode, from, to, plans: [], skipped: [], cost: 0 };
      if (from != null && to != null && from >= 0 && to >= 0) line = this.inspectLine(this.buildMode, center(from), center(to));
      line.snapped = point && to !== tile(point);
      line.defense = this.previewDefense(line);
      return line;
    }

    planLine(kind, fromPoint, toPoint) {
      return this.commitWalls(this.inspectLine(kind, fromPoint, toPoint));
    }

    commitWalls(line) {
      if (line.problem) { this.notice(line.problem); return; }
      if (!line.plans.length) { this.notice('此处无需施工'); return 0; }
      const jobs = [];
      for (const { i, along } of line.plans) {
        this.plan(along ? 'gate' : line.kind, center(i), this.player, along);
        const job = this.plans.get(i);
        if (job) jobs.push(job);
      }
      if (!jobs.length) return 0;
      this.wallHistory.push({ jobs });
      if (this.wallHistory.length > 64) this.wallHistory.shift();
      this.notice('已规划 ' + line.plans.length + ' 项 · ' + line.cost + ' 金' +
        (line.skipped.length ? ' · 跳过 ' + line.skipped.length + ' 格' : ''));
      return line.plans.length;
    }

    // the wall tool takes two clicks: the first picks the start, the second the end and orders the
    // straight wall between them (2026-12-14, replaces the corner chain and the rectangle). Clicking
    // the same tile twice orders a single wall; right click drops the start and Esc leaves the tool.
    drawWallPoint(point) {
      const i = this.snapWall(point), kind = this.buildMode;
      if (!inside(this, i)) return this.notice('地块超出地图边界');
      const chain = this.wallChain;
      if (!chain) {
        if (kind === 'stone' && !isWall(this.walls.get(i))) return this.notice('请选择城墙或营门');
        this.wallChain = { kind, last: i };
        return;
      }
      const line = this.inspectLine(kind, center(chain.last), center(i));
      // a refused end keeps the start, so another end can be picked
      if (line.problem) return this.notice(line.problem);
      this.commitWalls(line);
      this.wallChain = null;
    }

    undoWalls() {
      while (this.wallHistory.length) {
        const batch = this.wallHistory.pop();
        const pending = batch.jobs.filter(job => this.plans.get(job.cell) === job && !job.work);
        if (!pending.length) continue;
        let refund = 0;
        for (const job of pending) {
          this.refundPlan(job);
          this.plans.delete(job.cell);
          refund += job.cost;
        }
        return this.notice('撤销 ' + pending.length + ' 项 · 退回 ' + refund + ' 金' +
          (pending.length < batch.jobs.length ? ' · 只退未开工部分' : ''));
      }
      this.notice('没有可撤销的未开工防线');
    }

    // Follow a straight run to the first corner, junction or gate in each direction.
    upgradeQuote(i, segment) {
      const line = { line: true, kind: 'stone', segment: true, plans: [], skipped: [], cost: 0 };
      const run = step => {
        const cells = [i];
        if (segment && plain(this.walls.get(i))) for (const d of [step, -step]) {
          let j = i;
          while (neighbour(this, j, d) && plain(this.walls.get(j + d))) {
            j += d;
            cells.push(j);
            const cross = step === 1 ? COLS : 1;
            if ([cross, -cross].some(s => neighbour(this, j, s) && isWall(this.walls.get(j + s)))) break;
          }
        }
        return cells;
      };
      const a = run(1), b = run(COLS);
      return this.quoteWalls(line, a.length >= b.length ? a : b);
    }
  }

  root.LongNightFortifications = Fortifications;
})(globalThis);
