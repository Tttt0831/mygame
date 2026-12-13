(function (root) {
  'use strict';

  const { SIZE, COLS, center, cell, distance, overlaps } = root.LastStandMap;
  const { closest } = root.LongNightGeometry;
  const { ROLES, PROMOTION_HP, WORKSHOPS, WORKSHOP_UPGRADES, SIEGE_RANKS, upgradeFor, residentMaxHp, PLANS, BANK_SITE, FOUNDATION_WORK, PARTS, TOOL_RANGE, MAX_CAMP_LEVEL, residentRecord,
    CAMP_UPGRADE_COSTS, WALL_BUILD_RATE, FARM_SIZE, FARM_CYCLE, FARM_DELIVERY, FARM_UPGRADES, TOWER_RANKS } = root.LongNightRules;
  // There is no marked territory for the player any more. `territory` survives only as the camp's
  // internal working radius (residents "at camp", cleanup, wildlife dens, AI ranges).
  const TERRITORY = [140, 260, 340, 460, 580];
  const workOrders = new WeakMap();
  // Walls and stone upgrades can be laid out as a polyline (hold Shift and click each corner).
  // Any explored tile can be planned from anywhere.
  const LINE_KINDS = new Set(['wall', 'stone']);
  const LINE_LIMIT = 48;
  // Workshops, the monastery and the bank stand at fixed spots around the camp (columns, rows from
  // the fire), clear of the two roads: a ring of four workshops, the monastery and bank behind.
  const BUILDING_LAYOUT = { builder: [-3, -2], archer: [3, -2], farmer: [-3, 2], warrior: [3, 2], priest: [-2, 4], bank: [2, 4] };
  const BUILDING_NAMES = { builder: '木匠棚', archer: '猎弓工坊', farmer: '农具棚', warrior: '兵营', priest: '修道院', bank: '商人银行' };
  // automatic repairs draw on the purse but always leave this much in it
  const MAINTENANCE_RESERVE = 10;
  const STAFF_TARGET_MAX = 20;

  // several siege carts can be built (2026-12-13, was one); they share one refit rank
  const SIEGE_MAX = 3;

  class Settlement extends root.LongNightSimulation {
    get territory() { return TERRITORY[this.camp.level]; }

    // `siegeCart` still names the first cart, for older saves and callers that expect a single one
    get siegeCart() { return this.siegeCarts?.[0] || null; }
    set siegeCart(cart) { this.siegeCarts = cart ? [cart] : []; }
    get siegeRank() { return Math.max(this.siegeLevel || 1, ...(this.siegeCarts || []).map(cart => cart.rank || 1)); }

    get farmPlotShortage() {
      return this.residents.filter(p => p.role === 'farmer' && p.hp > 0 && p.arrived).length - this.farms.size;
    }

    inTerritory(point, margin = 0) {
      return Math.max(Math.abs(point.x - this.camp.x), Math.abs(point.y - this.camp.y)) <= this.territory + margin;
    }

    // one building panel (B) with three pages: construction, workshops and upgrades; Tab flips pages
    openConstruction() { this.togglePanel(this.sidePanel || this.lastPanel || 'construction'); }

    cyclePanel() {
      const pages = ['construction', 'workshops', 'upgrades'];
      this.setPanel(pages[(pages.indexOf(this.sidePanel) + 1) % pages.length]);
    }

    togglePanel(panel) {
      this.setPanel(this.sidePanel === panel ? null : panel);
    }

    setPanel(panel) {
      if (this.sidePanel === panel) return;
      this.sidePanel = panel;
      if (panel) this.lastPanel = panel;
      this.buildMode = null;
      this.wallChain = null;
      if (panel) this.nightPostAiming = false;
    }

    buildWall(point) {
      this.plan(this.buildMode || 'wall', point);
    }

    placeAhead() {
      if (this.buildMode) return this.notice('请在地图上确认当前选择');
      super.placeAhead();
    }

    planAt(i, except) {
      const local = this.plans.get(i);
      if (local && local !== except) return local;
      for (const plan of this.plans.values()) {
        if (plan !== except && plan.tiles?.includes(i)) return plan;
      }
    }

    canJoinGate(tile, middle, except) {
      if (this.nav.terrain(tile) || this.claimed.has(tile) || this.farmTiles.has(tile) ||
        this.planAt(tile, except) || !this.exploration.has(center(tile))) return false;
      const wall = this.walls.get(tile);
      return !wall || (tile !== middle && !wall.temporary && !wall.gate && wall.gateId === undefined);
    }

    gateTiles(i, at, along = null) {
      const col = i % COLS;
      // a gate laid by a wall line runs along that line
      if (along) {
        const tiles = along === 'h' ? (col > 0 && col < COLS - 1 ? [i - 1, i, i + 1] : []) : [i - COLS, i, i + COLS];
        return tiles.length === 3 && tiles.every(tile => this.canJoinGate(tile, i)) ? tiles : undefined;
      }
      const horizontal = col > 0 && col < COLS - 1 ? [i - 1, i, i + 1] : [];
      const vertical = [i - COLS, i, i + COLS];
      const preferred = Math.abs(at.x - this.player.x) > Math.abs(at.y - this.player.y) ? [vertical, horizontal] : [horizontal, vertical];
      const connections = ([a, middle, b]) => {
        const step = middle - a;
        const before = step !== 1 || col > 1 ? a - step : -1;
        const after = step !== 1 || col < COLS - 2 ? b + step : -1;
        return Number(this.walls.has(a) || this.walls.has(before)) + Number(this.walls.has(b) || this.walls.has(after));
      };
      return preferred.filter(tiles => tiles.length === 3 && tiles.every(tile => this.canJoinGate(tile, i)))
        .sort((a, b) => connections(b) - connections(a))[0];
    }

    towerPlotOpen(i) {
      return !this.nav.blocked(i) && !this.walls.has(i) && !this.claimed.has(i) && !this.farmTiles.has(i);
    }

    availableTowerArcher() {
      return this.residents.find(p => p.hp > 0 && p.arrived && p.role === 'archer' && p.tier &&
        this.inTerritory(p) && !this.raid?.team.includes(p));
    }

    canUpgradeFarm(farm) {
      const rule = farm && FARM_UPGRADES[farm.rank + 1];
      return rule && this.camp.level >= rule.level && !(farm.buildLeft > 0) && !this.planAt(farm.cell);
    }

    farmAt(tile) {
      if (!this.farmTiles.has(tile)) return;
      return [...this.farms.values()].find(farm => this.square(farm.cell, FARM_SIZE).includes(tile));
    }

    canUpgradeTower(tower, tile) {
      const rule = TOWER_RANKS[(tower.rank || 1) + 1];
      return rule && this.camp.level >= rule.level && !this.planAt(tile);
    }

    workshopLock(kind) {
      const rule = WORKSHOPS[kind];
      if (this.stage?.lockedWorkshops?.includes(kind)) return '本章暂未开放';
      if (this.camp.level < rule.level) return rule.level + ' 级营地解锁';
      if (rule.needsRelic && !this.parts.explore) return '先将引龙古符带回营地';
      return null;
    }

    planPrice(kind, rule = PLANS[kind]) {
      const discounted = (kind === 'wall' || kind === 'gate') && this.residents.some(p => p.hp > 0 && p.role === 'builder' && p.tier);
      return rule.price - (discounted ? 1 : 0);
    }

    inspectPlacement(kind, point, origin = this.player, along = null) {
      let i = cell(point.x, point.y);
      const workshop = WORKSHOPS[kind];
      const workshopUpgrade = WORKSHOP_UPGRADES[kind];
      let rule = kind === 'bank' ? BANK_SITE : workshopUpgrade || workshop || PLANS[kind];
      const invalid = problem => ({ i, problem });
      if (i < 0 || i >= this.nav.length) return invalid('地块超出地图边界');
      if (kind === 'clear' || kind === 'stone') i = this.walls.get(i)?.gateId ?? i;
      if (kind === 'farm') i = this.farmAt(i)?.cell ?? i;
      // workshops, the monastery and the bank go to their fixed spot whatever was clicked
      if (workshop || kind === 'bank') {
        const site = this.buildingSite(kind);
        if (site === null) return invalid('营地旁没有空位');
        i = site;
      }
      if (kind === 'field') return this.inspectField(point);
      const at = center(i);
      if (!this.exploration.has(at)) return invalid('该地块尚未探索');
      if (this.planAt(i)) return invalid('已有施工规划，右键可取消');
      const reserved = !workshop && kind !== 'bank' && this.reservedFor(i);
      if (reserved) return invalid('这里预留给' + BUILDING_NAMES[reserved]);
      if (!rule || this.camp.level < rule.level) return invalid('营地等级不足');
      if (kind === 'bank') {
        if (this.bank) return invalid('商人银行已开业');
        if (!this.bankPending) return invalid('需要护送富商回营');
      }
      if (workshop) {
        const locked = this.workshopLock(kind);
        if (locked) return invalid(locked);
        if (this.workshops.has(kind)) return invalid('工坊已建成');
        if ([...this.plans.values()].some(p => p.kind === kind)) return invalid('这种工坊已安排施工');
      }
      if (kind === 'siege' && this.siegeCarts.length + [...this.plans.values()].filter(p => p.kind === 'siege').length >= SIEGE_MAX) {
        return invalid('攻城车最多 ' + SIEGE_MAX + ' 辆');
      }
      const wall = this.walls.get(i), field = this.farms.get(i);
      if (wall?.temporary) return invalid('临壁会自行消散');
      let tiles, targetRank;
      if (kind === 'stone') {
        if (!wall || wall.rank >= 3 || !this.residents.some(p => p.hp > 0 && p.role === 'builder' && p.tier)) return invalid('需要高级建筑师和可升级的城墙或营门');
      } else if (kind === 'clear') {
        if (!wall && !this.map.ruins.has(i) && !this.map.brush.has(i)) return invalid('这里没有可清理的杂物');
      } else if (kind === 'gate') {
        tiles = this.gateTiles(i, at, along);
        if (!tiles) return invalid('为门扇留一格空地，两侧可连接普通城墙');
      } else if (kind === 'tower') {
        const tower = this.towers.get(i);
        if (!tower && !this.towerPlotOpen(i)) return invalid('弓塔须建在空地上');
        targetRank = tower ? (tower.rank || 1) + 1 : 1;
        rule = TOWER_RANKS[targetRank];
        if (!rule) return invalid('弓塔已升至三级');
        if (this.camp.level < rule.level) return invalid('需要 ' + rule.level + ' 级营地');
        if (!tower && !this.availableTowerArcher()) {
          return invalid('弓塔需要一名回营的高级弓箭手驻守');
        }
      } else if (workshopUpgrade) {
        const shop = this.workshops.get(workshopUpgrade.role);
        if (shop?.cell !== i) return invalid('需要先建好' + WORKSHOPS[workshopUpgrade.role].name);
        if (shop.rank >= 2) return invalid(WORKSHOPS[workshopUpgrade.role].name + '已升级');
        if ([...this.plans.values()].some(p => p.kind === kind)) return invalid('已安排升级施工');
      } else if (kind === 'farm') {
        if (!field || field.buildLeft > 0) return invalid('需要一座已建好的农舍');
        targetRank = field.rank + 1;
        rule = FARM_UPGRADES[targetRank];
        if (!rule) return invalid('农舍已升至三级');
        if (this.camp.level < rule.level) return invalid('需要 ' + rule.level + ' 级营地');
        tiles = this.square(i, FARM_SIZE);
      } else if (!workshop && kind !== 'bank' && (this.nav.blocked(i) || this.walls.has(i) || this.claimed.has(i) || this.farmTiles.has(i))) return invalid('地块已被占用');
      const cost = this.planPrice(kind, rule);
      const crystalCost = rule.crystalCost || 0;
      if (this.coins < cost) return invalid('金币不足');
      if (this.tokens < crystalCost) return invalid('需要 ' + crystalCost + ' 枚魔晶');
      return { i, cost, crystalCost, tiles, targetRank, seconds: workshop ? 6 : rule.seconds };
    }

    plan(kind, point, origin = this.player, along = null) {
      const { i, cost, crystalCost, problem, tiles, targetRank, seconds } = this.inspectPlacement(kind, point, origin, along);
      if (problem) return this.notice(problem);
      if (kind === 'field') return this.layField(i);
      const workshop = WORKSHOPS[kind];
      if (workshop || kind === 'bank') this.clearSite(i);
      if (kind === 'bank') return this.openBankAt(i);
      const job = { ...center(i), cell: i, kind, cost, work: 0, seconds };
      if (tiles) job.tiles = tiles;
      if (targetRank) job.targetRank = targetRank;
      if (crystalCost) job.crystalCost = crystalCost;
      this.coins -= cost;
      this.tokens -= crystalCost;
      if (workshop?.level === 0) this.finishPlan(job);
      else {
        this.plans.set(i, job);
        const name = (WORKSHOP_UPGRADES[kind] || workshop || PLANS[kind]).name;
        this.notice('已规划' + name + '，等待建筑师施工');
      }
      if (workshop || WORKSHOP_UPGRADES[kind]) this.buildMode = null;
    }

    canDragPlan(kind) { return LINE_KINDS.has(kind); }

    // ---- fixed building spots around the camp ----
    layoutTile(kind) {
      const [dx, dy] = BUILDING_LAYOUT[kind], col = this.camp.cell % COLS + dx, row = Math.floor(this.camp.cell / COLS) + dy;
      return col >= 0 && col < COLS && row >= 0 && row < this.map.rows ? row * COLS + col : -1;
    }

    // a spot is usable if nothing but brush or ruins (cleared on building) stands there
    siteFree(i) {
      return i >= 0 && i < this.nav.length && !this.nav.terrain(i) && !this.walls.has(i) && !this.claimed.has(i) &&
        !this.farmTiles.has(i) && !this.planAt(i) && !this.towers.has(i) && i !== this.camp.cell;
    }

    onRoad(i) {
      const col = i % COLS, row = Math.floor(i / COLS);
      return col === this.camp.cell % COLS || row === Math.floor(this.camp.cell / COLS);
    }

    // the fixed spot for a building, or the nearest free tile to it off the roads if it was taken
    buildingSite(kind) {
      if (kind === 'bank' && this.bank) return this.bank.site.cell;
      if (kind !== 'bank' && this.workshops.has(kind)) return this.workshops.get(kind).cell;
      const fixed = this.layoutTile(kind);
      if (this.siteFree(fixed)) return fixed;
      const col = fixed % COLS, row = Math.floor(fixed / COLS);
      for (let d = 1; d <= 3; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || col + dx < 0 || col + dx >= COLS) continue;
        const i = (row + dy) * COLS + col + dx;
        if (this.siteFree(i) && !this.onRoad(i) && !this.reservedFor(i)) return i;
      }
      return null;
    }

    // the building a still-empty fixed spot is kept for
    reservedFor(i) {
      for (const kind of Object.keys(BUILDING_LAYOUT)) {
        if ((kind === 'bank' ? this.bank : this.workshops.has(kind)) || this.layoutTile(kind) !== i) continue;
        return kind;
      }
      return null;
    }

    // empty fixed spots, for the panel preview
    openSites() {
      return Object.keys(BUILDING_LAYOUT).filter(kind => kind === 'bank' ? !this.bank : !this.workshops.has(kind))
        .map(kind => ({ kind, name: BUILDING_NAMES[kind], cell: this.buildingSite(kind) })).filter(site => site.cell !== null);
    }

    clearSite(i) {
      const ruined = this.map.ruins.delete(i);
      this.map.brush.delete(i);
      if (ruined) this.nav.invalidate();
    }

    // ---- farm plots: the player marks a 2 x 2 plot; a farmer comes and raises the farmhouse ----
    fieldOrigin(point) { return cell(point.x - SIZE / 2, point.y - SIZE / 2); }

    inspectField(point) {
      const i = this.fieldOrigin(point), invalid = problem => ({ i, tiles: i >= 0 ? this.square(i, FARM_SIZE) : [], problem });
      if (i < 0 || i % COLS >= COLS - 1 || i + COLS >= this.nav.length) return invalid('地块超出地图边界');
      const rule = PLANS.field;
      if (this.camp.level < rule.level) return invalid('营地等级不足');
      const tiles = this.square(i, FARM_SIZE), camp = this.camp.cell % COLS, campRow = Math.floor(this.camp.cell / COLS);
      for (const tile of tiles) {
        if (!this.exploration.has(center(tile))) return invalid('该地块尚未探索');
        if (Math.max(Math.abs(tile % COLS - camp), Math.abs(Math.floor(tile / COLS) - campRow)) < 2) return invalid('离篝火太近');
        if (this.onRoad(tile)) return invalid('不能占用道路');
        if (this.reservedFor(tile)) return invalid('这里预留给' + BUILDING_NAMES[this.reservedFor(tile)]);
        if (this.nav.blocked(tile) || this.walls.has(tile) || this.claimed.has(tile) || this.farmTiles.has(tile) ||
          this.planAt(tile) || this.towers.has(tile)) return invalid('地块已被占用');
      }
      if (this.coins < rule.price) return invalid('金币不足');
      return { i, tiles, cost: rule.price, seconds: rule.seconds };
    }

    layField(i) {
      this.coins -= PLANS.field.price;
      const tiles = this.square(i, FARM_SIZE);
      const clearedBrush = tiles.filter(tile => this.map.brush.delete(tile));
      const farm = { ...center(i), cell: i, owner: null, rank: 1, buildLeft: 6, work: 0, clearedBrush };
      this.farms.set(i, farm);
      for (const tile of tiles) this.farmTiles.add(tile);
      this.notice('已划出农舍地块 · 空闲农夫会来搭建');
      return farm;
    }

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

    // what a wall segment would plan: tiles already done (walls for walls, non-walls for stone),
    // already planned or natural barriers are passed over quietly; others that fail are listed
    inspectLine(kind, fromPoint, toPoint) {
      const from = cell(fromPoint.x, fromPoint.y), to = cell(toPoint.x, toPoint.y);
      if (from < 0 || to < 0 || from >= this.nav.length || to >= this.nav.length) return { line: true, from: -1, plans: [], skipped: [], problem: '地块超出地图边界' };
      const path = this.linePath(from, to), plans = [], skipped = [];
      let coins = this.coins, cost = 0;
      if (path.length > LINE_LIMIT) return { line: true, plans, skipped: path.map(i => ({ i })), problem: '一次最多规划 ' + LINE_LIMIT + ' 格' };
      // where a straight run of wall crosses one of the two roads through the camp, lay a gate instead
      const gates = new Map(), covered = new Set();
      const campCol = this.camp.cell % COLS, campRow = Math.floor(this.camp.cell / COLS);
      if (kind === 'wall') for (let k = 1; k < path.length - 1; k++) {
        const i = path[k], step = i - path[k - 1];
        if (path[k + 1] - i !== step || covered.has(path[k - 1])) continue;
        const crossing = Math.abs(step) === 1 ? i % COLS === campCol : Math.floor(i / COLS) === campRow;
        if (!crossing || this.walls.has(i) || this.planAt(i)) continue;
        const along = Math.abs(step) === 1 ? 'h' : 'v', result = this.inspectPlacement('gate', center(i), this.player, along);
        if (result.problem) continue;
        gates.set(i, { ...result, along });
        for (const tile of result.tiles) covered.add(tile);
      }
      for (const i of path) {
        if (covered.has(i)) {
          const gate = gates.get(i);
          if (!gate) continue;
          if (coins < gate.cost) { skipped.push({ i, problem: '金币不足' }); continue; }
          coins -= gate.cost;
          cost += gate.cost;
          plans.push(gate);
          continue;
        }
        const wall = this.walls.get(i);
        if (kind === 'wall' && wall || kind === 'stone' && (!wall || wall.temporary) || this.planAt(i) ||
          this.nav.cliffs.has(i) || this.map.nestCells.has(i)) continue;
        const result = this.inspectPlacement(kind, center(i));
        if (!result.problem && coins < result.cost) result.problem = '金币不足';
        if (result.problem) { skipped.push({ i, problem: result.problem }); continue; }
        coins -= result.cost;
        cost += result.cost;
        plans.push(result);
      }
      const problem = plans.length || !skipped.length ? null : skipped[0].problem;
      return { line: true, kind, from, plans, skipped, cost, problem };
    }

    planLine(kind, fromPoint, toPoint) {
      const line = this.inspectLine(kind, fromPoint, toPoint);
      if (line.problem) return this.notice(line.problem);
      if (!line.plans.length) { this.notice('这一段已经都是' + (kind === 'stone' ? '升满的墙' : '墙')); return 0; }
      for (const { i, along } of line.plans) this.plan(along ? 'gate' : kind, center(i), this.player, along);
      const done = line.plans.filter(({ i }) => this.planAt(i)).length, gates = line.plans.filter(p => p.along).length;
      this.notice('已规划 ' + (done - gates) + ' 段' + PLANS[kind].name + (gates ? ' · ' + gates + ' 座营门' : '') + ' · ' + line.cost + ' 金' +
        (line.skipped.length ? ' · 跳过 ' + line.skipped.length + ' 格' : ''));
      return done;
    }

    collectPart(kind) {
      this.parts[kind] = true;
      if (this.installAltar()) this.notice('四件部件已齐 · 回主营地召唤飞龙');
    }

    installAltar() {
      if (!this.assembled || this.map.altar) return false;
      const { x, y, cell } = this.camp;
      this.map.altar = { x, y, cell };
      this.tracked = this.map.altar;
      return true;
    }

    cancelPlan(point) {
      const i = cell(point.x, point.y), job = this.planAt(this.walls.get(i)?.gateId ?? i);
      if (job) {
        this.refundPlan(job);
        this.plans.delete(job.cell);
        if (job.kind === 'farm') this.notice('已取消农舍升级并退还金币');
        return true;
      }
      const farm = this.farmAt(i);
      if (!(farm?.buildLeft > 0)) return false;
      this.farms.delete(farm.cell);
      for (const tile of this.square(farm.cell, FARM_SIZE)) this.farmTiles.delete(tile);
      for (const tile of farm.clearedBrush || []) this.map.brush.add(tile);
      const farmer = this.residents.find(person => person.id === farm.owner);
      if (farmer) farmer.farmSearchAt = 0;
      this.farmPlotAsked = Math.max(0, this.farmPlotShortage);
      this.notice('已取消农舍施工');
      return true;
    }

    selectWorkshop(kind) {
      const locked = this.workshopLock(kind);
      if (locked) return this.notice(locked);
      if ([...this.plans.values()].some(p => p.kind === kind)) return this.notice('这种工坊已安排施工');
      if (this.workshops.has(kind)) return this.notice(BUILDING_NAMES[kind] + '已建成');
      const site = this.buildingSite(kind);
      if (site === null) return this.notice('营地旁没有空位');
      this.plan(kind, center(site));
    }

    buyTool(kind) {
      const ws = this.workshops.get(kind);
      const cost = ROLES[kind]?.cost;
      if (!ws || !cost) return this.notice('先建好对应工坊');
      if (!this.nearCamp && distance(this.player, ws) >= TOOL_RANGE) return this.notice('靠近对应工坊或主营地后购置');
      const rule = WORKSHOPS[kind];
      const currency = rule.toolCurrency || 'coins';
      if (this[currency] < cost) return this.notice(currency === 'tokens' ? '魔晶不足' : '金币不足');
      this[currency] -= cost;
      ws.tools++;
      this.notice('已购置' + rule.tool + '，待命居民会自行领取');
      return true;
    }

    // a workshop with a staffing target buys its tools by itself whenever an idle resident is waiting
    // to take one and the purse can pay
    setStaffTarget(kind, delta) {
      const ws = this.workshops.get(kind);
      if (!ws || !ROLES[kind]?.cost) return this.notice('先建好对应工坊');
      ws.target = Math.max(0, Math.min(STAFF_TARGET_MAX, (ws.target || 0) + delta));
      this.notice(ROLES[kind].name + '目标 ' + ws.target + ' 人' + (ws.target ? ' · 有空闲居民时自动购置' + WORKSHOPS[kind].tool : ''));
    }

    staffCount(kind) { return this.residents.filter(p => p.hp > 0 && p.role === kind).length; }

    autoStaff() {
      if (this.gathering) return;
      const idle = this.residents.filter(p => p.hp > 0 && p.arrived && p.role === 'resident' && !p.merchant).length;
      let stock = 0;
      for (const ws of this.workshops.values()) stock += ws.tools || 0;
      for (const [kind, ws] of this.workshops) {
        const cost = ROLES[kind]?.cost;
        if (!cost || !ws.target || stock >= idle || this.staffCount(kind) + ws.tools >= ws.target) continue;
        const rule = WORKSHOPS[kind], currency = rule.toolCurrency || 'coins';
        if (this[currency] < cost) continue;
        this[currency] -= cost;
        ws.tools++;
        stock++;
        this.notice('按目标人数购置' + rule.tool + ' · 空闲居民会去领取');
      }
    }

    // automatic repairs (on by default once the carpenter's shed stands) spend from the purse above a
    // small reserve; coins deposited in the old maintenance fund are spent first
    get autoRepair() { const shop = this.workshops.get('builder'); return !!shop && shop.autoRepair !== false; }

    toggleAutoRepair() {
      const shop = this.workshops.get('builder');
      if (!shop) return this.notice('需要木匠棚');
      shop.autoRepair = !this.autoRepair;
      this.notice(shop.autoRepair ? '自动维修已开启 · 钱袋保留 ' + MAINTENANCE_RESERVE + ' 金' : '自动维修已关闭');
    }

    get maintenanceReserve() { return MAINTENANCE_RESERVE; }

    get maintenanceFund() {
      const shop = this.workshops.get('builder');
      return (shop?.fund || 0) + (this.autoRepair ? Math.max(0, this.coins - MAINTENANCE_RESERVE) : 0);
    }

    spendMaintenance(job) {
      const shop = this.workshops.get('builder'), fromFund = Math.min(shop.fund || 0, job.cost);
      shop.fund = (shop.fund || 0) - fromFund;
      job.fromCoins = job.cost - fromFund;
      this.coins -= job.fromCoins;
    }

    openMaintenance() {
      const shop = this.workshops.get('builder');
      if (!shop || (!this.nearCamp && distance(this.player, shop) >= TOOL_RANGE)) return this.notice('靠近木匠棚或主营地后设置维修');
      this.openModal('maintenance');
    }

    depositMaintenance(amount) {
      const shop = this.workshops.get('builder');
      if (!shop || this.modal !== 'maintenance' || ![5, 10].includes(amount)) return;
      if (this.coins < amount) return this.notice('预存需要 ' + amount + ' 金币');
      this.coins -= amount;
      shop.fund = (shop.fund || 0) + amount;
      this.notice('已预存 ' + amount + ' 金币用于维护');
    }

    refundPlan(job) {
      if (job.crystalCost) this.tokens += job.crystalCost;
      if (job.funded) {
        const shop = this.workshops.get('builder'), fromCoins = job.fromCoins || 0;
        this.coins += fromCoins;
        if (shop) { shop.fund = (shop.fund || 0) + job.cost - fromCoins; return; }
        this.coins += job.cost - fromCoins;
        return;
      }
      this.coins += job.cost;
    }

    // ---- trade upgrades: a workshop upgrade promotes the whole trade, present and future ----
    roleUpgraded(role) {
      return !!upgradeFor(role) && this.workshops.get(role)?.rank >= 2;
    }

    // builders, archers and warriors are no longer promoted one by one
    canPromote() { return false; }

    syncRoleTiers() {
      let promoted = 0;
      for (const person of this.residents) {
        if (person.tier || person.specialty || !this.roleUpgraded(person.role)) continue;
        const oldMax = residentMaxHp(person);
        person.tier = 1;
        if (person.hp > 0) person.hp = Math.min(residentMaxHp(person), person.hp + residentMaxHp(person) - oldMax);
        if (person.role === 'priest') person.blessings = Math.min(5, (person.blessings ?? 4) + 1);
        promoted++;
      }
      return promoted;
    }

    inspectWorkshopUpgrade(kind) {
      const rule = WORKSHOP_UPGRADES[kind];
      if (!rule) return { problem: '没有这种升级' };
      if (this.stage?.upgrades && !this.stage.upgrades.includes(kind)) return { problem: '本章暂未开放' };
      if (this.camp.level < rule.level) return { problem: rule.level + ' 级营地解锁' };
      const shop = this.workshops.get(rule.role);
      if (!shop) return { problem: '需要先建好' + WORKSHOPS[rule.role].name };
      if (shop.rank >= 2) return { problem: WORKSHOPS[rule.role].name + '已升级' };
      if (this.planAt(shop.cell)) return { problem: '建筑师施工中' };
      if (this.coins < rule.price) return { problem: '需要 ' + rule.price + ' 金币' };
      if (this.tokens < (rule.crystalCost || 0)) return { problem: '需要 ' + rule.crystalCost + ' 枚魔晶' };
      return { shop, cost: rule.price, crystalCost: rule.crystalCost || 0 };
    }

    // ---- siege cart upgrades: done on the spot while the cart is parked at the camp ----
    inspectSiegeUpgrade() {
      if (!this.siegeCarts.length) return { problem: '先造一辆攻城车' };
      const rank = this.siegeRank + 1, rule = SIEGE_RANKS[rank];
      if (!rule) return { problem: '攻城车已升至三级' };
      if (this.camp.level < rule.level) return { problem: rule.level + ' 级营地解锁', rank, cost: rule.price };
      if (this.raid) return { problem: '攻城车随远征在外，回营后再改装', rank, cost: rule.price };
      if (this.coins < rule.price) return { problem: '需要 ' + rule.price + ' 金币', rank, cost: rule.price };
      return { rank, cost: rule.price };
    }

    upgradeSiege() {
      const { rank, cost, problem } = this.inspectSiegeUpgrade();
      if (problem) return this.notice(problem);
      const hp = SIEGE_RANKS[rank].hp;
      this.coins -= cost;
      this.siegeLevel = rank;
      for (const cart of this.siegeCarts) {
        cart.hp = Math.min(hp, cart.hp + hp - cart.maxHp);
        Object.assign(cart, { rank, maxHp: hp });
      }
      this.notice((this.siegeCarts.length > 1 ? '全部攻城车' : '攻城车') + '已改装为 ' + rank + ' 级 · 伤害与范围提升');
    }

    planWorkshopUpgrade(kind) {
      const { shop, problem } = this.inspectWorkshopUpgrade(kind);
      if (problem) return this.notice(problem);
      this.plan(kind, center(shop.cell), shop);
    }

    upgrade() {
      if (!this.nearCamp) return this.notice('回到篝火旁升级营地');
      if (this.camp.level === MAX_CAMP_LEVEL) return this.repairCamp();
      if (this.camp.level >= (this.campCap || MAX_CAMP_LEVEL)) return this.notice('本章营地最高 ' + this.campCap + ' 级');
      const price = CAMP_UPGRADE_COSTS[this.camp.level];
      if (this.coins < price) return this.notice('需要 ' + price + ' 金币');
      this.coins -= price;
      this.camp.level++;
      this.camp.hp = this.camp.maxHp += 14;
      this.notice('营地升至 ' + this.camp.level + ' 级');
    }

    repairCamp() {
      if (!this.nearCamp || this.camp.level < 3) return this.notice('回到 3 级以上营地的篝火旁');
      if (this.camp.hp >= this.camp.maxHp) return this.notice('营地完好');
      if (this.coins < 7) return this.notice('修复营地需要 7 金币');
      this.coins -= 7;
      this.camp.hp = this.camp.maxHp;
      this.notice('营地已修复');
    }

    syncGates() {
      if (this.nav.gatesClosed === this.night) return;
      this.nav.gatesClosed = this.night;
      this.nav.invalidate();
      if (this.night) this.moveOutOfWalls([...this.walls].filter(([, wall]) => wall.gate).map(([i]) => i));
    }

    moveOutOfWalls(added) {
      if (!added.length) return;
      for (const actor of [this.player, ...this.residents, ...this.enemies, ...this.siegeCarts, ...this.herds.map(h => h.animal)]) {
        if (!actor || actor.hp <= 0 || !added.some(i => overlaps(actor, 13, i))) continue;
        const friendly = this.friendlyMovement(actor);
        if (this.nav.open(actor.x, actor.y, 13, friendly)) continue;
        const origin = cell(actor.x, actor.y);
        const nearby = this.square(origin - 2 * COLS - 2, 5).map(center);
        const safe = closest(actor, nearby, p => this.nav.open(p.x, p.y, 13, friendly)) || this.camp;
        Object.assign(actor, { x: safe.x, y: safe.y, route: null });
      }
    }

    hasOccupant(i, skip = null) {
      return [this.player, ...this.residents, ...this.enemies].some(p => p !== skip && p.hp > 0 && overlaps(p, 13, i));
    }

    createWall(i, gate = false, tiles) {
      const parts = tiles || [i];
      const posts = tiles ? tiles.filter(tile => tile !== i).map(tile => this.walls.get(tile)).filter(Boolean) : [];
      const rank = posts.length ? Math.min(...posts.map(wall => wall.rank)) : 1;
      const hp = Math.min(rank * 6, ...posts.map(wall => wall.hp));
      for (const tile of parts) {
        this.map.brush.delete(tile);
        this.walls.set(tile, { ...center(tile), rank, hp, gate: gate && tile === i });
        if (tile !== i) this.walls.get(tile).gateId = i;
      }
      if (tiles) this.walls.get(i).tiles = tiles;
    }

    removeWallAt(i) {
      const root = this.walls.get(i)?.gateId ?? i;
      const wall = this.walls.get(root);
      if (!wall) return;
      for (const tile of wall.tiles || [root]) this.walls.delete(tile);
      const job = this.plans.get(root);
      if (job?.kind === 'stone' || job?.kind === 'repair') {
        this.refundPlan(job);
        this.plans.delete(root);
      }
      this.nav.invalidate();
    }

    finishPlan(job) {
      const { cell: i, kind } = job;
      if (kind === 'wall' || kind === 'gate') {
        if (kind === 'gate' && !(job.tiles || [i]).every(tile => this.canJoinGate(tile, i, job))) {
          this.refundPlan(job);
          this.plans.delete(i);
          return this.notice('营门地块已变更，退还建造费');
        }
        this.createWall(i, kind === 'gate', job.tiles);
        this.nav.invalidate();
        this.moveOutOfWalls(job.tiles || [i]);
      }
      else if (kind === 'stone') {
        const wall = this.walls.get(i);
        if (wall && wall.rank < 3) { wall.rank++; wall.hp = wall.rank * 6; }
        else this.refundPlan(job);
      } else if (kind === 'repair') {
        const wall = this.walls.get(i);
        if (wall && wall.hp < wall.rank * 6) wall.hp = Math.min(wall.rank * 6, wall.hp + job.cost * 3);
        else this.refundPlan(job);
      } else if (kind === 'clear') {
        const wall = this.walls.has(i);
        if (wall) this.removeWallAt(i);
        const ruin = this.map.ruins.delete(i);
        const sapling = this.map.brush.delete(i);
        if (wall || ruin) this.nav.invalidate();
        if (!wall) this.coins += ruin ? 3 : sapling ? 1 : 0;
      } else if (WORKSHOPS[kind]) {
        this.workshops.set(kind, { ...job, tools: 0 });
        if (kind === 'warrior') this.workshops.get(kind).rank = 1;
        this.claimed.add(i);
      } else if (WORKSHOP_UPGRADES[kind]) {
        const { role } = WORKSHOP_UPGRADES[kind], shop = this.workshops.get(role);
        this.plans.delete(i);
        if (shop?.cell !== i || shop.rank >= 2) {
          this.refundPlan(job);
          return this.notice(WORKSHOPS[role].name + '状态已变更，退还升级费');
        }
        shop.rank = 2;
        const promoted = this.syncRoleTiers();
        return this.notice(WORKSHOPS[role].name + '已升级 · 全体' + ROLES[role].name + '升为高级' + (promoted ? '（' + promoted + ' 人）' : ''));
      }
      else if (kind === 'farm') {
        const farm = this.farms.get(i);
        const rank = job.targetRank || 2;
        if (farm?.rank === rank - 1 && !(farm.buildLeft > 0)) farm.rank = rank;
        else this.refundPlan(job);
      } else if (kind === 'tower') {
        const tower = this.towers.get(i);
        const rank = job.targetRank || 1;
        if (rank > 1) {
          if (tower && tower.rank === rank - 1) {
            const hp = TOWER_RANKS[rank].hp;
            tower.hp += hp - tower.maxHp;
            Object.assign(tower, { rank, maxHp: hp });
          }
          else this.refundPlan(job);
        } else {
          const archer = this.availableTowerArcher();
          const legal = this.towerPlotOpen(i) || job.legacyWallTower && this.walls.has(i);
          if (!archer || !legal || tower) {
            this.refundPlan(job);
            this.plans.delete(i);
            return this.notice(archer ? '弓塔地块已变更，退还建造费' : '高级弓箭手须回营才能入驻弓塔');
          }
          if (archer.carrying) this.deliverGold(archer);
          this.releaseHunt(archer);
          this.residents = this.residents.filter(p => p !== archer);
          const hp = TOWER_RANKS[1].hp;
          this.towers.set(i, { ...center(i), rank: 1, cooldown: 0, hp, maxHp: hp, garrison: residentRecord(archer) });
          this.claimed.add(i);
        }
      } else if (kind === 'siege') {
        const rank = this.siegeRank, hp = SIEGE_RANKS[rank].hp;
        this.siegeCarts.push({ ...center(i), cooldown: 0, rank, hp, maxHp: hp });
      }
      if (kind !== 'clear') this.map.brush.delete(i);
      this.plans.delete(i);
      if (!job.auto) this.notice((WORKSHOPS[kind] || PLANS[kind]).name + '已完工');
    }

    square(i, size) {
      const result = [];
      for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) result.push(i + row * COLS + col);
      return result;
    }

    farmCenter(i) {
      const { x, y } = center(i);
      return { x: x + SIZE / 2, y: y + SIZE / 2 };
    }

    fieldwork(person, dt) {
      let farm = [...this.farms.values()].find(p => p.owner === person.id);
      if (!farm) {
        if (person.farmSearchAt > this.clock) return;
        person.farmSearchAt = this.clock + 3;
        farm = closest(person, [...this.farms.values()].filter(p => !this.residents.some(r => r.id === p.owner && r.hp > 0)));
        if (farm) farm.owner = person.id;
      }
      if (!farm) { person.activity = '等待农舍选址'; return; }
      if (distance(person, farm) > 18) return this.travel(person, farm, 112, dt);
      if (farm.buildLeft > 0) {
        this.animateWork(person, 'build');
        farm.buildLeft = Math.max(0, farm.buildLeft - dt);
        if (!farm.buildLeft) delete farm.clearedBrush;
        return;
      }
      this.animateWork(person, 'farm');
      farm.work += dt;
      const { seconds, gold } = FARM_CYCLE[farm.rank];
      if (farm.work >= seconds) {
        farm.work = 0;
        // the harvest piles up until there is enough to be worth the walk to the fire
        person.carrying = (person.carrying || 0) + gold;
      }
      person.activity = person.carrying ? '耕作 · 携带 ' + person.carrying + ' 金，满 ' + FARM_DELIVERY + ' 金交付' : '耕作';
    }

    trade(person, dt) {
      const from = cell(person.x, person.y);
      const ws = closest(person, this.workshops.values(), station => {
        if (!ROLES[station.kind]?.cost || !(station.tools > 0)) return false;
        if (!this.night) return true;
        const tile = cell(station.x, station.y);
        return this.inTerritory(station) && !this.nav.blocked(tile, true) && this.nav.field(tile, false, true)[from] >= 0;
      });
      if (!ws) return false;
      if (distance(person, ws) > 14) {
        person.activity = '前往工坊领取' + WORKSHOPS[ws.kind].tool;
        this.travel(person, ws, 113, dt);
      } else this.equipResident(person, ws);
      return true;
    }

    equipResident(person, ws) {
      ws.tools--;
      person.role = ws.kind;
      person.tier = this.roleUpgraded(person.role) ? 1 : 0;
      person.hp = residentMaxHp(person);
      this.animate(person, 'equip', 0.65);
      this.notice('居民已领工具并成为' + ROLES[person.role].name);
    }

    animateWork(person, kind) {
      if (person.workMotionAt > this.clock) return;
      const spacing = kind === 'farm' ? 3.2 : 2.65;
      person.workMotionAt = this.clock + spacing + person.id % 4 * 0.12;
      this.animate(person, kind, 0.72);
    }

    build(person, dt) {
      person.cleanupWait = Math.max(0, (person.cleanupWait || 0) - dt);
      let order = workOrders.get(person);
      if (!order) {
        order = { job: null };
        workOrders.set(person, order);
      }
      order.retry = Math.max(0, (order.retry || 0) - dt);
      if (!this.nav.open(person.x, person.y, 9, true)) {
        const safe = this.nav.nearestOpen(person, 9, true);
        if (safe) Object.assign(person, { ...safe, route: null });
      }
      let waiting;
      if (this.foundation && !this.parts.craft) {
        this.releaseWork(person, order);
        person.activity = '打造' + PARTS.craft;
        if (distance(person, this.camp) <= 65) {
          this.animateWork(person, 'build');
          this.foundation.work += dt * (person.tier ? 1.5 : 1);
          if (this.foundation.work >= FOUNDATION_WORK) {
            this.foundation = null;
            this.notice('已打造' + PARTS.craft);
            this.collectPart('craft');
          }
          return;
        }
        if (this.travelToWork(person, this.camp.cell, dt)) return;
        waiting = '营地路线受阻';
      }
      const { job } = order;
      const validOrder = job && this.plans.get(job.cell) === job && job.worker === person.id &&
        order.nav === this.nav.version && !this.workPlotOccupied(job);
      const manualWaiting = job?.auto && [...this.plans.values()].some(plan => !plan.auto);
      if (!validOrder || manualWaiting && order.planCount !== this.plans.size) {
        this.releaseWork(person, order);
        waiting = this.assignWork(person, order) || waiting;
      }
      if (!order.job) {
        person.activity = waiting || '待命';
        return super.workOrDefend(person, dt);
      }
      const target = order.job, approach = order.spot;
      if (cell(person.x, person.y) !== approach.tile || distance(person, approach.face) > SIZE + 12) {
        person.activity = '前往工地';
        order.stuck = this.travelToWork(person, approach.tile, dt) ? 0 : order.stuck + dt;
        if (order.stuck >= 1) {
          order.rejected = { job: target, tile: approach.tile, nav: this.nav.version };
          order.retry = 2;
          this.releaseWork(person, order);
          person.activity = '重新寻找施工路线';
        }
        return;
      }
      person.activity = target.kind === 'clear' ? '清理杂物' : target.kind === 'repair' ? '修复工事' : '施工中';
      person.angle = Math.atan2(approach.face.y - person.y, approach.face.x - person.x);
      this.animateWork(person, 'build');
      const wallRate = target.kind === 'wall' || target.kind === 'stone' ? WALL_BUILD_RATE : 1;
      target.work += dt * (person.tier ? 1.55 : 1) * wallRate;
      if (target.work >= target.seconds) {
        this.releaseWork(person, order);
        this.finishPlan(target);
      }
    }

    releaseWork(person, order = workOrders.get(person)) {
      if (!order?.job) return;
      if (order.job.worker === person.id) order.job.worker = null;
      order.job = null;
    }

    workPlotOccupied(job) {
      if (job.kind !== 'wall') return false;
      return this.player.hp > 0 && overlaps(this.player, 13, job.cell) ||
        this.enemies.some(enemy => enemy.hp > 0 && !enemy.retreated && overlaps(enemy, 13, job.cell));
    }

    assignWork(person, order) {
      let job, spot, waiting, access;
      const routes = () => access ??= this.nav.field(cell(person.x, person.y), false, true);
      const rejected = order.retry > 0 && order.rejected?.nav === this.nav.version ? order.rejected : null;
      for (const plan of this.plans.values()) {
        if (plan.worker) {
          const owner = this.residents.find(p => p.id === plan.worker);
          if (owner?.hp > 0 && owner.role === 'builder' && owner.arrived && workOrders.get(owner)?.job === plan &&
              !this.raid?.team.includes(owner) && !this.gathering) continue;
          plan.worker = null;
        }
        if (plan.kind === 'stone' && !person.tier || plan.auto && (this.night || job && !job.auto)) continue;
        if (this.workPlotOccupied(plan)) { waiting = '等待地块腾空'; continue; }
        const next = this.workApproach(person, plan, routes(), rejected?.job === plan ? rejected.tile : -1);
        if (!next) { waiting ||= '施工路线受阻'; continue; }
        if (job && !!job.auto === !!plan.auto && next.steps >= spot.steps) continue;
        job = plan;
        spot = next;
      }
      if (!job && !this.night && person.cleanupWait <= 0) {
        job = this.queueMaintenance(person) || this.queueCleanup(person);
        if (job) spot = this.workApproach(person, job, routes());
      }
      if (!job || !spot) return waiting;
      job.worker = person.id;
      Object.assign(order, { job, spot, nav: this.nav.version, planCount: this.plans.size, stuck: 0 });
    }

    travelToWork(person, tile, dt, speed = 115) {
      const from = cell(person.x, person.y);
      let target = center(tile);
      if (from !== tile) {
        const next = this.nav.next(from, tile, false, true);
        if (next < 0) { person.walking = false; return false; }
        target = center(next);
        const middle = center(from);
        // Cross each tile edge away from its blocked corners.
        if (Math.abs(next - from) === 1 && Math.abs(person.y - middle.y) > 1) target = { x: person.x, y: middle.y };
        if (Math.abs(next - from) === COLS && Math.abs(person.x - middle.x) > 1) target = { x: middle.x, y: person.y };
      }
      this.travel(person, target, speed, dt);
      return person.walking;
    }

    workApproach(person, job, access, rejected = -1) {
      const footprint = job.tiles || this.walls.get(job.cell)?.tiles || [job.cell];
      let result;
      for (const part of footprint) for (const tile of this.workSides(part)) {
        if (tile === rejected || access[tile] < 0 || footprint.includes(tile)) continue;
        const point = center(tile);
        const steps = access[tile] + distance(person, point) / (SIZE * 4);
        if (!result || steps < result.steps) result = { tile, face: center(part), steps };
      }
      return result;
    }

    workSides(i) {
      const col = i % COLS;
      const choices = [i - COLS, i + COLS];
      if (col > 0) choices.push(i - 1);
      if (col < COLS - 1) choices.push(i + 1);
      return choices.filter(tile => !this.nav.blocked(tile, true));
    }

    queueMaintenance(person) {
      const balance = this.maintenanceFund;
      if (!balance) return null;
      const access = this.nav.field(cell(person.x, person.y), false, true);
      // automatic stone upgrades only spend deposited coins; repairs may also draw on the purse
      const upgrade = person.tier && this.camp.level >= PLANS.stone.level && (this.workshops.get('builder').fund || 0) >= PLANS.stone.price;
      const available = (wall, i) => !wall.temporary && wall.gateId === undefined && !this.planAt(i) &&
        this.workApproach(person, { cell: i }, access);
      let repair = null, strengthen = null, repairDistance = Infinity, upgradeDistance = Infinity;
      for (const [i, wall] of this.walls) {
        const damage = wall.rank * 6 - wall.hp, d = distance(person, wall);
        if (damage > 0 && d < repairDistance && available(wall, i)) {
          repair = { ...center(i), cell: i, kind: 'repair', seconds: 3, cost: Math.min(balance, Math.ceil(damage / 3)) };
          repairDistance = d;
        } else if (upgrade && wall.rank < 3 && damage <= 0 && d < upgradeDistance && available(wall, i)) {
          strengthen = { ...center(i), cell: i, kind: 'stone', seconds: PLANS.stone.seconds, cost: PLANS.stone.price };
          upgradeDistance = d;
        }
      }
      const job = repair || strengthen;
      if (!job) return null;
      Object.assign(job, { auto: true, funded: true, worker: person.id, work: 0 });
      this.spendMaintenance(job);
      this.plans.set(job.cell, job);
      return job;
    }

    queueCleanup(person) {
      person.cleanupWait = 0.9;
      const access = this.nav.field(cell(person.x, person.y), false, true);
      let target = null, best = Infinity;
      for (const tile of [...this.map.brush, ...this.map.ruins]) {
        if (this.planAt(tile) || this.farmTiles.has(tile) || this.claimed.has(tile)) continue;
        const at = center(tile);
        const d = distance(person, at);
        if (d >= best || !this.inTerritory(at) || !this.workSides(tile).some(side => access[side] >= 0)) continue;
        target = { ...at, cell: tile, kind: 'clear', seconds: this.map.brush.has(tile) ? 4 : 7, work: 0, cost: 0, worker: person.id, auto: true };
        best = d;
      }
      if (target) this.plans.set(target.cell, target);
      return target;
    }

    restSpot(point) {
      const plan = this.plans.get(cell(point.x, point.y));
      return plan?.kind === 'wall' ? this.camp : super.restSpot(point);
    }

    updateDefense() {
      if (this.defenseVersion === this.nav.version) return;
      this.defenseVersion = this.nav.version;
      this.defenseArea.clear();
      // walls close the camp off together with cliffs and sea; the ring only counts once no lair or spore nest is left inside it
      const cliffs = this.map.cliffs, queue = [this.camp.cell], seen = new Set(queue);
      for (let head = 0; head < queue.length; head++) {
        const i = queue[head], x = i % COLS, y = Math.floor(i / COLS);
        if (x === 0 || y === 0 || x === COLS - 1 || y === this.map.rows - 1) return;
        for (const next of [i - 1, i + 1, i - COLS, i + COLS]) {
          if (!seen.has(next) && !cliffs?.has(next) && !(this.walls.has(next) && this.nav.blocked(next))) { queue.push(next); seen.add(next); }
        }
      }
      const sources = [...this.map.nests, ...(this.satelliteNests || [])];
      if (sources.some(nest => seen.has(cell(nest.x, nest.y)) || nest.footprint?.some(i => seen.has(i)))) return;
      this.defenseArea = seen;
    }
  }

  root.LongNightSettlement = Settlement;
})(globalThis);
