(function (root) {
  'use strict';

  const { SIZE, COLS, center, cell, distance, overlaps } = root.LastStandMap;
  const { closest } = root.LongNightGeometry;
  const { ROLES, PROMOTION_HP, WORKSHOPS, BARRACKS_UPGRADE, PLANS, BANK_SITE, FOUNDATION_WORK, PARTS, TOOL_RANGE, MAX_CAMP_LEVEL, residentRecord,
    CAMP_UPGRADE_COSTS, WALL_RELOCATION_COST, WALL_BUILD_RATE, FARM_SIZE, FARM_CYCLE, FARM_UPGRADES, TOWER_RANKS } = root.LongNightRules;
  const TERRITORY = [140, 260, 340, 460, 580];
  const FARM_SPACING = 3 * SIZE;
  const workOrders = new WeakMap();

  class Settlement extends root.LongNightSimulation {
    get territory() { return TERRITORY[this.camp.level]; }

    inTerritory(point, margin = 0) {
      return Math.max(Math.abs(point.x - this.camp.x), Math.abs(point.y - this.camp.y)) <= this.territory + margin;
    }

    openConstruction() { this.togglePanel('construction'); }

    togglePanel(panel) {
      this.setPanel(this.sidePanel === panel ? null : panel);
    }

    setPanel(panel) {
      if (this.sidePanel === panel) return;
      this.sidePanel = panel;
      this.buildMode = null;
      if (panel) this.nightPostAiming = false;
    }

    buildWall(point) {
      if (this.buildMode?.startsWith('promote:')) return this.promote(this.buildMode.slice(8), point);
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

    gateTiles(i, at) {
      const col = i % COLS;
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

    canUpgradeTower(tower, tile) {
      const rule = TOWER_RANKS[(tower.rank || 1) + 1];
      return rule && this.camp.level >= rule.level && !this.planAt(tile);
    }

    workshopLock(kind) {
      const rule = WORKSHOPS[kind];
      if (this.camp.level < rule.level) return rule.level + ' 级营地解锁';
      if (rule.needsRelic && !this.parts.explore) return '先将引龙古符带回营地';
      return null;
    }

    planPrice(kind, rule = PLANS[kind]) {
      const discounted = (kind === 'wall' || kind === 'gate') && this.residents.some(p => p.hp > 0 && p.role === 'builder' && p.tier);
      return rule.price - (discounted ? 1 : 0);
    }

    inspectPlacement(kind, point, origin = this.player) {
      let i = cell(point.x, point.y);
      const workshop = WORKSHOPS[kind];
      let rule = kind === 'bank' ? BANK_SITE : kind === 'barracksUpgrade' ? BARRACKS_UPGRADE : workshop || PLANS[kind];
      const invalid = problem => ({ i, problem });
      if (i < 0 || i >= this.nav.length) return invalid('地块超出地图边界');
      if (kind === 'clear' || kind === 'stone') i = this.walls.get(i)?.gateId ?? i;
      if (kind === 'farm') {
        const selected = [...this.farms.values()].find(p => this.square(p.cell, FARM_SIZE).includes(i));
        if (selected) i = selected.cell;
      }
      const at = center(i);
      if (!this.exploration.has(at)) return invalid('该地块尚未探索');
      if (distance(origin, at) > 168) return invalid('离地块太远');
      if (this.planAt(i)) return invalid('已有施工规划，按 C 取消');
      if (!rule || this.camp.level < rule.level) return invalid('营地等级不足');
      if (kind === 'bank') {
        if (this.bank) return invalid('商人银行已开业');
        if (!this.bankPending) return invalid('需要护送富商回营');
        if (!this.inTerritory(at)) return invalid('银行须建在标记领地内');
      }
      if (workshop) {
        const locked = this.workshopLock(kind);
        if (locked) return invalid(locked);
        if (this.workshops.has(kind)) return invalid('工坊已建成');
        if ([...this.plans.values()].some(p => p.kind === kind)) return invalid('这种工坊已安排施工');
        if (!this.inTerritory(at)) return invalid('工坊须建在标记领地内');
      }
      if (kind === 'siege' && (this.siegeCart || [...this.plans.values()].some(p => p.kind === 'siege'))) return invalid('已有一辆攻城车');
      const wall = this.walls.get(i), field = this.farms.get(i);
      if (wall?.temporary) return invalid('临壁会自行消散');
      let tiles, targetRank;
      if (kind === 'stone') {
        if (!wall || wall.rank >= 3 || !this.residents.some(p => p.hp > 0 && p.role === 'builder' && p.tier)) return invalid('需要高级建筑师和可升级的城墙或营门');
      } else if (kind === 'clear') {
        if (!wall && !this.map.ruins.has(i) && !this.map.brush.has(i)) return invalid('这里没有可清理的杂物');
      } else if (kind === 'gate') {
        tiles = this.gateTiles(i, at);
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
      } else if (kind === 'barracksUpgrade') {
        const barracks = this.workshops.get('warrior');
        if (barracks?.cell !== i) return invalid('请在已有兵营上确认升级');
        if (barracks.rank >= 2) return invalid('兵营已升阶');
      } else if (kind === 'farm') {
        if (!field || field.buildLeft > 0) return invalid('需要一座已建好的农舍');
        targetRank = field.rank + 1;
        rule = FARM_UPGRADES[targetRank];
        if (!rule) return invalid('农舍已升至三级');
        if (this.camp.level < rule.level) return invalid('需要 ' + rule.level + ' 级营地');
        tiles = this.square(i, FARM_SIZE);
      } else if (this.nav.blocked(i) || this.walls.has(i) || this.claimed.has(i) || this.farmTiles.has(i)) return invalid('地块已被占用');
      const cost = this.planPrice(kind, rule);
      const crystalCost = rule.crystalCost || 0;
      if (this.coins < cost) return invalid('金币不足');
      if (this.tokens < crystalCost) return invalid('需要 ' + crystalCost + ' 枚魔晶');
      return { i, cost, crystalCost, tiles, targetRank, seconds: workshop ? 6 : rule.seconds };
    }

    plan(kind, point, origin = this.player) {
      const { i, cost, crystalCost, problem, tiles, targetRank, seconds } = this.inspectPlacement(kind, point, origin);
      if (problem) return this.notice(problem);
      if (kind === 'bank') return this.openBankAt(i);
      const workshop = WORKSHOPS[kind];
      const job = { ...center(i), cell: i, kind, cost, work: 0, seconds };
      if (tiles) job.tiles = tiles;
      if (targetRank) job.targetRank = targetRank;
      if (crystalCost) job.crystalCost = crystalCost;
      this.coins -= cost;
      this.tokens -= crystalCost;
      if (workshop?.level === 0) this.finishPlan(job);
      else {
        this.plans.set(i, job);
        const name = kind === 'barracksUpgrade' ? BARRACKS_UPGRADE.name : (workshop || PLANS[kind]).name;
        this.notice('已规划' + name + '，等待建筑师施工');
      }
      if (workshop || kind === 'barracksUpgrade') this.buildMode = null;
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
      if (distance(this.player, point) > 170) return;
      const i = cell(point.x, point.y), job = this.planAt(this.walls.get(i)?.gateId ?? i);
      if (!job) return;
      this.refundPlan(job);
      this.plans.delete(job.cell);
    }

    selectWorkshop(kind) {
      const locked = this.workshopLock(kind);
      if (locked) return this.notice(locked);
      if ([...this.plans.values()].some(p => p.kind === kind)) return this.notice('这种工坊已安排施工');
      this.sidePanel = 'workshops';
      this.buildMode = kind;
      this.messageTimer = 0;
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

    get maintenanceFund() { return this.workshops.get('builder')?.fund || 0; }

    openMaintenance() {
      const shop = this.workshops.get('builder');
      if (!shop || (!this.nearCamp && distance(this.player, shop) >= TOOL_RANGE)) return this.notice('靠近木匠棚或主营地后预存');
      this.openModal('maintenance');
    }

    openWallRelocation() {
      const shop = this.workshops.get('builder');
      if (!shop || (!this.nearCamp && distance(this.player, shop) >= TOOL_RANGE)) return this.notice('靠近木匠棚或主营地后迁墙');
      this.wallRelocation = this.planWallRelocation();
      this.openModal('wallRelocation');
    }

    planWallRelocation() {
      const moves = [], reused = [], upgrades = new Map();
      if (this.camp.level === 0) return { moves, reused, upgrades };
      const edge = (this.territory - SIZE / 2) / SIZE, border = new Set();
      for (let offset = -edge; offset <= edge; offset++) {
        for (const side of [-edge, edge]) {
          border.add(this.camp.cell + side * COLS + offset);
          border.add(this.camp.cell + offset * COLS + side);
        }
      }
      const ordinary = (tile, wall) => !wall.temporary && !wall.gate && wall.gateId === undefined && !this.planAt(tile);
      const free = new Set([...border].filter(tile => !this.walls.has(tile) && !this.claimed.has(tile) &&
        !this.farmTiles.has(tile) && !this.map.nestCells.has(tile) && !this.planAt(tile)));
      const ranked = new Map([...border].filter(tile => this.walls.has(tile) && ordinary(tile, this.walls.get(tile)))
        .map(tile => [tile, this.walls.get(tile).rank]));
      const sources = [...this.walls].filter(([tile, wall]) => this.inTerritory(wall, -SIZE) && ordinary(tile, wall))
        .sort((a, b) => b[1].rank - a[1].rank);
      for (const [from, wall] of sources) {
        const dx = wall.x - this.camp.x, dy = wall.y - this.camp.y;
        const scale = edge * SIZE / Math.max(Math.abs(dx), Math.abs(dy), 1);
        const target = { x: this.camp.x + dx * scale, y: this.camp.y + dy * scale };
        const byDistance = (a, b) => distance(center(a), target) - distance(center(b), target);
        if (free.size) {
          const [to] = [...free].sort(byDistance);
          free.delete(to);
          ranked.set(to, wall.rank);
          moves.push({ from, to });
          continue;
        }
        const candidates = [...ranked.keys()].filter(tile => ranked.get(tile) < 3).sort(byDistance);
        if (candidates.reduce((capacity, tile) => capacity + 3 - ranked.get(tile), 0) < wall.rank) continue;
        let material = wall.rank;
        for (const tile of candidates) {
          const rank = ranked.get(tile), invested = Math.min(material, 3 - rank);
          ranked.set(tile, rank + invested);
          upgrades.set(tile, rank + invested);
          material -= invested;
          if (!material) break;
        }
        reused.push(from);
      }
      return { moves, reused, upgrades };
    }

    relocateWalls() {
      if (this.modal !== 'wallRelocation') return;
      const { moves, reused, upgrades } = this.planWallRelocation();
      if (!moves.length && !reused.length) return;
      if (this.coins < WALL_RELOCATION_COST) return this.notice('迁墙需要 ' + WALL_RELOCATION_COST + ' 金币');
      for (const { from, to } of moves) {
        this.walls.set(to, { ...this.walls.get(from), ...center(to) });
        this.walls.delete(from);
        this.map.ruins.delete(to);
        this.map.brush.delete(to);
      }
      for (const tile of reused) this.walls.delete(tile);
      for (const [tile, rank] of upgrades) {
        const wall = this.walls.get(tile);
        Object.assign(wall, { rank, hp: Math.min(rank * 6, wall.hp + (rank - wall.rank) * 6) });
      }
      this.coins -= WALL_RELOCATION_COST;
      this.nav.invalidate();
      this.moveOutOfWalls(moves.map(move => move.to));
      this.wallRelocation = null;
      this.modal = null;
      this.notice('迁到边界 ' + moves.length + ' 段墙 · 回用 ' + reused.length + ' 段');
    }

    depositMaintenance(amount) {
      const shop = this.workshops.get('builder');
      if (!shop || this.modal !== 'maintenance' || ![5, 10].includes(amount)) return;
      if (this.coins < amount) return this.notice('预存需要 ' + amount + ' 金币');
      this.coins -= amount;
      shop.fund = this.maintenanceFund + amount;
      this.notice('已预存 ' + amount + ' 金币用于维护');
    }

    refundPlan(job) {
      if (job.crystalCost) this.tokens += job.crystalCost;
      if (job.funded) {
        const shop = this.workshops.get('builder');
        if (shop) { shop.fund = this.maintenanceFund + job.cost; return; }
      }
      this.coins += job.cost;
    }

    promotionUnlocked(role) {
      const rule = ROLES[role].promotion;
      return rule && this.camp.level >= rule.level &&
        (!rule.workshop || this.workshops.get(rule.workshop)?.rank >= rule.workshopRank);
    }

    canPromote(person) {
      return person.arrived && person.hp > 0 && !person.tier && this.inTerritory(person) && this.promotionUnlocked(person.role);
    }

    inspectPromotion(role, target) {
      const local = target ? distance(this.player, target) < 168 : this.nearCamp;
      if (!local) return { problem: '请靠近目标居民' };
      if (!this.promotionUnlocked(role)) return { problem: '需要对应等级的营地设施' };
      const eligible = p => p.role === role && this.canPromote(p);
      const person = target ? closest(target, this.residents, (p, d) => eligible(p) && d < 42) : this.residents.find(eligible);
      if (!person) return { problem: '选择营地内可升级的' + ROLES[role].name };
      const cost = ROLES[role].promotion.cost;
      if (this.coins < cost) return { person, problem: '金币不足' };
      return { person, cost };
    }

    promote(role, target = null) {
      const { person, problem } = this.inspectPromotion(role, target);
      if (problem) return this.notice(problem);
      this.promoteResident(person);
    }

    promoteResident(person) {
      if (!this.canPromote(person)) return;
      const { cost } = ROLES[person.role].promotion;
      if (this.coins < cost) return this.notice('升阶需要 ' + cost + ' 金币');
      this.coins -= cost;
      person.tier = 1;
      person.hp += PROMOTION_HP;
      this.notice('已升级为高级' + ROLES[person.role].name);
    }

    upgrade() {
      if (!this.nearCamp) return this.notice('回到篝火旁升级营地');
      if (this.camp.level === MAX_CAMP_LEVEL) return this.repairCamp();
      const price = CAMP_UPGRADE_COSTS[this.camp.level];
      if (this.coins < price) return this.notice('需要 ' + price + ' 金币');
      this.coins -= price;
      this.camp.level++;
      this.camp.hp = this.camp.maxHp += 14;
      if (this.camp.level >= 2) this.buildCornerWalls();
      this.notice('营地升至 ' + this.camp.level + ' 级 · 可在木匠棚迁墙至新边界');
    }

    repairCamp() {
      if (!this.nearCamp || this.camp.level < 3) return this.notice('回到 3 级以上营地的篝火旁');
      if (this.camp.hp >= this.camp.maxHp) return this.notice('营地完好');
      if (this.coins < 7) return this.notice('修复营地需要 7 金币');
      this.coins -= 7;
      this.camp.hp = this.camp.maxHp;
      this.notice('营地已修复');
    }

    buildCornerWalls() {
      const edge = (this.territory - SIZE / 2) / SIZE;
      const long = Math.floor(edge / 2), short = Math.floor((edge - 1) / 2);
      const strip = new Set();
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const corner = this.camp.cell + sy * edge * COLS + sx * edge;
        strip.add(corner);
        const horizontal = sx === sy ? long : short, vertical = sx === sy ? short : long;
        for (let n = 1; n <= horizontal; n++) strip.add(corner - sx * n);
        for (let n = 1; n <= vertical; n++) strip.add(corner - sy * n * COLS);
      }

      this.herds = this.herds.filter(herd => {
        if (!strip.has(herd.cell)) return true;
        this.claimed.delete(herd.cell);
        return false;
      });
      const added = [];
      for (const i of strip) {
        if (this.walls.has(i) || this.claimed.has(i) || this.farmTiles.has(i)) continue;
        const job = this.planAt(i);
        if (job && !['clear', 'wall'].includes(job.kind) && !(job.kind === 'gate' && !job.tiles)) continue;
        if (job) { this.refundPlan(job); this.plans.delete(i); }
        this.map.ruins.delete(i);
        this.createWall(i, job?.kind === 'gate');
        added.push(i);
      }
      if (!added.length) return;
      this.nav.invalidate();
      this.moveOutOfWalls(added);
    }

    syncGates() {
      if (this.nav.gatesClosed === this.night) return;
      this.nav.gatesClosed = this.night;
      this.nav.invalidate();
      if (this.night) this.moveOutOfWalls([...this.walls].filter(([, wall]) => wall.gate).map(([i]) => i));
    }

    moveOutOfWalls(added) {
      if (!added.length) return;
      for (const actor of [this.player, ...this.residents, ...this.enemies, this.siegeCart, ...this.herds.map(h => h.animal)]) {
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
      } else if (kind === 'barracksUpgrade') {
        const barracks = this.workshops.get('warrior');
        this.plans.delete(i);
        if (barracks?.cell !== i || barracks.rank >= 2) {
          this.refundPlan(job);
          return this.notice('兵营状态已变更，退还升级费');
        }
        barracks.rank = 2;
        return this.notice('兵营已升为高级兵营');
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
      } else if (kind === 'siege') this.siegeCart = { ...center(i), cooldown: 0, hp: 34, maxHp: 34 };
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

    farmFits(i, limit) {
      const middle = this.farmCenter(i);
      for (const farm of this.farms.values()) {
        const other = this.farmCenter(farm.cell);
        if (Math.max(Math.abs(middle.x - other.x), Math.abs(middle.y - other.y)) < FARM_SPACING) return false;
      }
      return this.square(i, FARM_SIZE).every(tile => {
        const at = center(tile);
        const radius = Math.max(Math.abs(at.x - this.camp.x), Math.abs(at.y - this.camp.y));
        return radius > TERRITORY[0] && radius <= limit &&
          !this.nav.blocked(tile) && !this.walls.has(tile) && !this.claimed.has(tile) &&
          !this.farmTiles.has(tile) && !this.planAt(tile);
      });
    }

    establishFarm(person) {
      const limit = this.territory - SIZE;
      const edge = Math.floor(limit / SIZE);
      const access = this.nav.field(this.camp.cell, false, true);
      const village = closest(this.camp, this.farms.values());
      let site = null, best = Infinity;
      for (let y = -edge; y < edge; y++) for (let x = -edge; x < edge; x++) {
        const tile = this.camp.cell + y * COLS + x;
        if (access[tile] < 0 || !this.farmFits(tile, limit)) continue;
        const middle = this.farmCenter(tile);
        const score = distance(middle, this.camp) + (village ? distance(middle, this.farmCenter(village.cell)) * 0.35 : 0);
        if (score >= best) continue;
        site = tile;
        best = score;
      }
      if (site === null) return null;
      const farm = { ...center(site), cell: site, owner: person.id, rank: 1, buildLeft: 6, work: 0 };
      this.farms.set(site, farm);
      for (const tile of this.square(site, FARM_SIZE)) { this.farmTiles.add(tile); this.map.brush.delete(tile); }
      return farm;
    }

    fieldwork(person, dt) {
      let farm = [...this.farms.values()].find(p => p.owner === person.id);
      if (!farm) {
        if (person.farmSearchAt > this.clock) return;
        person.farmSearchAt = this.clock + 3;
        farm = [...this.farms.values()].find(p => !this.residents.some(r => r.id === p.owner && r.hp > 0));
        if (farm) farm.owner = person.id;
        else farm = this.establishFarm(person);
      }
      if (!farm) return;
      if (distance(person, farm) > 18) return this.travel(person, farm, 112, dt);
      if (farm.buildLeft > 0) {
        this.animateWork(person, 'build');
        farm.buildLeft = Math.max(0, farm.buildLeft - dt);
        return;
      }
      this.animateWork(person, 'farm');
      farm.work += dt;
      const { seconds, gold } = FARM_CYCLE[farm.rank];
      if (farm.work >= seconds) {
        farm.work = 0;
        person.carrying = gold;
      }
    }

    trade(person, dt) {
      const ws = closest(person, this.workshops.values(), station => ROLES[station.kind]?.cost && station.tools > 0);
      if (!ws) return super.workOrDefend(person, dt);
      if (distance(person, ws) > 14) return this.travel(person, ws, 113, dt);
      this.equipResident(person, ws);
    }

    equipResident(person, ws) {
      ws.tools--;
      person.role = ws.kind;
      person.hp = ROLES[person.role].hp;
      person.tier = 0;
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

    travelToWork(person, tile, dt) {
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
      this.travel(person, target, 115, dt);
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
      const upgrade = person.tier && this.camp.level >= PLANS.stone.level && balance >= PLANS.stone.price;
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
      this.workshops.get('builder').fund -= job.cost;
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
      const queue = [this.camp.cell], seen = new Set(queue);
      for (let head = 0; head < queue.length; head++) {
        const i = queue[head], x = i % COLS, y = Math.floor(i / COLS);
        if (x === 0 || y === 0 || x === COLS - 1 || y === this.map.rows - 1) return;
        for (const next of [i - 1, i + 1, i - COLS, i + COLS]) {
          if (!seen.has(next) && !(this.walls.has(next) && this.nav.blocked(next))) { queue.push(next); seen.add(next); }
        }
      }
      this.defenseArea = seen;
    }
  }

  root.LongNightSettlement = Settlement;
})(globalThis);
