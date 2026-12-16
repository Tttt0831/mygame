(function (root) {
  'use strict';

  const { COLS, SIZE, REALM_ROWS, CORNER_ROWS, center, cell, distance, clamp } = root.LastStandMap;
  const { angleTo, closest } = root.LongNightGeometry;
  const { ROLES, SPECIALTIES, COMBAT, fighterDamage, raidGuardCount, residentName, attackRange, MAX_CAMP_LEVEL, PRIEST_PROMOTION_COST, RIDING, HOURS, RAID_WARNING, CAMP_RANGE, CAMP_ALERT, CAMP_HEAL_PER_SECOND, REFUGEE_REST, REFUGEE_COST, PARTS,
    BANK_GOAL, MERCHANT_WORKERS, BOSS_DROP_LIMIT, WILDLIFE, huntReturnChance, STAFF_AWAKEN_COST, SPELLS, MAX_CHAPTER,
    CRYSTAL_PICKUP_RADIUS, CRYSTAL_PICKUP_FLIGHT, CRYSTAL_PICKUP_FLASH,
    WORKSHOPS, FARM_UPGRADES, TOWER_RANKS, TOOL_RANGE, residentMaxHp, residentIdentity, residentRecord } = root.LongNightRules;
  const { SHOT_HEIGHT } = root.LastStandArena;
  const threats = root.LastStandThreats;
  const expedition = root.LongNightExpedition;
  const nightDefense = root.LongNightDefense;
  const spellbook = root.LongNightSpells;
  const recruitment = root.LongNightRecruitment;
  const journey = root.LongNightJourney;
  const doom = root.LongNightDoom;
  const impact = root.LongNightImpact;

  const STAFF_ASLEEP = '法杖尚未唤醒 · 回篝火旁用魔晶唤醒后才能攻击';

  class Realm extends root.LongNightFortifications {
    constructor(canvas, storage = null) {
      super(canvas);
      this.storage = storage;
      this.saveSlot = 0;
      this.saveSlots = [];
      this.casualties = [];
      this.tutorial = null;
      this.staff = 0;
      this.magic = 0;
      this.staffAwake = false;
      this.learnedSpells = {};
      this.spellRanks = {};
      this.spellSlots = { KeyQ: 'KeyQ', KeyE: 'KeyE' };
      this.hasMount = false;
      this.resetRuntime();
      this.state = 'menu';
      this.checkpoint = this.readCheckpoint();
    }

    resetRealm(team) {
      super.resetSimulation(team);
      threats.edgeNests(this.map);
      if (this.stage?.lairOnly) this.keepSingleLair();
      this.stageClear = 0;
      this.clearedStage = 0;
      this.caveFelled = false;
      this.nav.invalidate();
      this.residents.forEach((p, i) => {
        p.name = residentIdentity(team[i]);
        if (team[i].stats) p.stats = { ...team[i].stats };
        p.tier = team[i].tier || 0;
        p.specialty = team[i].specialty;
        p.hp = residentMaxHp(p);
        p.counted = true;
      });
      this.tokens = this.keptTokens || 0;
      this.map.materials[0].name = PARTS.explore;
      this.claimed = new Set([this.camp.cell, ...this.map.materials.map(p => p.cell),
        ...this.map.nests.flatMap(n => [...n.footprint, ...n.entrances.map(p => cell(p.x, p.y))])]);
      this.map.occupied = this.claimed;
      this.workshops = new Map();
      this.plans = new Map();
      this.farms = new Map();
      this.farmTiles = new Set();
      this.towers = new Map();
      this.herds = [];
      this.huntClaims = new WeakMap();
      this.parts = {};
      this.exploreCargo = false;
      this.relocations = 0;
      this.rescues = 0;
      this.deaths = 0;
      this.bossWins = 0;
      this.bloodGiantDay = 0;
      this.bloodWave = { wait: 7, left: 0, sent: 0 };
      this.merchantSite = null;
      this.bank = null;
      this.bankPending = false;
      this.foundation = null;
      this.siegeCarts = [];
      this.siegeLevel = 1;
      this.satelliteNests = threats.cornerSatellites(this.map);
      for (const site of this.satelliteNests) this.claimed.add(site.cell);
      this.startedAt = 0;
      this.openingWaves = 0;
      for (let i = 0; i < 3; i++) this.replaceRefugees();
      this.mountSite = this.hasMount ? null : this.findMountSite();
      this.seedWildlife();
      this.map.brush = this.seedBrush();
      if (this.stage?.lairOnly && this.map.refugees.length) this.exploration.reveal(this.map.refugees[0]);
      if (this.stage) journey.updateGuide(this);
    }

    // story chapter 1: only one small lair stays on the map, without the spore nest beside it
    keepSingleLair() {
      const lair = this.map.nests.find(nest => nest.minor);
      if (!lair) return;
      for (const nest of this.map.nests) if (nest !== lair) for (const id of nest.footprint) this.map.nestCells.delete(id);
      this.map.nests = [lair];
      this.map.cornerSatellites = [];
    }

    // the rules of the current story chapter; old campaigns (no `story` flag) and the tutorial have none
    get stage() { return this.story && !this.tutorial ? root.LongNightRules.STORY_STAGES[this.chapter] || null : null; }

    get campCap() { return this.stage?.campMax || MAX_CAMP_LEVEL; }

    get maxChapter() { return this.story ? root.LongNightRules.STORY_CHAPTERS : MAX_CHAPTER; }

    // which boss guards a main cave: the story chapter may name one, otherwise it follows the cave's number
    bossProfile(nest) {
      const index = this.stage?.caveBoss ?? (nest.id - 1) % threats.BOSSES.length;
      return threats.BOSSES[index];
    }

    // the goals that are checked every frame (the lair boss and the dragon end their chapters themselves)
    stageGoalMet() {
      const goal = this.stage?.goal;
      if (goal === 'bloodMoon') return this.day > root.LongNightRules.BLOOD_CYCLE && !this.night;
      if (goal === 'relicCave') return !!this.parts.explore && !!this.caveFelled;
      if (goal === 'battle') return !!this.parts.battle;
      return false;
    }

    // progress shown under the goal in the top bar
    stageProgress() {
      const goal = this.stage?.goal, mark = done => done ? '✓' : '…';
      if (goal === 'lairBoss') return this.stageClear ? '已完成' : '远征小型魔窟';
      if (goal === 'bloodMoon') return '第 ' + Math.min(this.day, 6) + ' / 6 日';
      if (goal === 'relicCave') return '古符 ' + mark(this.parts.explore) + ' · 主巢 ' + mark(this.caveFelled);
      if (goal === 'battle') {
        if (this.parts.battle) return '已到手';
        if (this.loot.some(item => item.kind === 'battle')) return '心核已掉落 · 前往拾取';
        if (this.raid?.final && !this.raid.returning && this.raid.stage === 'siege') return '摧毁主巢核心';
        return '赢下主巢决战';
      }
      return '';
    }

    // the stage's boss is down: everyone still alive goes through to the next chapter like an evacuation
    completeStage() {
      const living = this.residents.filter(person => person.hp > 0);
      const garrison = [...this.towers.values()].flatMap(tower => tower.garrison ? [tower.garrison] : []);
      this.safe.push(...[...living, ...garrison].map(person => ({ ...residentRecord(person), merchant: false })));
      this.rescued = living.length + garrison.length;
      this.clearedStage = this.chapter;
      this.stageClear = 0;
      this.keptTokens = this.tokens;
      this.raid = null;
      this.state = this.chapter >= this.maxChapter ? 'won' : 'safe';
      this.modal = null;
      this.selected.clear();
      this.page = 0;
      this.clearInput();
      this.saveCheckpoint();
    }

    resetRuntime() {
      super.resetRuntime();
      this.journey = journey.reset();
      this.doom = null;
      this.shake = this.hitStop = 0;
      this.sfx = [];
      this.speed = 1;
      this.dangerLeft = 0;
      this.dawnReport = this.guideTask = this.completedTask = this.soundCue = null;
      this.goldFlights = [];
      this.clinks = [];
      this.inspectedWall = null;
      this.buildMode = null;
      this.farmPlotPrompt = false;
      this.farmPlotAsked = 0;
      this.sidePanel = null;
      this.inspectedResident = null;
      this.personnelRole = null;
      this.personnelTab = 'staff';
      this.personnelSelection = null;
      this.lostReason = '';
      this.saveDue = false;
      this.defenseArea = new Set();
      this.wallChain = null;
      this.defenseVersion = -1;
      this.fortClosed = this.fortPreview = null;
      this.wallHistory = [];
      this.wallSnap = true;
      this.wallAlerts = new Map();
      this.spells = [];
      this.elemental = null;
      this.selectedSpell = 'KeyQ';
      this.spellTimers = {};
      this.crystalPickups = [];
      this.staffCooldown = 0;
      this.ashFields = [];
      this.specialtyTarget = null;
      this.nightPost = null;
      this.nightPostAiming = false;
    }

    // New chapters use the corner layout (camp in a cliff-backed corner); 'classic' keeps the centred camp.
    get regionLayout() { return this.stage?.lairOnly ? 'corner' : this.layout || 'corner'; }

    get regionRows() { return this.regionLayout === 'corner' ? CORNER_ROWS : REALM_ROWS; }

    get enemyPressure() { return threats.pressure(this.day, this.phase); }

    get enemyCapacity() { return Math.ceil(84 * this.enemyPressure); }

    enemyLimit(nest) { return this.enemyCapacity + (nest && expedition.active(this, nest) ? 24 : 0); }

    get reviveCost() { return 5 + this.deaths * 6; }

    get materialCount() { return Object.values(this.parts).filter(Boolean).length; }

    get assembled() { return this.materialCount === 4; }

    get playerPace() {
      const pace = this.galloping ? RIDING.gallop : this.hasMount ? RIDING.pace : RIDING.onFoot;
      return pace * (this.inAsh(this.player) ? 0.65 : 1);
    }

    get mountStamina() { return this.player.stamina ?? RIDING.endurance; }

    get professionCount() { return this.residents.filter(p => p.hp > 0 && p.arrived && p.role !== 'resident').length; }

    get bankLocation() {
      return this.bank?.site ?? (this.bank && { x: this.camp.x - 67, y: this.camp.y - 67 });
    }

    get nearBank() {
      return this.bank && (distance(this.player, this.bankLocation) < TOOL_RANGE || !this.bank.site && this.nearCamp);
    }

    inAsh(unit) { return this.ashFields.some(field => field.time > 0 && distance(unit, field) < field.size); }

    get staffInterval() { return (65 - 4 * this.magic) / 100; }

    get staffDamage() { return (this.staffAwake ? 2 : 1) + this.staff; }
    clearInput() {
      super.clearInput();
      this.spellAiming = null;
      this.galloping = false;
    }

    chooseSite(min, max, preferredAngle = null, outside = false, fallbackExtra = 240) {
      const available = this.nav.field(this.camp.cell, false, true);
      const matches = (i, lower, upper) => {
        const p = center(i), d = distance(p, this.camp);
        return d >= lower && d <= upper && (!outside || !this.inTerritory(p)) && !this.nav.blocked(i) && !this.claimed.has(i) &&
          !this.farmTiles.has(i) && !this.walls.has(i) && !this.planAt(i) && available[i] >= 0 && !this.map.nests.some(n => distance(n, p) < 175);
      };
      for (let n = 0; n < 56; n++) {
        // on the corner map look mostly toward the open land in front of the camp
        const facing = this.map.facing;
        const turn = preferredAngle !== null ? preferredAngle + (Math.random() - 0.5) * 1.1
          : facing === undefined ? Math.random() * Math.PI * 2 : facing + (Math.random() - 0.5) * Math.PI * 1.1;
        const range = min + Math.random() * (max - min);
        const i = cell(this.camp.x + Math.cos(turn) * range, this.camp.y + Math.sin(turn) * range);
        if (i >= 0 && matches(i, min, max)) return { ...center(i), cell: i };
      }
      for (let i = 0; i < this.nav.length; i++) if (matches(i, min, max + fallbackExtra)) return { ...center(i), cell: i };
      return null;
    }

    findMountSite() {
      const trail = this.map.refugees[0];
      const heading = trail ? angleTo(this.camp, trail) : null;
      const site = this.chooseSite(RIDING.siteMin, RIDING.siteMax, heading, true, 0) ||
        this.chooseSite(RIDING.legacyNear, 820, null, true, 0);
      if (site) this.claimed.add(site.cell);
      return site;
    }

    mountHorse() {
      if (this.hasMount || !this.mountSite || distance(this.player, this.mountSite) >= 62) return;
      if (this.coins < RIDING.cost) return this.notice('上马需要 ' + RIDING.cost + ' 金币');
      this.coins -= RIDING.cost;
      this.claimed.delete(this.mountSite.cell);
      if (this.tracked?.cell === this.mountSite.cell) this.tracked = null;
      this.mountSite = null;
      this.hasMount = true;
      this.player.stamina = RIDING.endurance;
      this.player.mountResting = false;
      this.player.mountAngle = this.player.angle;
      this.notice(this.touchMode ? '已上马 · 摇杆推到外圈可疾驰' : '已上马 · 按住 Shift 可疾驰');
    }

    // The first three refugee camps: spread around the camp, or fanned across the open land on the corner map.
    firstRefugeeAngle(n) {
      const facing = this.map.facing;
      return facing === undefined ? n * Math.PI * 2 / 3 : facing + (n - 1) * Math.PI / 3;
    }

    replaceRefugees(old = null) {
      const range = old ? Math.min(1010, Math.max(this.territory + 35, 325 + this.relocations * 44)) : 190;
      const first = this.stage?.lairOnly && !old && !this.map.refugees.length;
      const place = first && this.chooseSite(165, 220, this.map.facing, false, 0) || this.chooseSite(range, range + (old ? 205 : 110), old ? null : this.firstRefugeeAngle(this.map.refugees.length), !!old);
      if (!place) return;
      if (old) {
        this.claimed.delete(old.cell);
        this.map.refugees.splice(this.map.refugees.indexOf(old), 1);
        if (this.tracked && this.tracked.cell === old.cell) this.tracked = null;
        this.relocations++;
      }
      this.claimed.add(place.cell);
      this.map.refugees.push({ ...place, remaining: 3, ready: 0, waitingFor: null });
    }

    seedWildlife() {
      for (const [kind, { sites, min, max }] of Object.entries(WILDLIFE)) {
        const count = this.stage?.rule === 'ash' ? Math.ceil(sites / 2) : sites;
        for (let i = 0; i < count; i++) {
          const starter = this.stage?.lairOnly && kind === 'rabbit' && !i;
          const p = starter && this.chooseSite(235, 295, this.map.facing, true, 0) || this.chooseSite(min, max, null, false, 0);
          if (!p) continue;
          this.claimed.add(p.cell);
          this.herds.push({ ...p, kind, cooldown: 0, decay: 9, animal: this.makeAnimal(p, kind) });
        }
      }
    }

    seedBrush() {
      const brush = new Set();
      for (let i = 0; i < this.nav.length; i++) {
        const x = i % COLS, y = Math.floor(i / COLS);
        if ((x * 93 + y * 183 + (x ^ y) * 97) % 127 % 12 !== 4 ||
            this.nav.blocked(i) || this.walls.has(i) || this.claimed.has(i) || this.planAt(i) || this.farmTiles.has(i)) continue;
        const p = center(i);
        if (distance(p, this.camp) > 66 && Math.abs(p.x - this.camp.x) >= 22 &&
            Math.abs(p.y - this.camp.y) >= 22) brush.add(i);
      }
      return brush;
    }

    makeAnimal(p, kind) { return { x: p.x, y: p.y, hp: WILDLIFE[kind].hp, kind, angle: 0, alarm: 0, wander: 0 }; }

    changePhase(phase) {
      super.changePhase(phase);
      if (this.night) journey.nightfall(this);
      if (this.night) doom.nightfall(this);
      this.wallAlerts.clear();
      if (!this.night) this.clearNightPost();
      this.syncGates();
      if (this.night) {
        this.openingWaves = 0;
        this.spawnClock = 24;
        this.raidFronts(phase).forEach((nest, index) => {
          nest.spawn = 7 + index * 4;
          nest.raidRosterIndex = 0;
        });
      }
      if (phase === 'blood') this.bloodWave = { wait: 7, left: 0, sent: 0 };
      if (this.night && this.raid && (!this.raid.final || this.raid.stage === 'approach')) {
        this.raid = null;
        this.tracked = this.camp;
        this.notice('天黑了，远征队随居民回营防守');
      }
      if (phase === 'blood') this.sendBloodGiant();
    }

    nextDay() {
      super.nextDay();
      journey.dawn(this);
      this.journey.scouted = false;
      const reward = this.creditBank();
      this.saveDue = true;
      this.notice(reward ? '天亮了 · 银行交付' + reward : '天亮了，居民恢复工作');
    }

    sendBloodGiant() {
      if (this.phase !== 'blood' || this.day < root.LongNightRules.BLOOD_CYCLE || this.bloodGiantDay === this.day || this.stage?.lairOnly) return;
      const nest = closest(this.camp, this.raidFronts('blood')) || closest(this.camp, this.map.nests, n => !n.minor);
      if (!nest || !threats.spawnCyclops(this, nest, this.camp, true)) return;
      this.bloodGiantDay = this.day;
      this.notice('独眼巨人从外围现身，正在向营地推进');
    }

    raidFronts(phase, until = 0) {
      // the small corner lairs keep to themselves: only main caves raid the camp
      const lairs = !!this.stage?.lairOnly;  // except in the first story chapter, where the lair is all there is
      const living = this.map.nests.filter(nest => (lairs || !nest.minor) && (nest.hp > 0 || (until > 0 && !nest.minor && nest.repair <= until)));
      if (phase === 'blood' || !living.length) return living;
      return [living[(this.day - 1) % living.length]];
    }

    get raidWarning() {
      if (!this.parts.explore) return null;
      if (this.night) return { phase: this.phase, fronts: this.raidFronts(this.phase) };
      if (this.phase !== 'day' || this.phaseLeft > RAID_WARNING) return null;
      const phase = root.LongNightRules.nightPhase(this.day);
      return { phase, fronts: this.raidFronts(phase, this.phaseLeft) };
    }

    // V, day or night (2026-12-13): with an order standing it is withdrawn and the troops go back to their
    // own work; without one they gather where the king stands (or at the fire when he is out past the camp).
    // In the nest battle it pulls the whole party to the king; T calls the expedition off.
    toggleDefense() {
      if (this.gathering) return this.notice('居民正在集结撤离');
      if (this.raid?.final && !this.raid.returning) return expedition.regroup(this, { x: this.player.x, y: this.player.y });
      if (!this.canIssueOrders) return;
      if (this.nightPost) {
        this.clearNightPost();
        return this.notice(this.night ? '已撤回指令，部队恢复自动守营' : '已撤回指令，部队恢复原任务');
      }
      if (!this.inspectNightPost(this.player).problem) return this.setNightPost(this.player);
      if (this.setNightPost(this.camp)) this.notice('部队回营防守 · 再按 V 恢复原任务');
    }

    // a standing order for the troops: right-click (or V) by day and by night, kept through dusk, dropped at dawn
    get canIssueOrders() { return !this.gathering && !(this.raid?.final && !this.raid.returning); }
    get defending() { return !this.night && !!this.nightPost; }

    aimNightPost() {
      if (!this.canIssueOrders) return;
      this.setPanel(null);
      this.buildMode = null;
      this.nightPostAiming = !this.nightPostAiming;
    }

    clearNightPost() {
      this.nightPost = null;
      this.nightPostAiming = false;
    }

    inspectNightPost(point) {
      const i = cell(point.x, point.y);
      if (i < 0 || i >= this.nav.length) return { i, problem: '请在地图内选定守位' };
      const at = center(i);
      if (!this.exploration.has(at)) return { i, problem: '请在已探索的地块布防' };
      if (!this.inTerritory(at, SIZE * 2) && !this.defenseArea.has(i)) return { i, problem: '守位须靠近营地或在围墙防区内' };
      if (this.nav.field(this.camp.cell, false, true)[i] < 0) return { i, problem: '守位需要可供居民通行的地块' };
      return { i, point: at };
    }

    setNightPost(point) {
      if (!this.canIssueOrders) return;
      const { problem, point: post } = this.inspectNightPost(point);
      if (problem) return this.notice(problem);
      if (!this.residents.some(p => p.arrived && p.hp > 0 && ['warrior', 'archer', 'priest'].includes(p.role))) {
        return this.notice('营地还没有可调动的战士、弓箭手或牧师');
      }
      this.nightPost = post;
      this.nightPostAiming = false;
      this.notice(point === this.player ? '部队向国王所在处集结 · 再按 V 撤回' : '部队正在前往指定位置 · V 撤回');
      return true;
    }

    destroyNest(nest) {
      const dropsHeart = this.stage?.goal === 'battle' && !nest.minor && !this.coreDefended(nest) &&
        !this.parts.battle && !this.loot.some(item => item.kind === 'battle');
      nest.hp = 0;
      nest.repair = 360;
      nest.healDelay = 0;
      nest.alert = nest.reinforced = false;
      nest.coreOpen = nest.counterattack = nest.occupied = false;
      nest.firstGuardDefeated = false;
      if (nest.minor) {
        this.loot.push({ x: nest.x, y: nest.y, kind: 'tokens', amount: threats.MINOR_LAIR.crystals });
        return this.notice('小型魔窟已摧毁 · 掉落 ' + threats.MINOR_LAIR.crystals + ' 枚魔晶');
      }
      this.caveFelled = true;
      if (dropsHeart) {
        const access = this.nav.field(this.camp.cell, false, true);
        const point = closest(this.player, nest.entrances, p => access[cell(p.x, p.y)] >= 0 && this.nav.open(p.x, p.y, 13, true)) || this.camp;
        const heart = { x: point.x, y: point.y, cell: cell(point.x, point.y), kind: 'battle', amount: 1 };
        this.loot.push(heart);
        this.tracked = heart;
        this.exploration.reveal(heart);
        return this.notice('主巢决战获胜 · 暮巢心核已掉落');
      }
      this.notice(this.map.nests.every(p => p.hp <= 0 || p.minor) ? '所有外围主巢已摧毁' : '已摧毁巢穴 ' + nest.id);
    }

    recruit(site, order = null) {
      if (!recruitment.ready(site)) { if (!order) this.notice('下一名难民尚未抵达'); return null; }
      if (this.coins < REFUGEE_COST) { if (!order) this.notice(`招募需要 ${REFUGEE_COST} 金币`); return null; }
      this.coins -= REFUGEE_COST;
      site.remaining--;
      const person = this.makeResident(site, 'resident');
      person.refugeeOrigin = site.cell;
      const event = this.journey.event;
      if (event?.kind === 'rescue' && event.tile === site.cell && !event.person) {
        event.person = person.id;
        event.accepted = true;
      }
      this.residents.push(person);
      site.waitingFor = person.id;
      if (order) this.notice('修道院已招募一名难民');
      else {
        this.tracked = this.camp;
        const peril = threats.refugeePeril(this, site);
        this.notice(peril ? `${peril}，护送难民安全回营` : '难民正在回营，沿途可以护送');
      }
      return person;
    }

    openMonastery() {
      const shop = this.workshops.get('priest');
      if (!shop || !this.nearCamp && distance(this.player, shop) >= TOOL_RANGE) return this.notice('靠近修道院或主营地后管理招募');
      recruitment.board(this, true);
      this.openModal('monastery');
    }

    openPersonnel(role) {
      if (!this.workshops.has(role)) return this.notice('需要建成对应职业工坊');
      this.personnelRole = role;
      this.personnelTab = 'staff';
      this.personnelSelection = null;
      this.openModal('personnel');
    }

    canManagePersonnel(role) {
      const shop = this.workshops.get(role);
      return !!shop && (this.nearCamp || distance(this.player, shop) < TOOL_RANGE);
    }

    personnelAvailable(person) {
      return this.residents.includes(person) && person.hp > 0 && person.arrived && this.inTerritory(person) && !this.gathering &&
        !this.raid?.team.includes(person) && !recruitment.member(this, person);
    }

    assignPersonnel(person, role) {
      if (!this.canManagePersonnel(role)) return this.notice('回到营地或靠近工坊后才能管理人员');
      if (!this.personnelAvailable(person) || person.role !== 'resident' || person.merchant) return this.notice('需要一名已回营的待转职居民');
      const shop = this.workshops.get(role);
      if (!shop.tools && !this.buyTool(role)) return;
      this.equipResident(person, shop);
      return true;
    }

    promotePersonnel(person) {
      if (!this.canManagePersonnel(person.role) || !this.personnelAvailable(person)) return this.notice('人员回营后可以升阶');
      if (person.role === 'priest') return this.upgradePriest(person, true);
      if (person.role === 'farmer') {
        const farm = [...this.farms.values()].find(p => p.owner === person.id);
        if (this.canUpgradeFarm(farm)) return this.plan('farm', farm, farm);
        return this.notice('需有一座可升阶的农舍');
      }
      const upgrade = root.LongNightRules.upgradeFor(person.role);
      if (upgrade) return this.notice(this.roleUpgraded(person.role) ? '已是高级' + ROLES[person.role].name :
        root.LongNightRules.WORKSHOP_UPGRADES[upgrade].name + '后全体' + ROLES[person.role].name + '自动升阶');
    }

    recordResidentLoss(person, reason = '阵亡') {
      if (!this.casualties.some(record => record.id === person.id)) {
        if (this.night) this.journey.night.losses++;
        this.casualties.push({ ...residentRecord(person), chapter: this.chapter, day: this.day, reason });
      }
    }

    depositRecruitment(amount) {
      const order = recruitment.board(this);
      if (!order || this.coins < amount) return this.notice('金币不足');
      this.coins -= amount;
      order.fund += amount;
    }

    withdrawRecruitment() {
      const order = recruitment.board(this);
      if (!order) return;
      this.coins += order.fund;
      order.fund = 0;
    }

    toggleRecruitment() {
      const order = recruitment.board(this);
      if (order) order.enabled = !order.enabled;
    }

    nearbyPromotion() {
      // promotions follow the workshop upgrades and branches follow the quotas; nothing to hand out one by one
      return null;
    }

    canHireFollower(person) {
      return person.role === 'warrior' && person.hp > 0 && distance(this.player, person) < 55 && !this.raid?.team.includes(person) &&
        !recruitment.member(this, person);
    }

    toggleFollower(person) {
      if (!this.canHireFollower(person)) return;
      if (!person.follow && this.coins < 2) return this.notice('跟随需要 2 金币');
      if (!person.follow) this.coins -= 2;
      person.follow = !person.follow;
    }

    interaction() {
      const p = this.player, pad = this.map.altar;
      if (pad && distance(p, pad) < 60) {
        const label = this.stage?.rule === 'endless' && this.journey.guardSeconds === null && !this.dragon ? '开启长夜 · 坚守 60 秒' :
          this.journey.guardSeconds > 0 ? '守住祭坛 · ' + Math.ceil(this.journey.guardSeconds) + ' 秒' :
          !this.dragon ? '召唤飞龙' : this.dragon.arrival > 0 ? '等候飞龙' : '飞龙撤离';
        return { kind: 'altar', label };
      }
      if (this.merchantSite && distance(p, this.merchantSite) < 81) return { kind: 'merchant', label: '营救富商 · 30 金' };
      const material = this.map.materials.find(m => !m.taken && distance(p, m) < 64);
      if (material) return { kind: 'material', site: material, label: '拾取' + PARTS.explore };
      const farm = closest(p, this.farms.values(), (site, d) =>
        d < TOOL_RANGE && this.exploration.has(site) &&
        (site.buildLeft > 0 || this.plans.get(site.cell)?.kind === 'farm' || this.canUpgradeFarm(site)));
      const farmDistance = farm ? distance(p, farm) : Infinity;
      const tower = closest(p, this.towers.values(), (site, d) =>
        d < TOOL_RANGE && this.exploration.has(site) && this.canUpgradeTower(site, cell(site.x, site.y)));
      const towerDistance = tower ? distance(p, tower) : Infinity;
      if (this.mountSite && distance(p, this.mountSite) < Math.min(farmDistance, towerDistance, 62)) return { kind: 'mount', label: '上马 · ' + RIDING.cost + ' 金' };
      const promote = this.nearbyPromotion();
      const promotionDistance = promote ? (promote === this.inspectedResident ? 0 : distance(p, promote)) : Infinity;
      const refugee = closest(p, this.map.refugees, (site, d) => d < 85);
      if (refugee && distance(p, refugee) <= Math.min(promotionDistance, farmDistance, towerDistance)) return { kind: 'recruit', site: refugee,
        label: recruitment.ready(refugee) ? `招募 · ${REFUGEE_COST} 金` : '等待难民' };
      if (this.nearCamp && this.exploreCargo) return { kind: 'return', label: '交付' + PARTS.explore };
      const shop = closest(p, this.workshops.values(), (ws, d) => d < TOOL_RANGE && ROLES[ws.kind]?.cost);
      const shopDistance = shop ? distance(p, shop) : Infinity;
      const bankDistance = this.bank && distance(p, this.bank.site || this.camp);
      if (this.nearBank && bankDistance < Math.min(shopDistance, promotionDistance, farmDistance, towerDistance)) return { kind: 'bank', label: '商人银行' };
      if (farm && farmDistance < Math.min(shopDistance, promotionDistance, towerDistance)) {
        if (farm.buildLeft > 0) return { kind: 'cancelFarm', site: farm, label: '取消农舍施工' };
        if (this.plans.get(farm.cell)?.kind === 'farm') return { kind: 'cancelFarm', site: farm, label: '取消农舍升级' };
        const rank = farm.rank + 1;
        const { price } = FARM_UPGRADES[rank];
        return { kind: 'farm', site: farm, cost: price, label: '农舍升 ' + rank + ' 级 · ' + price + ' 金' };
      }
      if (tower && towerDistance < Math.min(shopDistance, promotionDistance)) {
        const rank = (tower.rank || 1) + 1;
        const { price } = TOWER_RANKS[rank];
        return { kind: 'tower', site: tower, cost: price, label: '弓塔升 ' + rank + ' 级 · ' + price + ' 金' };
      }
      if (promote && promotionDistance <= shopDistance) {
        if (this.canUpgradePriest(promote)) return {
          kind: 'priestUpgrade', site: promote, cost: PRIEST_PROMOTION_COST, crystal: true, label: '晋升高级牧师 · ' + PRIEST_PROMOTION_COST + ' 魔晶'
        };
        const choices = this.specialtiesFor(promote);
        if (choices.length) {
          const cost = SPECIALTIES[choices[0]].cost;
          const crystal = promote.role === 'priest';
          return { kind: 'specialize', site: promote, cost, crystal, label: crystal ? '牧师分支转职' : '选择' + ROLES[promote.role].name + '专精' };
        }
      }
      if (!shop && this.nearCamp && this.bankPending) return { kind: 'bankSite', label: '开设商人银行' };
      if (!shop && this.nearCamp && !this.workshops.has('archer') && ![...this.plans.values()].some(p => p.kind === 'archer')) {
        return { kind: 'workshop', label: '建造猎弓工坊 · ' + WORKSHOPS.archer.price + ' 金' };
      }
      const soldier = closest(p, this.residents, u => this.canHireFollower(u));
      if (soldier && distance(p, soldier) < shopDistance) {
        return { kind: 'follower', site: soldier, label: soldier.follow ? '解除跟随' : '雇作随从 · 2 金' };
      }
      if (shop?.kind === 'builder') return { kind: 'maintenance', label: '木匠棚 · 维修设置' };
      if (shop?.kind === 'priest') return { kind: 'monastery', label: '修道院 · 招募与圣印' };
      if (shop) return { kind: 'personnel', role: shop.kind, label: WORKSHOPS[shop.kind].name + ' · 人员' };
      return null;
    }

    interact() {
      const action = this.interaction();
      if (!action) return;
      switch (action.kind) {
        case 'recruit': return this.recruit(action.site);
        case 'workshop': return this.selectWorkshop('archer');
        case 'personnel': return this.openPersonnel(action.role);
        case 'mount': return this.mountHorse();
        case 'maintenance': return this.openMaintenance();
        case 'monastery': return this.openMonastery();
        case 'farm': return this.plan('farm', action.site);
        case 'cancelFarm': return this.cancelPlan(action.site);
        case 'tower': return this.plan('tower', action.site);
        case 'priestUpgrade': return this.upgradePriest(action.site);
        case 'specialize': this.specialtyTarget = action.site; return this.openModal('specialty');
        case 'bank': return this.openBank();
        case 'bankSite': return this.selectBankSite();
        case 'material':
          action.site.taken = true; this.exploreCargo = true; this.tracked = this.camp;
          return this.notice('把' + PARTS.explore + '带回营地');
        case 'return':
          this.exploreCargo = false; this.exploration.radius = 8;
          this.notice('引龙古符已归营 · 解锁夜袭方位预警与更大探索范围');
          return this.collectPart('explore');
        case 'altar': return this.summon();
        case 'merchant': return this.recruitMerchant();
        case 'follower': return this.toggleFollower(action.site);
      }
    }

    recruitMerchant() {
      if (this.coins < 30) return this.notice('营救富商需要 30 金币');
      this.coins -= 30;
      const merchant = this.makeResident(this.merchantSite, 'resident');
      this.claimed.delete(this.merchantSite.cell);
      merchant.merchant = true;
      merchant.hp = residentMaxHp(merchant);
      this.residents.push(merchant);
      this.tracked = this.camp;
      this.merchantSite = null;
      this.notice('富商走得很慢，护送他回营');
    }

    selectBankSite() {
      if (this.bank) return this.openBank();
      if (!this.bankPending) return this.notice('先护送富商回营');
      const site = this.buildingSite('bank');
      if (site === null) return this.notice('营地旁没有空位');
      this.plan('bank', center(site));
    }

    openBankAt(tile) {
      this.bank = { site: { ...center(tile), cell: tile }, balance: 0, interest: 0, deposited: 0, settled: 0 };
      this.claimed.add(tile);
      this.bankPending = false;
      this.buildMode = null;
      this.notice('商人银行已开业 · 靠近可存款');
    }

    openBank() {
      if (!this.nearBank) return this.notice('靠近商人银行可存款');
      this.openModal('bank');
    }

    deposit() {
      if (!this.nearBank) return this.notice('靠近商人银行可存款');
      if (this.bank.deposited === this.day || this.coins < 10) return this.notice('每天可存入 10 金币，请检查可用金币');
      this.coins -= 10;
      this.bank.balance += 10;
      this.bank.deposited = this.day;
      this.notice('已存入 10 金币，清晨结息');
    }

    creditBank() {
      if (!this.bank || !this.bank.balance || this.bank.settled === this.day) return;
      this.bank.settled = this.day;
      const interest = Math.floor(this.bank.balance * 0.25);
      this.coins += interest;
      this.bank.interest += interest;
      if (!this.parts.patron && this.bank.interest >= BANK_GOAL) {
        this.collectPart('patron');
        return PARTS.patron;
      }
    }

    craftFoundation() {
      if (this.parts.craft || this.foundation) return;
      if (!this.nearCamp || this.camp.level < 3 || this.residents.filter(p => p.role === 'builder' && p.hp > 0).length < 2) return this.notice('需要 3 级营地与两名建筑师');
      this.foundation = { work: 0 };
      this.notice('建筑师开始打造' + PARTS.craft);
    }

    summon() {
      if (!this.map.altar || distance(this.player, this.map.altar) >= 60) return this.notice('靠近主营地的祭坛后互动');
      if (this.dragon) return this.evacuate();
      if (this.stage?.rule === 'endless') {
        if (this.journey.guardSeconds === null) {
          if (this.raid && !this.raid.returning) return this.notice('先召回远征队，再开启最后的长夜');
          this.journey.guardSeconds = 60;
          this.gathering = false;
          this.changePhase('blood');
          this.saveCheckpoint();
          return this.notice('最后的长夜 · 坚守 60 秒后在祭坛召龙');
        }
        if (this.journey.guardSeconds > 0) return this.notice('守住祭坛，等候召龙时机');
      }
      this.dragon = { arrival: 14, landing: this.dragonLanding() };
      this.gathering = true;
      this.clearNightPost();
      this.notice('飞龙已响应，居民开始集结');
    }

    dragonLanding() {
      const spots = [3, -3, 4, -4, 3 * COLS, -3 * COLS].map(offset => this.camp.cell + offset);
      let landing = spots[0], best = Infinity;
      for (const tile of spots) {
        let score = 0;
        for (let y = -1; y <= 1; y++) for (let x = -2; x <= 2; x++) {
          const i = tile + y * COLS + x;
          const weight = x === 0 && y === 0 ? 3 : 1;
          if (this.nav.blocked(i) || this.walls.has(i) || this.claimed.has(i) || this.farmTiles.has(i)) score += 4 * weight;
          else if (this.map.brush.has(i)) score += weight;
        }
        if (score < best) { best = score; landing = tile; }
      }
      return center(landing);
    }

    toggleGather() {
      if (!this.map.altar || this.dragon || this.journey.guardSeconds > 0) return;
      this.gathering = !this.gathering;
      if (this.gathering) this.clearNightPost();
      this.notice(this.gathering ? '全体向主营地集结' : '已取消集结');
    }

    evacuate() {
      if (this.dragon.arrival > 0) return this.notice('等候飞龙抵达');
      const people = this.boarded;
      if (people.length < this.residents.filter(p => p.hp > 0).length) return this.notice('还有居民在路上');
      const garrison = [...this.towers.values()].flatMap(tower => tower.garrison ? [tower.garrison] : []);
      this.safe.push(...[...people, ...garrison].map(person => ({ ...residentRecord(person), merchant: false })));
      this.rescued = people.length + garrison.length;
      this.keptTokens = this.tokens;
      this.state = this.chapter >= this.maxChapter ? 'won' : 'safe';
      this.modal = null;
      this.selected.clear();
      this.page = 0;
      this.clearInput();
      this.saveCheckpoint();
    }

    awakenStaff() {
      if (this.staffAwake) return;
      if (!this.nearCamp || this.tokens < STAFF_AWAKEN_COST) return this.notice('回到篝火旁并携带 ' + STAFF_AWAKEN_COST + ' 枚魔晶');
      this.tokens -= STAFF_AWAKEN_COST;
      this.staffAwake = true;
      this.notice('法杖已唤醒 · 普攻伤害提升');
    }

    evolve(kind) {
      if (kind !== 'staff' && kind !== 'magic') return;
      if (!this.staffAwake) return this.notice('先唤醒法杖');
      if (this[kind] >= 4) return this.notice('已强化至最高阶');
      const price = 5 + this[kind] * 3;
      if (this.tokens < price) return this.notice('需要 ' + price + ' 枚魔晶');
      this.tokens -= price;
      this[kind]++;
      this.notice(kind === 'staff' ? '法杖伤害提高至 ' + this.staffDamage : '法杖攻击间隔缩短至 ' + this.staffInterval + ' 秒');
    }

    specialtiesFor(person) {
      if (!person || this.camp.level < MAX_CAMP_LEVEL || person.specialty || !person.arrived ||
        person.hp <= 0 || !this.inTerritory(person) || !person.tier || person.role === 'priest' && !this.parts.explore) return [];
      return Object.keys(SPECIALTIES).filter(key => SPECIALTIES[key].role === person.role);
    }

    chooseSpecialty(key, person = this.specialtyTarget, fromPersonnel = false) {
      if (!this.specialtiesFor(person).includes(key)) return;
      if (fromPersonnel ? !this.canManagePersonnel(person.role) || !this.personnelAvailable(person) : distance(person, this.player) >= 56) return;
      if (!this.applySpecialty(person, key)) return;
      if (!fromPersonnel) this.modal = null;
    }

    applySpecialty(person, key) {
      const currency = person.role === 'priest' ? 'tokens' : 'coins';
      const { cost, name } = SPECIALTIES[key];
      if (this[currency] < cost) {
        this.notice(currency === 'coins' ? '金币不足' : '魔晶不足');
        return false;
      }
      this[currency] -= cost;
      person.hp = Math.max(1, person.hp + SPECIALTIES[key].hp - residentMaxHp(person));
      person.specialty = key;
      this.notice((person.name || '居民') + ' · 已转职为' + name);
      return true;
    }

    // ---- branch quotas (2026-12-11): the player sets how many of each branch they want; advanced
    // members at the camp are converted one at a time while the money lasts ----
    branchTarget(key) { return this.workshops.get(SPECIALTIES[key].role)?.branches?.[key] || 0; }

    branchCount(key) {
      const role = SPECIALTIES[key].role;
      let count = this.residents.filter(p => p.hp > 0 && p.specialty === key).length;
      if (role === 'archer') for (const tower of this.towers.values()) if (tower.garrison?.specialty === key) count++;
      return count;
    }

    setBranchTarget(key, delta) {
      const shop = this.workshops.get(SPECIALTIES[key].role);
      if (!shop) return;
      const branches = shop.branches ??= {};
      branches[key] = Math.max(0, Math.min(20, (branches[key] || 0) + delta));
      if (this.camp.level < MAX_CAMP_LEVEL) this.notice(SPECIALTIES[key].name + '名额已记下 · ' + MAX_CAMP_LEVEL + ' 级营地后开始转职');
      this.autoBranch();
    }

    cancelBuildMode() {
      if (this.buildMode === 'field') {
        this.farmPlotAsked = Math.max(0, this.farmPlotShortage);
        this.farmPlotPrompt = false;
        this.notice('已退出农舍选址 · 可从施工栏重新选择');
      }
      this.buildMode = null;
      this.wallChain = null;
    }

    promptFarmPlot() {
      const short = this.farmPlotShortage;
      if (short <= 0) {
        if (this.farmPlotPrompt && this.buildMode === 'field') this.buildMode = null;
        this.farmPlotPrompt = false;
        this.farmPlotAsked = 0;
        return;
      }
      if (short <= this.farmPlotAsked) {
        this.farmPlotAsked = short;
        return;
      }
      if (this.state !== 'playing' || this.modal || this.buildMode || this.spellAiming || this.nightPostAiming) return;
      this.farmPlotAsked = short;
      this.farmPlotPrompt = true;
      this.buildMode = 'field';
      this.notice(this.touchMode ? '新农民需要农舍 · 轻触空地或点「取消选址」' : '新农民需要农舍 · 左键选 2×2 地址，右键或 Esc 退出');
    }

    autoBranch() {
      if (this.camp.level < MAX_CAMP_LEVEL) return;
      for (const key of Object.keys(SPECIALTIES)) {
        if (this.branchTarget(key) <= this.branchCount(key)) continue;
        // no need to be at the camp; anyone advanced, home from the refugee camps and not out on an expedition
        const person = closest(this.camp, this.residents, p => p.role === SPECIALTIES[key].role && p.hp > 0 && p.arrived &&
          p.tier && !p.specialty && !this.raid?.team.includes(p) && (p.role !== 'priest' || this.parts.explore));
        const currency = SPECIALTIES[key].role === 'priest' ? 'tokens' : 'coins';
        if (person && this[currency] >= SPECIALTIES[key].cost) this.applySpecialty(person, key);
      }
    }

    // priests are promoted together by the monastery upgrade now
    canUpgradePriest() { return false; }

    upgradePriest(person, fromPersonnel = false) {
      if (!this.canUpgradePriest(person) || !fromPersonnel && distance(person, this.player) >= 56) return;
      if (this.tokens < PRIEST_PROMOTION_COST) return this.notice('晋升需要 ' + PRIEST_PROMOTION_COST + ' 枚魔晶');
      this.tokens -= PRIEST_PROMOTION_COST;
      const oldMax = residentMaxHp(person);
      person.tier = 1;
      person.hp += residentMaxHp(person) - oldMax;
      person.blessings = Math.min(5, (person.blessings ?? 4) + 1);
      this.notice('已晋升高级牧师 · 治疗波可波及另一位同伴');
    }

    tendWounded(priest, dt) {
      if (priest.specialty === 'darkMage') return;
      const advanced = priest.tier || priest.specialty;
      const ward = priest.specialty === 'ward';
      const capacity = ward ? 6 : advanced ? 5 : 4;
      priest.blessings ??= capacity;
      if (distance(priest, this.camp) < CAMP_RANGE && !this.night && !this.raid?.team.includes(priest)) {
        priest.blessings = Math.min(capacity, priest.blessings + dt / 10);
      } else if (this.raid?.final && expedition.active(this, this.raid.target) && this.raid.team.includes(priest)) {
        priest.blessings = Math.min(capacity, priest.blessings + dt / 9);
      }
      if (priest.cooldown > 0) return;
      // out of heals, a ward priest still fights
      if (priest.blessings < 1) return ward && this.holyBolt(priest);
      const patient = closest(priest, this.residents, (p, d) =>
        p.hp > 0 && d <= (advanced ? 170 : 150) && p.hp <= residentMaxHp(p) * 0.65 && this.clearShot(priest, p)) ||
        (ward && closest(priest, this.residents, (p, d) => p.hp > 0 && d <= 170 &&
          (p.arrived && (p.role === 'warrior' || p.role === 'archer') || recruitment.passenger(this, p)) && !(p.wardTime > 0 && p.ward > 0) &&
          this.enemies.some(e => e.hp > 0 && !e.retreated && distance(p, e) <= 85 && this.clearShot(p, e)) && this.clearShot(priest, p)));
      if (!patient) return ward && this.holyBolt(priest);
      const bless = (person, heal) => {
        person.hp = Math.min(residentMaxHp(person), person.hp + heal);
        if (ward) {
          person.ward = Math.max(person.wardTime > 0 ? person.ward : 0, 4);
          person.wardTime = 8;
          if (['archer', 'warrior', 'priest'].includes(person.role)) person.blessedAttack = 6;
        }
      };
      bless(patient, advanced ? 6 : 5);
      if (advanced) {
        const nearby = closest(patient, this.residents, (p, d) =>
          p !== patient && p.hp > 0 && d < 58 && this.clearShot(patient, p) &&
          (p.hp < residentMaxHp(p) || ward && (p.role === 'warrior' || p.role === 'archer') && !(p.wardTime > 0 && p.ward > 0)));
        if (nearby) {
          bless(nearby, 2);
          this.effects.push({ from: patient, to: nearby, life: 0.25, color: '#a7dcd5' });
        }
      }
      priest.blessings--;
      priest.cooldown = 3.2;
      this.animate(priest, 'cast', 0.35);
      this.effects.push({ from: priest, to: patient, life: 0.28, color: ward ? '#dbe6a0' : '#bdedb5' });
    }

    // with nobody to heal, a ward priest looses a holy bolt at the nearest monster in sight (2026-12-16);
    // behind its stretch of wall at night it casts over the wall like a dark mage
    holyBolt(priest) {
      const rule = COMBAT.ward;
      const enemy = closest(priest, this.enemies, (e, d) => e.hp > 0 && !e.retreated && d <= rule.range &&
        this.exploration.has(e) && nightDefense.castOver(this, priest, e) !== null);
      if (!enemy) return;
      this.hitEnemy(enemy, rule.damage, priest);
      priest.cooldown = rule.cooldown;
      priest.angle = angleTo(priest, enemy);
      this.animate(priest, 'cast', 0.35);
      this.strikeFx(priest, enemy, 'holy', '#f4e2a0', 0.3);
    }

    attackStaff(assist) {
      if (this.state !== 'playing' || this.modal || this.spellAiming || this.staffCooldown > 0 || this.player.hp <= 0) return;
      // the king's staff is dormant until awakened with crystals at the fire
      if (!this.staffAwake) {
        if (this.message !== STAFF_ASLEEP) this.notice(STAFF_ASLEEP);
        return;
      }
      this.player.angle = angleTo(this.player, this.combatAim(assist));
      this.shoot(this.player, this.player.angle, 630, '#b7a1ff');
      this.staffCooldown = this.staffInterval;
    }

    combatAim(assist, height = SHOT_HEIGHT) {
      if (assist) {
        const target = closest(this.player, this.enemies, (enemy, d) =>
          enemy.hp > 0 && d < root.LongNightRules.STAFF_RANGE && this.exploration.has(enemy) && this.clearShot(this.player, enemy, undefined, 'walls'));
        if (target) return target;
      }
      if (!this.touchMode && this.pointer.used && this.worldInputAt(this.pointer.x, this.pointer.y)) {
        return this.worldPoint(this.pointer.x, this.pointer.y, height);
      }
      const { x, y, angle } = this.player;
      return { x: x + Math.cos(angle) * 110, y: y + Math.sin(angle) * 110 };
    }

    updatePlayer(dt) {
      const p = this.player, joy = this.joy;
      this.staffCooldown = Math.max(0, this.staffCooldown - dt);
      const pressed = (this.shiftHeld && !this.canDragPlan(this.buildMode)) ||
        (joy && Math.hypot(joy.x - joy.baseX, joy.y - joy.baseY) >= 56);
      this.galloping = !!(this.hasMount && pressed && !p.mountResting && this.mountStamina > 0);
      super.updatePlayer(dt);
      if (this.hasMount && p.walking) p.mountAngle = p.angle;
      if (this.galloping && !p.walking) this.galloping = false;
      if (this.hasMount && this.galloping) {
        p.stamina = Math.max(0, this.mountStamina - dt);
        if (p.stamina === 0) p.mountResting = true;
      } else if (this.hasMount) {
        p.stamina = Math.min(RIDING.endurance, this.mountStamina + dt * RIDING.endurance / RIDING.recovery);
        if (p.stamina >= RIDING.endurance) p.mountResting = false;
      }
      if (!this.touchMode && this.pointer.used) this.player.angle = angleTo(p, this.combatAim(false));
      if (this.keys.has('Space') || this.fireTouch !== null) this.attackStaff(true);
      else if (this.pointer.down) this.attackStaff(false);
    }

    spellRank(key) { return this.learnedSpells[key] ? this.spellRanks[key] || 1 : 0; }

    // R opens the spell book anywhere; learning, ranking up and slotting spells no longer need the fire
    openSkills() {
      if (this.modal === 'magic') { this.modal = null; return; }
      this.setPanel(null);
      this.buildMode = null;
      this.spellAiming = null;
      this.openModal('magic');
    }

    paySpellTraining(cost) {
      if (!this.parts.explore) this.notice('先找到引龙古符并带回营地');
      else if (!this.staffAwake) this.notice('先唤醒法杖');
      else if (this.tokens < cost) this.notice('需要 ' + cost + ' 枚魔晶');
      else { this.tokens -= cost; return true; }
      return false;
    }

    learnSpell(key) {
      const spell = SPELLS[key];
      if (!spell || this.learnedSpells[key] || !this.paySpellTraining(spell.ranks[0].cost)) return;
      this.learnedSpells[key] = true;
      this.notice('已学会' + spell.name);
    }

    upgradeSpell(key) {
      const spell = SPELLS[key], rank = this.spellRank(key);
      const next = spell?.ranks[rank];
      if (!rank || !next || !this.paySpellTraining(next.cost)) return;
      this.spellRanks[key] = rank + 1;
      this.notice(spell.name + '已升至 ' + (rank + 1) + ' 阶');
    }

    equipSpell(key, slot) {
      if (!this.spellRank(key) || !['KeyQ', 'KeyE'].includes(slot)) return;
      const other = slot === 'KeyQ' ? 'KeyE' : 'KeyQ';
      if (this.spellSlots[other] === key) this.spellSlots[other] = this.spellSlots[slot];
      this.spellSlots[slot] = key;
      this.notice(SPELLS[key].name + '已装备至 ' + slot.at(-1));
    }

    useSpell(slot, chooseTarget = false) {
      const key = this.spellSlots[slot];
      if (!this.spellRank(key)) {
        this.selectedSpell = key;
        return this.openModal('magic');
      }
      if (this.spellTimers[key] > 0) return this.notice(SPELLS[key].name + '冷却中');
      const mouseOnMap = !this.touchMode && this.pointer.used && this.worldInputAt(this.pointer.x, this.pointer.y);
      if (SPELLS[key].targeted && (chooseTarget || !mouseOnMap)) {
        const cancel = this.spellAiming === key;
        this.pointer.down = false;
        this.fireTouch = null;
        this.setPanel(null);
        this.buildMode = null;
        this.nightPostAiming = false;
        this.spellAiming = cancel ? null : key;
        if (!cancel) this.notice('选择' + SPELLS[key].name + '的落点');
        return;
      }
      this.spellAiming = null;
      this.castSpell(key, chooseTarget || !mouseOnMap);
    }

    castSpell(key, assist = false, at = null) {
      const spell = SPELLS[key];
      if (!spell) return;
      const rank = this.spellRank(key);
      if (!rank) return this.openModal('magic');
      const rule = spell.ranks[rank - 1];
      if (this.spellTimers[key] > 0) return this.notice(spell.name + '冷却中');
      const price = spell.castCost || 0;
      if (this.tokens < price) { this.notice(spell.name + '需要 ' + price + ' 枚魔晶'); return false; }
      if (!spellbook.cast(this, key, rule, rank, at || this.combatAim(assist, 0))) return false;
      this.tokens -= price;
      this.animate(this.player, 'cast', 0.3);
      this.spellTimers[key] = rule.recovery;
      return true;
    }

    updateSpells(dt) {
      for (const key of Object.keys(this.spellTimers)) this.spellTimers[key] = Math.max(0, this.spellTimers[key] - dt);
      spellbook.update(this, dt);
    }

    collectLoot(dt) {
      for (const pickup of this.crystalPickups) pickup.age += dt;
      this.crystalPickups = this.crystalPickups.filter(pickup => pickup.age < CRYSTAL_PICKUP_FLIGHT + CRYSTAL_PICKUP_FLASH);
      this.loot = this.loot.filter(item => {
        // coins are drawn in like crystals (2026-12-14, was a 25-unit touch); a fresh pile waits for its coins to land
        const crystal = item.kind === 'tokens', coins = item.kind === 'coins';
        if (coins && item.age !== undefined && (item.age += dt) < root.LongNightRules.COIN_SETTLE) return true;
        if (distance(item, this.player) > (crystal || coins ? CRYSTAL_PICKUP_RADIUS : 25)) return true;
        if (crystal && this.night) this.journey.night.crystals += item.amount;
        if (crystal || coins) this.crystalPickups.push({ ...item, age: 0 });
        if (coins) impact.sound(this, 'gold', this.player);
        if (item.kind === 'battle') {
          if (item.cell !== undefined && this.tracked?.cell === item.cell) this.tracked = null;
          this.notice('已拾取' + PARTS.battle);
          this.collectPart('battle');
        }
        else this[item.kind] += item.amount;
        return false;
      });
    }

    shoot(source, angle, speed, color) {
      const king = source === this.player;
      super.shoot(source, angle, king ? 630 : speed, king ? '#b7a1ff' : color);
      const shot = this.shots[this.shots.length - 1];
      if (king) {
        shot.life = root.LongNightRules.STAFF_RANGE / 630;
        shot.wallPass = 'walls';
      }
      shot.damage = king ? this.staffDamage : fighterDamage(source);
      shot.spell = king;
      impact.sound(this, king ? 'bow' : 'shot', source, king ? 0.55 : 0.3);
      if (king && this.hasMount) shot.mounted = true;
    }

    respawn() {
      if (this.coins < this.reviveCost) { this.fail('金币不足，国王未能复活'); return; }
      this.coins -= this.reviveCost;
      this.deaths++;
      super.respawn();
      this.notice('国王已回到篝火 · 下次复活 ' + this.reviveCost + ' 金');
    }

    fail(reason) { this.lostReason = reason; this.state = 'lost'; this.clearInput(); }

    showSaveSlots() {
      this.state = 'menu';
      this.clearInput();
      this.saveSlots = root.LongNightSave.slotSummaries(this);
      this.overwriteSlot = null;
      this.modal = 'slots';
    }

    selectSaveSlot(slot, startNew = false) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= root.LongNightSave.SLOT_COUNT) return;
      const existing = root.LongNightSave.readCheckpoint(this, slot);
      if (existing && startNew && this.overwriteSlot !== slot) {
        this.overwriteSlot = slot;
        this.modal = 'overwrite';
        return;
      }
      this.overwriteSlot = null;
      this.saveSlot = slot;
      this.checkpoint = existing;
      if (existing && !startNew) this.resume();
      else {
        this.story = true;  // new campaigns follow the story chapters
        this.state = 'menu';
        this.restart();
      }
    }

    startTutorial(step = 0) { root.LongNightTutorial.start(this, step); }

    exitTutorial() {
      this.tutorial = null;
      this.state = 'menu';
      this.modal = null;
      this.clearInput();
    }

    prepareRaid() {
      if (this.night) return this.notice('夜间全员守营，天亮后可出征');
      if (this.defending) return this.notice('按 V 撤回部队指令后再组织远征');
      super.prepareRaid();
    }

    raidCandidates() {
      return this.residents.filter(p => p.hp > 0 && p.arrived && !recruitment.member(this, p) &&
        (p.role === 'archer' || p.role === 'warrior' || this.camp.level === MAX_CAMP_LEVEL && ['priest', 'builder'].includes(p.role)));
    }

    assembleExpedition() {
      const selected = new Set();
      const candidates = this.raidCandidates();
      const roles = this.stage?.lairOnly ? [['warrior', 6], ['archer', 6]] :
        this.siegeCarts.length ? [['warrior', 6], ['archer', 9], ['builder', 1], ['priest', 2]] :
        [['warrior', 7], ['archer', 9], ['priest', 2]];
      for (const [role, count] of roles) {
        const people = candidates.filter(p => p.role === role)
          .sort((a, b) => Number(!!b.specialty) - Number(!!a.specialty) || (b.tier || 0) - (a.tier || 0) || b.hp - a.hp);
        for (const person of people.slice(0, count)) selected.add(person.id);
      }
      const limit = this.stage?.lairOnly ? 12 : 18;
      for (const person of candidates) if (selected.size < limit && ['warrior', 'archer'].includes(person.role)) selected.add(person.id);
      this.selected = selected;
    }

    togglePerson(id) {
      if (this.modal === 'raid' && this.selected.size >= expedition.RAID_MAX && !this.selected.has(id)) {
        return this.notice('远征队最多 ' + expedition.RAID_MAX + ' 人');
      }
      super.togglePerson(id);
    }

    dispatchRaid(final = false) {
      if (this.night) return this.notice('夜间全员守营，天亮后可出征');
      if (final && this.raidTarget?.minor) return this.notice('主巢决战只能攻打主巢，小型魔窟请用普通远征');
      const team = this.raidCandidates().filter(p => this.selected.has(p.id));
      if (final && (this.camp.level < MAX_CAMP_LEVEL || team.length < expedition.FINAL_MIN)) {
        return this.notice('主巢决战需要 4 级营地和 15 至 20 名队员');
      }
      if (!final && team.some(p => ['builder', 'priest'].includes(p.role))) return this.notice('建筑师和牧师只加入主巢决战');
      const previous = this.raid;
      super.dispatchRaid();
      if (!this.raid || this.raid === previous) return;
      for (const person of this.raid.team) journey.stats(person).raids++;
      if (final) this.speed = 1;
      if (final && this.raid) {
        Object.assign(this.raid, { final: true, stage: 'approach' });
        for (const person of this.raid.team) person.fieldRepairs = 0;
        this.notice('决战队已出发 · 右键集结，V 撤退');
      }
    }

    actInExpedition(person, dt) {
      if (!this.raid.returning && !this.raid.hazard && !(this.raid.rally?.time > 0) && ['archer', 'warrior'].includes(person.role)) {
        const range = attackRange(person, 135);
        const nest = closest(person, this.satelliteNests, (site, d) => site.hp > 0 && d < range && this.clearShot(person, site));
        if (nest && !this.enemies.some(e => e.hp > 0 && distance(e, person) < range && this.clearShot(person, e))) {
          if (person.cooldown <= 0) {
            threats.hitSatellite(this, nest, Math.max(2, fighterDamage(person)));
            person.angle = angleTo(person, nest);
            person.cooldown = 0.85;
            this.animate(person, person.role === 'archer' ? 'draw' : 'slash', 0.3);
            this.strikeFx(person, nest, person.role === 'archer' ? 'dart' : 'slash', '#e4cf9e');
          }
          return true;
        }
      }
      return expedition.act(this, person, dt);
    }

    endExpedition() { expedition.withdraw(this); }

    // T or the expedition button calls an expedition off at any stage: the team turns for home,
    // a boss that was not beaten leaves and the core stays sealed (2026-12-13)
    cancelRaid() {
      if (!this.raid) return;
      if (this.raid.returning) return this.notice('远征队已在返营途中');
      expedition.withdraw(this);
      this.notice('已取消远征 · 队伍返回营地');
    }

    ordinaryRaidAt(nest) {
      const raid = this.raid;
      return raid?.target === nest && !raid.final && !raid.returning && raid.reinforcementsCalled && !this.night && !this.gathering &&
        raid.team.some(person => person.hp > 0);
    }

    spawnBoss(nest, target) {
      if (!this.ordinaryRaidAt(nest) || nest.firstGuardDefeated) return;
      const cfg = nest.minor ? threats.MINOR_LAIR.boss : this.bossProfile(nest);
      const leader = target || closest(nest, this.raid.team, person => person.hp > 0);
      const boss = threats.makeEnemy(this, threats.entry(nest, leader), cfg.kind, nest, leader, cfg);
      if (boss) nest.firstGuardDefeated = true;
      if (boss && nest.minor && this.stage?.bossHp) boss.hp = boss.maxHp = this.stage.bossHp;
      return boss;
    }

    retireInactiveBosses() {
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i], nest = enemy.nest;
        if (!enemy.boss || !nest || enemy.hp <= 0) continue;
        const active = enemy.finalBoss ? expedition.active(this, nest) && this.raid.stage === 'boss' : this.ordinaryRaidAt(nest);
        if (active) continue;
        if (!nest.coreOpen) nest.firstGuardDefeated = false;
        this.enemies.splice(i, 1);
      }
    }

    threatTarget(origin, range) {
      return closest(origin, spellbook.allies(this), (p, d) => p.hp > 0 && d < range);
    }

    enemyVictim(enemy, sight, requireSight) {
      const resident = super.enemyVictim(enemy, sight, requireSight);
      const spirit = this.elemental;
      if (spirit?.hp > 0 && distance(enemy, spirit) < (resident ? distance(enemy, resident) : sight) &&
        (!requireSight || this.clearShot(enemy, spirit))) return spirit;
      return resident;
    }

    scoutTarget(enemy, range) {
      const guard = this.defendsNest(enemy);
      let best = null, score = Infinity;
      for (const p of [this.player, ...this.residents]) {
        const d = distance(enemy, p);
        if (p.hp <= 0 || p.invuln > 0 || d >= range || (guard && !this.inPursuit(enemy.nest, p))) continue;
        const exposed = this.night && !guard && ['archer', 'builder', 'farmer', 'priest'].includes(p.role) &&
          !this.residents.some(ally => ally.role === 'warrior' && ally.hp > 0 && distance(ally, p) < 43);
        const priority = p === this.player || p.role === 'warrior' ? d + 32 : d - (p.arrived ? 12 : 28) - (exposed ? 22 : 0);
        if (priority >= score || !this.clearShot(enemy, p)) continue;
        best = p;
        score = priority;
      }
      return best;
    }

    assaultTarget(enemy, playerNear, victim) {
      // the marching lord goes for the fire and smashes whatever stands in the way; its skills deal with the rest
      if (enemy.doomBoss) return this.camp;
      if (enemy.kind === 'scout') {
        const flank = this.scoutTarget(enemy, this.enemySight(enemy, false));
        if (flank) return flank;
      }
      if (this.night && (enemy.kind === 'breaker' || enemy.kind === 'cyclops') &&
        !(victim && distance(enemy, victim) < 80) && !(playerNear && distance(enemy, this.player) < 80)) return this.camp;
      if (playerNear && (!victim || distance(enemy, this.player) <= distance(enemy, victim))) return this.player;
      return victim || closest(enemy, this.towers.values(), (tower, d) =>
        tower.hp > 0 && d < 55 && this.clearShot(enemy, tower)) || this.camp;
    }

    assaultWaypoint(enemy) {
      const breach = nightDefense.approachBreach(this, enemy);
      if (breach || !enemy.fan) return breach;
      if (!this.night || distance(enemy, this.camp) < distance(enemy.fan, this.camp) - 40) {
        enemy.fan = null;
        return null;
      }
      if (enemy.fanAt == null && distance(enemy, enemy.fan) < 32) enemy.fanAt = this.clock;
      if (enemy.fanAt == null) return enemy.fan;
      // hold on the line until most of the pack is up, or 10 seconds after the first arrived, then all charge
      const pack = this.enemies.filter(e => e.fan && e.packId === enemy.packId && e.hp > 0);
      const ready = pack.filter(e => e.fanAt != null);
      if (ready.length < pack.length * 0.75 && this.clock - Math.min(...ready.map(e => e.fanAt)) < 10) return enemy.fan;
      for (const e of pack) e.fan = e.fanAt = null;
      return null;
    }

    assaultRoute(enemy) {
      if (enemy.doomBoss) return 'breach';
      if (!this.night) return true;
      if (enemy.kind === 'breaker' || enemy.kind === 'cyclops') return 'breach';
      return ['scout', 'ash', 'priest'].includes(enemy.kind) ? 'flank' : true;
    }

    inPursuit(nest, target) {
      const range = nest.counterattack ? 640 : threats.radius(nest) + 96;
      return !!target && target.hp > 0 && distance(nest, target) < range;
    }

    defendsNest(enemy) {
      const nest = enemy.nest;
      return super.defendsNest(enemy) || (nest?.hp > 0 &&
        (!enemy.boss || this.raid?.target === nest || (nest.alert && this.inPursuit(nest, enemy.pursuer))));
    }

    nestGuards(nest) {
      return this.enemies.filter(e => e.hp > 0 && !e.retreated && e.nest === nest &&
        (this.defendsNest(e) || distance(e, nest) < threats.radius(nest)));
    }

    coreDefended(nest) {
      if (!nest.coreOpen) return true;
      if (this.stage?.goal === 'battle' && !nest.minor && !(this.raid?.stage === 'siege' && expedition.active(this, nest))) return true;
      return this.nestGuards(nest).length > 0;
    }

    wakeNest(nest, target, count, expedition = false) {
      const guards = this.nestGuards(nest).filter(e => !e.boss);
      for (const guard of guards) guard.pursuer = target;
      const first = threats.entry(nest, target);
      const alternate = threats.entry(nest, target, first);
      const specialty = this.bossProfile(nest).kind;
      const roster = expedition ? ['grunt', specialty, 'scout', 'breaker', 'priest', 'grunt'] : ['grunt', specialty];
      if (expedition && this.day >= 5) roster[0] = 'ash';
      if (expedition && this.day >= 7) roster[5] = 'coffin';
      for (let i = guards.length; i < count; i++) {
        const guard = threats.makeEnemy(this, i % 2 ? alternate : first, roster[i % roster.length], nest, target);
        if (guard) guards.push(guard);
      }
      nest.alert = guards.length > 0;
    }

    counterattackNest(nest, target) {
      if (!nest.alert) this.wakeNest(nest, target, 2);
      const guards = this.nestGuards(nest);
      if (!guards.length) {
        if (!this.ordinaryRaidAt(nest)) this.notice('巢穴核心仍封闭 · 派远征队迎战首领');
        return;
      }
      nest.counterattack = true;
      for (const guard of guards) guard.pursuer = target;
      if (!guards.some(e => e.kind === 'priest')) threats.makeEnemy(this, threats.entry(nest, target), 'priest', nest, target);
      nest.reinforced = true;
      this.notice('主巢核心受守卫保护，咒祭者与守卫已经出击');
    }

    checkNestIntruders(nest, intruders, dt) {
      const stop = threats.radius(nest);
      let guards = this.nestGuards(nest);
      const entry = closest(nest, intruders, (p, d) => p.hp > 0 && d < stop);
      if (nest.alert && !guards.length && this.spawnBoss(nest, entry)) {
        guards = this.nestGuards(nest);
        this.notice('远征守卫已倒下，巢穴首领现身');
      }
      if (nest.alert && nest.firstGuardDefeated && !guards.length) {
        nest.alert = nest.counterattack = nest.reinforced = false;
        nest.coreOpen = true;
        this.notice(this.stage?.goal === 'battle' && !nest.minor ? '守卫已清除 · 发起主巢决战夺取暮巢心核' :
          (nest.minor ? '小型魔窟' : '巢穴 ' + nest.id) + ' 的核心已暴露，攻城车可以破坏巢体');
      }
      if (entry && (!nest.occupied || !nest.alert) && !nest.coreOpen) {
        const boss = nest.firstGuardDefeated && guards.find(enemy => enemy.boss);
        if (boss) {
          nest.alert = true;
          boss.pursuer = entry;
        } else {
          this.wakeNest(nest, entry, nest.minor ? threats.MINOR_LAIR.guards : 4);
          if (nest.alert && entry === this.player) this.notice(nest.minor ? '踏入小型魔窟警戒区，守卫出动' : '踏入主巢警戒区，外围守卫出动');
        }
      } else if (!entry && !guards.some(e => this.inPursuit(nest, e.pursuer))) {
        nest.alert = nest.counterattack = nest.reinforced = false;
        for (const guard of guards) if (!this.night && distance(guard, guard.home) < 45) guard.hp = Math.min(guard.maxHp, guard.hp + (guard.boss ? 3 : 1.4) * dt);
      }
      nest.occupied = !!entry;
    }

    checkNest(nest, intruders, dt) {
      nest.age = (nest.age || 0) + dt;
      nest.spreadWait = Math.max(0, (nest.spreadWait || 0) - dt);
      const rank = threats.tier(this.day);
      const max = nest.minor ? threats.MINOR_LAIR.hp + threats.MINOR_LAIR.growth * rank : threats.NEST_HEALTH + 32 * rank;
      if (nest.maxHp < max) { nest.hp += max - nest.maxHp; nest.maxHp = max; }
      threats.healNest(nest, dt, 1);
      if (!expedition.active(this, nest)) this.checkNestIntruders(nest, intruders, dt);
      if (!this.night || this.phase === 'blood' || !this.raidFronts(this.phase).includes(nest)) return;
      if (this.openingNight && this.openingWaves >= 3 || doom.active(this)) return;
      nest.spawn -= dt;
      if (nest.spawn > 0) return;
      const spawn = threats.entry(nest, this.camp), flank = threats.entry(nest, this.camp, spawn);
      if (this.openingNight) {
        const count = journey.firstWave(this, Math.max(1, Math.round(2 * (this.day + 1 + Number(this.openingWaves === 0)) * (this.stage?.raidScale || 1))));
        const wave = [];
        for (let i = 0; i < count; i++) {
          const point = !this.stage?.lairOnly && i % 3 === 2 ? flank : spawn;
          const raider = threats.makeEnemy(this, point, 'grunt');
          if (raider && this.stage?.lairOnly) raider.hp = raider.maxHp = this.day === 1 ? 1 : 3;
          wave.push(raider);
        }
        threats.fanWave(this, wave, spawn);
        this.openingWaves++;
        nest.spawn = this.stage?.lairOnly ? 25 : 36;
        return;
      }
      const roles = this.assaultRoster();
      const start = nest.raidRosterIndex || 0;
      const baseCount = Math.round(6 * this.enemyPressure);
      const count = journey.firstWave(this, Math.max(1, Math.round((baseCount + Number(start === 0)) * (this.stage?.raidScale || 1))));
      const wave = [];
      for (let i = 0; i < count; i++) {
        const kind = roles[(start + i) % roles.length];
        wave.push(threats.makeEnemy(this, kind === 'scout' ? flank : spawn, kind));
      }
      threats.fanWave(this, wave, spawn);
      nest.raidRosterIndex = start + count;
      nest.spawn = 40;  // three waves a night, each twice the old size
      if (this.day >= 4 && !this.stage?.lairOnly) threats.spread(this, nest);
    }

    assaultRoster() {
      const roles = ['grunt', 'grunt', 'scout'];
      if (this.stage?.rule === 'pass' && this.day >= 3) roles.push('bat', 'bat', 'bat', 'bat');
      if (this.day >= 4) roles.push('breaker');
      if (this.day >= 5) roles.push('ash');
      if (this.day >= 7) roles.push('priest', 'coffin', 'bat', 'bat');
      return roles;
    }

    sendBloodWave(dt) {
      if (doom.active(this)) return;
      const wave = this.bloodWave;
      const fronts = this.raidFronts('blood');
      if (!fronts.length && this.journey.guardSeconds === null) return;
      // If all caves were sealed, the last blood moon draws stragglers from the wilderness.
      if (!fronts.length && !this.journey.lastFront) {
        this.journey.lastFront = this.chooseSite(760, 1050, this.map.facing, true);
        if (!this.journey.lastFront) return;
      }
      if (!wave.left) {
        if ((wave.wait -= dt) > 0) return;
        // 30 a wave at the first blood moon, 10 more a wave every blood moon after
        wave.left = journey.firstWave(this, Math.max(1, Math.round(root.LongNightRules.bloodWaveSize(this.day) * (this.stage?.raidScale || 1))));
        for (const nest of fronts) if (this.day >= 4 && !this.stage?.lairOnly) threats.spread(this, nest);
      }
      const roles = this.assaultRoster();
      const packs = new Map();
      while (wave.left > 0) {
        const index = wave.sent;
        const nest = fronts[index % Math.max(1, fronts.length)];
        const kind = roles[Math.floor(index / Math.max(1, fronts.length)) % roles.length];
        const main = nest ? threats.entry(nest, this.camp) : this.journey.lastFront;
        const spawn = nest && kind === 'scout' ? threats.entry(nest, this.camp, main) : main;
        const enemy = threats.makeEnemy(this, spawn, kind);
        if (!enemy) break;
        enemy.bloodWave = true;
        if (!packs.has(main)) packs.set(main, []);
        packs.get(main).push(enemy);
        wave.left--;
        wave.sent++;
      }
      for (const [origin, pack] of packs) threats.fanWave(this, pack, origin);
      if (wave.left > 0) return;
      wave.wait = root.LongNightRules.BLOOD_WAVE.interval;
    }

    hitEnemy(enemy, damage, source, interrupt = true, kind = null) {
      const kit = threats.GRUNT_KIT, grunt = enemy.kind === 'grunt' && !enemy.boss;
      // dusk guard: a tower shield turns aside half of any arrow or bolt that comes from the front
      if (grunt && enemy.threatTier >= 2 && kind === 'shot' && Number.isFinite(source?.x) &&
        Math.cos(angleTo(enemy, source) - (enemy.angle || 0)) > kit.shieldArc) {
        damage *= kit.shieldCut;
        this.effects.push({ from: { x: enemy.x, y: enemy.y - 14 }, to: { x: enemy.x + Math.cos(enemy.angle || 0) * 10, y: enemy.y - 18 }, life: 0.18, color: '#cdb6f2' });
      }
      // thorned watcher: hitting it with a blade or fist pricks the attacker
      if (grunt && enemy.threatTier === 1 && source?.hp > 0 && this.residents.includes(source) && attackRange(source) <= 60 &&
        this.clock >= (enemy.thornAt || 0)) {
        enemy.thornAt = this.clock + kit.thornWait;
        this.hurt(source, kit.thorns);
        this.effects.push({ from: enemy, to: source, life: 0.16, color: '#a7c25a' });
      }
      damage *= 1 + Math.max(source?.blessedAttack > 0 ? 0.25 : 0, source?.grace?.bonus || 0);
      damage *= 1 + (enemy.starSeal?.exposure || 0);
      if ((enemy.doomBoss || enemy.doomCore) && (source?.garrison || this.siegeCarts.includes(source))) damage *= root.LongNightRules.DOOM.siegeWeakness;
      if (Number.isFinite(source?.x) && (source.x !== enemy.x || source.y !== enemy.y)) enemy.hitFrom = angleTo(source, enemy);
      const nest = enemy.nest;
      if (!enemy.finalBoss && nest && nest.hp > 0 && source && !this.night && !this.inPursuit(nest, source)) damage = Math.max(0.25, damage * 0.25);
      const blocked = Math.min(enemy.shield || 0, damage);
      if (blocked) enemy.shield -= blocked;
      damage -= blocked;
      if (enemy.kind === 'cyclops' && enemy.eyeOpen > 0) damage *= 1.35;
      const fighter = source?.garrison || source;
      if (fighter?.role && enemy.hp > 0 && damage > 0) {
        const record = journey.stats(fighter);
        record.damage += Math.min(enemy.hp, damage);
        if (damage >= enemy.hp) record.kills++;
      }
      this.hurt(enemy, damage);
      if (interrupt && source === this.player && (enemy.wallCharge > 0 || enemy.pounce)) {
        enemy.wallCharge = 0; enemy.pounce = null; enemy.stunned = 0.75; enemy.ability = 2.5;
      }
      if (enemy.warden !== undefined && source?.hp > 0) enemy.pursuer = source;
      if (!nest || nest.hp <= 0 || !source || source.hp <= 0 || !this.inPursuit(nest, source)) return;
      enemy.pursuer = source;
      if (!nest.alert || nest.reinforced || enemy.boss || expedition.active(this, nest)) return;
      const type = threats.tier(this.day) ? 'priest' : 'breaker';
      if (threats.makeEnemy(this, threats.entry(nest, source, enemy.home), type, nest, source)) nest.reinforced = true;
    }

    enemySight(enemy, player) {
      if (enemy.kind === 'ash') return player ? 160 : 200;
      if (enemy.kind === 'priest') return enemy.boss ? 190 : 165;
      return super.enemySight(enemy, player);
    }

    tryRangedAttack(enemy, target) {
      if (enemy.kind === 'breaker') return threats.tryBreakerStrike(this, enemy, target);
      if (enemy.starSeal?.silence > 0) return false;
      if (enemy.kind === 'cyclops') return threats.tryCyclopsStrike(this, enemy, target);
      if (enemy.kind === 'ash') return threats.tryAshThrow(this, enemy, target);
      if (enemy.kind !== 'priest' || distance(enemy, target) > this.enemySight(enemy) || !this.clearShot(enemy, target)) return false;
      enemy.walking = false;
      enemy.angle = angleTo(enemy, target);
      if (enemy.cooldown <= 0) {
        super.shoot(enemy, enemy.angle, 430, '#d199f1');
        const shot = this.shots[this.shots.length - 1];
        shot.hostile = true;
        shot.life = 0.48;
        shot.damage = enemy.strength + (enemy.rally > 0 ? 1 : 0);
        enemy.cooldown = enemy.boss ? 1.8 : 2.4;
      }
      return true;
    }

    hitShotActor(shot) {
      if (!shot.hostile) return threats.shieldedArrow(this, shot) || super.hitShotActor(shot);
      const target = closest(shot, [...spellbook.allies(this), this.camp, ...this.towers.values(),
        ...this.siegeCarts], (unit, d) =>
        unit.hp > 0 && d < (unit === this.camp ? 29 : 14));
      if (!target) return false;
      if (!(target.invuln > 0)) {
        this.hurt(target, shot.damage);
        if (target === this.player) target.invuln = 0.6;
      }
      return true;
    }

    hitStructure(shot, i) {
      if (!shot.spell) return false;
      if (this.map.nestCells.has(i)) {
        const nest = this.map.nests.find(site => site.hp > 0 && site.footprint.includes(i));
        if (!nest) return false;
        const protectedCore = this.coreDefended(nest);
        threats.damageNest(nest, protectedCore ? 0 : 1 + this.staff * 0.25);
        if (protectedCore) {
          if (!nest.coreOpen && !nest.counterattack && shot.source?.hp > 0 && !expedition.active(this, nest)) this.counterattackNest(nest, shot.source);
          return true;
        }
        if (nest.hp <= 0) this.destroyNest(nest);
        return true;
      }
      if (this.nav.blocked(i)) return false;
      if (threats.settleSatelliteHit(this, shot)) return true;
      const animal = closest(shot, this.herds.map(site => site.animal).filter(Boolean), (a, d) => a.hp > 0 && d < (a.kind === 'bear' ? 19 : 12));
      if (!animal) return false;
      this.hurtAnimal(animal, this.player, shot.damage);
      return true;
    }

    strike(person, target, wallPass) {
      if (target.footprint && this.coreDefended(target)) {
        person.cooldown = 0.45;
        return;
      }
      if (person.specialty === 'darkMage') {
        const rule = COMBAT.darkMage;
        person.cooldown = rule.cooldown;
        person.angle = angleTo(person, target);
        this.animate(person, 'cast', 0.45);
        if (target.speed) {
          this.hitEnemy(target, rule.damage, person);
          const nearby = this.enemies.filter(e => e !== target && e.hp > 0 && !e.retreated &&
            distance(e, target) <= 46 && this.clearShot(target, e, true))
            .sort((a, b) => distance(a, target) - distance(b, target)).slice(0, 3);
          for (const enemy of nearby) {
            this.hitEnemy(enemy, rule.splash, person);
            this.strikeFx(target, enemy, 'chain', '#a776ed', 0.24);
          }
        } else this.hitRaidTarget(target, rule.damage);
        this.strikeFx(person, target, 'hex', '#be8af1', 0.32);
        return;
      }
      if (!target.speed || !person.specialty) return super.strike(person, target);
      const angle = angleTo(person, target);
      person.angle = angle;
      if (person.specialty === 'assassin') {
        const rule = COMBAT.assassin;
        person.cooldown = rule.cooldown;
        this.animate(person, 'slash', 0.25);
        this.strikeFx(person, target, 'rend', '#ff7a7a', 0.26);
        if (this.dodgeMelee(target)) return;
        this.hitEnemy(target, rule.damage, person);
        if (target.hp > 0) { target.bleed = rule.bleed; target.bleedBy = person.id; }
      } else if (person.specialty === 'hunter') {
        person.volley = ((person.volley || 0) + 1) % 3;
        person.cooldown = COMBAT.hunter.cooldown;
        this.loose(person, target, 610, '#bce593');
        if (person.volley === 0) {
          const d = distance(person, target);
          for (const turn of [-0.055, 0.055]) {
            this.loose(person, { x: person.x + Math.cos(angle + turn) * d, y: person.y + Math.sin(angle + turn) * d }, 610, '#bce593');
          }
        }
      } else if (person.specialty === 'scatter') {
        const rule = COMBAT.scatter;
        person.cooldown = rule.cooldown;
        this.animate(person, 'draw', 0.3);
        this.strikeFx(person, target, 'blast', '#ffe1a1', 0.18);
        for (const enemy of this.enemies) {
          const d = distance(person, enemy), spread = angleTo(person, enemy) - angle;
          if (enemy.hp <= 0 || d > attackRange(person) || Math.cos(spread) < 0.84 || !this.clearShot(person, enemy, true, wallPass)) continue;
          this.hitEnemy(enemy, d <= 55 ? rule.near : rule.far, person, true, 'shot');
          this.strikeFx(person, enemy, 'pellet', '#ffe1a1', 0.16);
        }
      } else super.strike(person, target);
    }

    hurt(unit, damage) {
      if (damage > 0 && unit.grace) damage *= 1 - unit.grace.reduction;
      if (damage > 0 && unit.specialty === 'shield') damage *= COMBAT.shield.guard;
      else if (damage > 0 && ['archer', 'builder', 'priest'].includes(unit.role)) {
        const shield = closest(unit, this.residents, (ally, d) => ally.hp > 2 && ally.specialty === 'shield' && d < 50);
        if (shield) {
          super.hurt(shield, damage * 0.36);
          damage *= 0.5;
        }
      }
      if (damage > 0 && unit.wardTime > 0) {
        const absorbed = Math.min(unit.ward, damage);
        unit.ward -= absorbed;
        damage -= absorbed;
      }
      if (damage > 0 && (unit === this.player || unit === this.camp)) {
        journey.danger(this, unit === this.player ? '国王受伤' : '营地遇袭');
        if (unit === this.camp && this.night) this.journey.night.campDamage += Math.min(unit.hp, damage);
      }
      const before = unit.hp;
      super.hurt(unit, damage);
      if (damage > 0) this.feelHurt(unit, before);
      const tile = unit.hp <= 0 ? cell(unit.x, unit.y) : -1;
      if (this.towers.get(tile) !== unit) return;
      if (unit.garrison) this.recordResidentLoss(unit.garrison, '弓塔被毁');
      this.towers.delete(tile);
      this.claimed.delete(tile);
      const job = this.plans.get(tile);
      if (job?.kind === 'tower') {
        this.refundPlan(job);
        this.plans.delete(tile);
      }
      this.notice('弓塔被摧毁');
      impact.blow(this, unit, 0.4, 0.05, 'crash');
    }

    // sounds and shakes for a blow that landed (the frame loop spends them; see impact.js)
    feelHurt(unit, before) {
      if (unit === this.player) return impact.blow(this, unit, 0.22, 0, 'hurt');
      if (unit === this.camp) return impact.blow(this, unit, 0.15, 0, 'thud');
      if (!('pursuer' in unit) || before <= 0 || unit.hp <= 0) return;
      impact.sound(this, 'hit', unit, unit.boss || unit.doomCore ? 1 : 0.55);
    }

    // a monster just died: a burst where it stood, plus the reckoning's own bookkeeping
    enemyFell(enemy) {
      const big = enemy.boss || enemy.doomCore || enemy.kind === 'cyclops' || enemy.kind === 'breaker' || enemy.kind === 'coffin';
      this.effects.push({ from: { x: enemy.x, y: enemy.y }, to: { x: enemy.x, y: enemy.y }, kind: 'burst', big,
        angle: enemy.hitFrom ?? 0, color: enemy.doomCore ? '#e58cff' : enemy.flying ? '#b9a6e0' : '#d9c4a2', life: big ? 0.6 : 0.42, duration: big ? 0.6 : 0.42 });
      if (big) impact.blow(this, enemy, enemy.boss || enemy.doomCore ? 0.45 : 0.2, enemy.boss ? 0.07 : 0.03, 'kill');
      else impact.sound(this, 'kill', enemy, 0.7);
      doom.fell(this, enemy);
    }

    hitRaidTarget(target, damage) { threats.damageNest(target, damage); }

    dodgeMelee(enemy) { return threats.dodgeMelee(this, enemy); }

    attackWall(enemy, wall, dt, damage) {
      if (damage === undefined && enemy.kind === 'cyclops') return threats.windUpCyclops(this, enemy, wall, cell(wall.x, wall.y));
      wall = this.walls.get(wall.gateId) || wall;
      const lord = damage === undefined && enemy.doomBoss;
      if (lord) {
        damage = root.LongNightRules.DOOM.wallDamage;
        this.animate(enemy, 'slash', 0.4);
      }
      const charge = damage === undefined && enemy.kind === 'breaker' && !(enemy.starSeal?.silence > 0);
      if (charge) {
        enemy.walking = false;
        enemy.wallCharge = (enemy.wallCharge || 0) + dt;
        if (enemy.wallCharge < (enemy.boss ? 1.9 : threats.BREAKER.wallWindup)) return;
        enemy.wallCharge = 0;
        this.animate(enemy, 'slash', 0.38);
        if (!enemy.boss) enemy.clubImpact = { x: wall.x, y: wall.y, time: 0.3 };
        damage = (enemy.boss ? 11 : 6) + enemy.threatTier * 2 - (wall.rank || 1);
      }
      const tile = cell(wall.x, wall.y), tracked = this.walls.get(tile) === wall, previous = wall.hp;
      super.attackWall(enemy, wall, dt, damage);
      if (charge) enemy.cooldown = enemy.boss ? 1.8 : 1.5;
      if (lord) enemy.cooldown = root.LongNightRules.DOOM.wallCooldown;
      if (tracked && !wall.temporary) {
        nightDefense.recordWallHit(this, wall, tile, previous);
        journey.wallHit(this, wall, previous, enemy);
        if (wall.hp <= 0) impact.blow(this, wall, wall.gate ? 0.5 : 0.3, wall.gate ? 0.08 : 0.04, 'crash');
        else if (previous > wall.hp) {
          impact.sound(this, wall.rank > 1 ? 'stone' : 'wood', wall, damage >= 5 ? 1 : 0.6);
          if (damage >= 5) impact.shake(this, 0.18, wall);
        }
      }
    }

    friendlyMovement(actor) {
      return actor === this.player || this.residents.includes(actor) || this.siegeCarts.includes(actor) || actor === this.elemental;
    }

    travel(actor, target, speed, dt, siege = false) {
      let pace = speed;
      if (actor.merchant && !actor.arrived) pace = 29;
      // refugees walk home at 58; those the monastery brings back keep up with the priest at 95 (2026-12-13)
      else if (actor.role) pace = (actor.arrived ? speed * 0.74 : Math.min(speed, recruitment.passenger(this, actor) ? 95 : 58)) * (this.inAsh(actor) ? 0.65 : 1);
      else if (this.siegeCarts.includes(actor)) pace = speed * 0.74;
      return super.travel(actor, target, pace, dt, siege);
    }

    releaseHunt(person) {
      if (this.huntClaims.get(person.huntTarget) === person) this.huntClaims.delete(person.huntTarget);
      person.huntTarget = null;
    }

    canHunt(person) {
      return !!person && !person.huntReturning && person.hp >= residentMaxHp(person) && !this.night && !this.defending && !this.gathering &&
        !this.raid?.team.includes(person);
    }

    safeHuntingGround(point) {
      if (this.stage?.lairOnly && this.day === 1 && distance(point, this.camp) > 560) return false;
      return !this.map.nests.some(n => n.hp > 0 && distance(point, n) < threats.radius(n) + 55) &&
        !this.satelliteNests.some(n => n.hp > 0 && distance(point, n) < threats.satelliteRadius(n) + 55) &&
        !this.enemies.some(e => e.hp > 0 && !e.retreated && distance(point, e) < 95);
    }

    hunt(person, dt) {
      let prey = person.huntTarget;
      const range = person.specialty === 'hunter' ? 210 : person.specialty === 'scatter' ? 110 : 145;
      const from = cell(person.x, person.y);
      let field;
      const access = point => (field ??= this.nav.field(from, false, true))[cell(point.x, point.y)];
      const canShoot = target => distance(person, target) <= range && this.clearShot(person, target);
      if (prey?.hp <= 0 || person.huntCheckAt == null || person.huntCheckAt <= this.clock || person.huntNav !== this.nav.version) {
        const partner = this.residents.some(p => p !== person && p.role === 'archer' && p.arrived &&
          this.canHunt(p) && distance(p, person) < 280);
        const valid = animal => {
          if (!animal || animal.hp <= 0 || !this.safeHuntingGround(animal)) return false;
          if (animal === person.skippedPrey && this.clock < person.skipPreyUntil) return false;
          const owner = this.huntClaims.get(animal);
          if (owner && owner !== person && this.canHunt(owner) && this.residents.includes(owner)) return false;
          return (animal.kind !== 'bear' || (partner || person.tier) && distance(person, animal) < 380) &&
            (canShoot(animal) || access(animal) >= 0);
        };
        if (!valid(prey)) {
          this.releaseHunt(person);
          prey = null;
        }
        if (!prey) {
          let best = Infinity;
          for (const { animal } of this.herds) {
            if (!valid(animal)) continue;
            let score = canShoot(animal) ? distance(person, animal) * 0.25 : access(animal) * SIZE;
            if (this.stage?.lairOnly && !this.journey.milestones.hunt && animal.kind === 'rabbit' && distance(person, animal) < 450) score -= 500;
            if (score < best) { best = score; prey = animal; }
          }
        }
        person.huntCheckAt = this.clock + 0.5;
        person.huntNav = this.nav.version;
        if (prey) {
          person.huntTarget = prey;
          this.huntClaims.set(prey, person);
        }
      }
      if (!prey) return this.patrolHuntingGround(person, dt, access);
      person.activity = '狩猎';
      if (!canShoot(prey)) {
        this.travel(person, prey, 119, dt);
        person.huntStuck = person.walking ? 0 : (person.huntStuck || 0) + dt;
        if (person.huntStuck > 0.7) {
          person.skippedPrey = prey;
          person.skipPreyUntil = this.clock + 3;
          person.huntCheckAt = this.clock;
          person.huntStuck = 0;
          this.releaseHunt(person);
        }
        return;
      }
      person.huntStuck = 0;
      if (person.cooldown > 0) return;
      person.cooldown = person.tier ? 0.65 : 1;
      person.angle = angleTo(person, prey);
      this.animate(person, 'draw', 0.24);
      this.loose(person, prey, 560, '#eddd9b', true);
      this.hurtAnimal(prey, person, 1 + (person.tier || 0));
    }

    patrolHuntingGround(person, dt, access) {
      person.activity = '向外搜索猎物';
      if (!person.huntPatrol || distance(person, person.huntPatrol) < 16 ||
        access(person.huntPatrol) < 0 || !this.safeHuntingGround(person.huntPatrol)) {
        person.huntPatrol = null;
        const base = person.huntSector || 0;
        for (let step = 0; step < 20; step++) {
          const sector = base + step;
          const angle = person.id * 2.4 + sector * 0.62;
          const radius = Math.min(850, this.territory + 140 + (sector % 6) * 92);
          const tile = cell(this.camp.x + Math.cos(angle) * radius, this.camp.y + Math.sin(angle) * radius);
          if (this.nav.blocked(tile, true)) continue;
          const point = center(tile);
          if (distance(person, point) < 30 || access(point) < 0 || !this.safeHuntingGround(point)) continue;
          person.huntPatrol = point;
          person.huntSector = sector + 1;
          break;
        }
      }
      if (person.huntPatrol) this.travel(person, person.huntPatrol, 119, dt);
    }

    hurtAnimal(prey, source, damage) {
      if (prey.hp <= 0) return;
      this.hurt(prey, damage);
      if (prey.hp <= 0) {
        const gold = WILDLIFE[prey.kind].gold;
        const event = this.journey.event;
        if (event?.kind === 'beast' && event.accepted && journey.target(this) === prey) {
          this.coins += 12;
          this.journey.event = null;
          this.notice('巨兽已倒下 · 赏金 12 金');
        }
        // coins spring out of the kill (2026-12-14): the king's land as a pile to pick up, an archer's fly into its pouch
        const at = { x: prey.x, y: prey.y };
        const seed = Math.random() * 6.28, king = source === this.player;
        this.effects.push({ from: at, to: at, kind: 'coinBurst', amount: gold, life: 1, duration: 1,
          collector: king ? null : source, seed });
        impact.sound(this, 'coin', at);
        // the spill clinks as it lands and bounces; an archer's coins chink into the pouch
        if (king) this.clinks.push({ at, left: 0.6, kind: 'coin', level: 0.8 }, { at, left: 0.88, kind: 'coin', level: 0.45 });
        else this.clinks.push({ at: source, left: 0.62, kind: 'gold', level: 0.6 });
        if (this.clinks.length > 12) this.clinks.splice(0, this.clinks.length - 12);
        if (king) this.loot.push({ x: prey.x, y: prey.y, kind: 'coins', amount: gold, age: 0, seed });
        else {
          journey.stats(source).hunts += gold;
          if (this.stage?.lairOnly && !this.journey.milestones.hunt) source.huntReturning = true;
          this.journey.milestones.hunt = true;
          source.carrying = (source.carrying || 0) + gold;
          this.releaseHunt(source);
          source.huntCheckAt = this.clock;
          // the more it carries, the likelier the archer walks the haul home before hunting on
          if (Math.random() < huntReturnChance(source.carrying)) source.huntReturning = true;
        }
        return;
      }
      if (prey.kind === 'deer' && Math.random() < 0.66) { prey.alarm = 3; prey.angle = angleTo(source, prey); }
      if (prey.kind === 'bear' && Math.random() < 0.5) { prey.alarm = 4; prey.attacker = source === this.player ? 0 : source.id; }
    }

    escortRefugee(person, dt) { return recruitment.follow(this, person, dt); }

    workOrDefend(person, dt) {
      if (journey.escort(this, person, dt) || recruitment.step(this, person, dt)) return;
      if (person.role === 'resident' && !person.merchant && (!this.night || this.inTerritory(person)) && this.trade(person, dt)) return;
      if (this.night) return this.holdCamp(person, dt);
      const defending = this.defending && (person.role === 'archer' || person.role === 'warrior' || person.role === 'priest');
      if (defending) {
        person.activity = '驻守指定位置';
        if (person.role === 'archer') this.releaseHunt(person);
        return this.holdNightPost(person, dt);
      }
      if (person.merchant || person.role === 'resident') return super.workOrDefend(person, dt);
      if (!this.tutorial && this.phaseLeft <= 30 && person.role === 'archer') {
        this.releaseHunt(person);
        person.activity = '黄昏回防';
        if (distance(person, this.camp) > 55) return this.travel(person, this.camp, 137, dt);
        if (person.carrying) this.deliverGold(person);
        return this.interceptNightAttack(person, dt);
      }
      if (person.role === 'builder') return this.build(person, dt);
      if (person.role === 'archer' && (person.huntReturning || person.hp < residentMaxHp(person))) {
        this.releaseHunt(person);
        person.activity = person.hp < residentMaxHp(person) ? '受伤回营休整' : '带猎获回营';
        person.huntReturning = true;
        if (distance(person, this.camp) > 56) return this.travel(person, this.camp, 137, dt);
        if (person.carrying) this.deliverGold(person);
        if (person.hp < residentMaxHp(person)) return;
        person.huntReturning = false;
      }
      // farmers carry the harvest to the fire once enough has piled up (and at nightfall)
      if (person.carrying && person.role !== 'archer' && (person.role !== 'farmer' || person.carrying >= root.LongNightRules.FARM_DELIVERY)) {
        person.activity = '运送金币';
        if (distance(person, this.camp) > 56) return this.travel(person, this.camp, 120, dt);
        return this.deliverGold(person);
      }
      if (person.role === 'farmer') return this.fieldwork(person, dt);
      if (person.role === 'priest' && person.specialty !== 'darkMage') {
        if (distance(person, this.camp) > 62) this.travel(person, this.camp, 121, dt);
        return;
      }
      const range = attackRange(person);
      const enemy = this.combatTarget(person, range);
      if (enemy) {
        person.activity = '迎击怪物';
        if (person.cooldown <= 0) this.strike(person, enemy);
        return;
      }
      if (person.role === 'archer' && !defending) return this.hunt(person, dt);
      if (person.role === 'warrior') {
        const following = person.follow && !defending;
        const target = closest(person, this.enemies, (e, d) => e.hp > 0 &&
          (following ? d < 155 : this.inTerritory(e) || (!defending && this.defenseArea.has(cell(e.x, e.y)))));
        if (target) return this.travel(person, target, person.specialty === 'assassin' ? 167 : 126, dt);
        if (following) { if (distance(person, this.player) > 46) this.travel(person, this.player, 155, dt); return; }
        const angle = this.clock * 0.13 + person.id * 2;
        const radius = Math.min(145, this.territory - 25);
        const point = { x: this.camp.x + Math.cos(angle) * radius, y: this.camp.y + Math.sin(angle) * radius };
        if (distance(person, point) > 16 && !this.nav.blocked(cell(point.x, point.y), true)) return this.travel(person, point, 101, dt);
      }
      super.workOrDefend(person, dt);
    }

    combatTarget(person, range, valid = () => true) {
      // fliers are out of reach of swords and fists; only ranged attackers can hit them
      const air = attackRange(person) > 60;
      const eligible = (enemy, d) => enemy.hp > 0 && !enemy.retreated && d <= range && (air || !enemy.flying) &&
        valid(enemy, d) && this.clearShot(person, enemy);
      const priority = person.specialty === 'darkMage' && closest(person, this.enemies,
        (enemy, d) => (enemy.boss || enemy.kind === 'priest') && eligible(enemy, d));
      return priority || closest(person, this.enemies, eligible);
    }

    deliverGold(person) {
      this.coins += person.carrying;
      if (person.role === 'archer') this.journey.milestones.income = true;
      // every delivery flies its coins up to the purse (2026-12-14, was only the first one)
      this.goldFlights.push({ ...this.screen(person), left: .95, amount: person.carrying });
      if (this.goldFlights.length > 6) this.goldFlights.shift();
      impact.sound(this, 'gold', person);
      if (!this.journey.firstDelivery) {
        this.journey.firstDelivery = true;
        this.soundCue = 'coin';
      }
      this.notice(residentName(person) + ' 带回 ' + person.carrying + ' 金币');
      person.carrying = 0;
    }

    isCampThreat(enemy) {
      return enemy.hp > 0 && !enemy.retreated &&
        (distance(enemy, this.camp) <= CAMP_ALERT || this.inTerritory(enemy, SIZE) ||
          this.defenseArea.has(cell(enemy.x, enemy.y)));
    }

    // a point is beyond the walls when it lies outside a closed ring, or when a wall stands between it and the campfire
    beyondWalls(point) {
      const at = cell(point.x, point.y);
      if (this.defenseArea.size) return !this.defenseArea.has(at);
      const count = Math.ceil(distance(this.camp, point) / 14);
      for (let i = 1; i < count; i++) {
        const tile = cell(this.camp.x + (point.x - this.camp.x) * i / count, this.camp.y + (point.y - this.camp.y) * i / count);
        if (tile !== at && this.walls.has(tile)) return true;
      }
      return false;
    }

    interceptNightAttack(person, dt) {
      const range = attackRange(person);
      const enemy = this.combatTarget(person, range, target => this.isCampThreat(target));
      if (enemy) {
        if (person.cooldown <= 0) this.strike(person, enemy);
        return true;
      }
      // at night fighters hold the line instead of sallying out after monsters beyond the walls
      const inside = !this.beyondWalls(person);
      let access;
      const threat = closest(person, this.enemies, target => {
        if (!this.isCampThreat(target) || inside && this.beyondWalls(target)) return false;
        access ??= this.nav.field(cell(person.x, person.y), false, true);
        return access[cell(target.x, target.y)] >= 0;
      });
      if (!threat) return false;
      const speed = person.specialty === 'assassin' ? 167 : person.role === 'warrior' ? 126 : 119;
      this.travel(person, threat, speed, dt);
      return true;
    }

    holdCamp(person, dt) {
      const archer = person.role === 'archer', warrior = person.role === 'warrior';
      const mage = person.specialty === 'darkMage';
      if (person.role === 'builder') this.releaseWork(person);
      person.activity = '夜间守营';
      const d = distance(person, this.camp);
      if (archer) {
        this.releaseHunt(person);
        if (person.hp < residentMaxHp(person)) person.huntReturning = true;
        if ((person.carrying || person.huntReturning) && d > 56) return this.travel(person, this.camp, 137, dt);
        if (person.huntReturning) {
          if (person.carrying) this.deliverGold(person);
          if (person.hp < residentMaxHp(person)) return;
          person.huntReturning = false;
        }
      }
      if (person.carrying && d <= 56) this.deliverGold(person);
      if ((archer || warrior) && nightDefense.holdWall(this, person, this.nightPost, dt)) return;
      if (this.nightPost && (archer || warrior || person.role === 'priest')) {
        person.activity = '驻守指定位置';
        return this.holdNightPost(person, dt);
      }
      if ((archer || warrior || mage) && this.interceptNightAttack(person, dt)) {
        person.activity = '迎击怪物';
        return;
      }
      if (person.carrying && d > 56) {
        return this.travel(person, this.camp, 137, dt);
      }
      // nothing to fight: archers and warriors spread out along the walls to keep watch, priests behind them (2026-12-15)
      if ((archer || warrior || person.role === 'priest') && !this.nightPost && nightDefense.guardWall(this, person, dt)) return;
      const angle = person.id * 2.4, radius = warrior ? 70 : archer ? 52 : 32;
      const station = { x: this.camp.x + Math.cos(angle) * radius, y: this.camp.y + Math.sin(angle) * radius };
      const target = this.restSpot(station);
      if (distance(person, target) > 8) this.travel(person, target, d > CAMP_RANGE ? 137 : 115, dt);
    }

    holdNightPost(person, dt) {
      const post = this.nightPost;
      const warrior = person.role === 'warrior', archer = person.role === 'archer';
      const forward = angleTo(this.camp, post);
      const row = warrior ? 14 : archer ? -22 : -44;
      const column = ((person.id % 7) - 3) * 10;
      const station = { x: post.x + Math.cos(forward) * row - Math.sin(forward) * column,
        y: post.y + Math.sin(forward) * row + Math.cos(forward) * column };
      const access = this.nav.field(this.camp.cell, false, true);
      const open = access[cell(station.x, station.y)] >= 0 && this.nav.open(station.x, station.y, 9, true);
      const target = open ? station : post;
      const speed = person.specialty === 'assassin' ? 167 : 137;
      if (archer || warrior || person.specialty === 'darkMage') {
        const range = attackRange(person);
        const leash = archer ? range + 42 : 86;
        const ready = distance(person, target) <= 48;
        const enemy = this.combatTarget(person, range, (e, d) => ready && distance(e, post) <= leash || d <= 28);
        if (enemy) {
          if (person.cooldown <= 0) this.strike(person, enemy);
          return;
        }
        if (warrior && distance(person, post) <= 88) {
          const inside = !this.beyondWalls(post);
          const threat = closest(person, this.enemies, e => e.hp > 0 && !e.retreated &&
            distance(e, post) <= leash && access[cell(e.x, e.y)] >= 0 && !(inside && this.beyondWalls(e)));
          if (threat) return this.travel(person, threat, speed, dt);
        }
      }
      if (distance(person, target) > 8) this.travel(person, target, speed, dt);
    }

    updateWildlife(dt) {
      this.herds = this.herds.filter(site => {
        if (this.inTerritory(site) && (site.decay -= dt) <= 0) {
          this.claimed.delete(site.cell);
          return false;
        }
        const kind = WILDLIFE[site.kind];
        if (site.animal && site.animal.hp <= 0) { site.animal = null; site.cooldown = kind.delay; }
        if (!site.animal) {
          if ((site.cooldown -= dt) <= 0) site.animal = this.makeAnimal(site, site.kind);
          return true;
        }
        const animal = site.animal;
        animal.alarm = Math.max(0, animal.alarm - dt);
        const opponent = animal.attacker === 0 ? this.player : this.residents.find(p => p.id === animal.attacker && p.hp > 0);
        if (opponent && animal.alarm > 0) {
          animal.angle = angleTo(animal, opponent);
          if (distance(animal, opponent) < 24) {
            if (!(opponent.invuln > 0)) {
              this.animate(animal, 'slash', 0.3);
              this.hurt(opponent, 2);
              if (opponent === this.player) opponent.invuln = 0.6;
            }
            animal.alarm = 0;
          }
          else this.move(animal, Math.cos(animal.angle) * kind.speed * dt, Math.sin(animal.angle) * kind.speed * dt, 8);
        } else {
          if (animal.alarm <= 0 && (animal.wander -= dt) <= 0) {
            animal.wander = 1 + Math.random() * 2;
            animal.angle = distance(animal, site) > 62 ? angleTo(animal, site) : Math.random() * Math.PI * 2;
          }
          const step = kind.speed * dt * (animal.alarm > 0 ? 1 : 0.29);
          this.move(animal, Math.cos(animal.angle) * step, Math.sin(animal.angle) * step, 8);
        }
        return true;
      });
    }

    updateWorld(dt) {
      if (this.phase === 'blood') {
        this.sendBloodGiant();
        this.sendBloodWave(dt);
      }
      super.updateWorld(dt);
      for (const site of [...this.map.refugees]) {
        if (site.waitingFor) {
          const refugee = this.residents.find(p => p.id === site.waitingFor && p.hp > 0);
          if (!refugee || distance(refugee, site) > 54) { site.waitingFor = null; site.ready = site.remaining ? REFUGEE_REST : 0; }
        }
        if (!site.waitingFor && (site.ready -= dt) <= 0 && !site.remaining) this.replaceRefugees(site);
      }
      threats.spawnWanderer(this);
      if (!this.bank && !this.bankPending && !this.merchantSite && this.professionCount >= MERCHANT_WORKERS &&
        !this.residents.some(p => p.merchant && p.hp > 0)) {
        this.merchantSite = this.chooseSite(Math.max(410, this.territory + 46), 890, null, true);
        if (this.merchantSite) {
          this.claimed.add(this.merchantSite.cell);
          this.notice('一名富商出现在外围，探索后可以营救');
        }
      }
      this.updateWildlife(dt);
      threats.updateSatellites(this, dt);
    }

    updateArmy(dt) {
      if (this.night && this.raid && !this.raid.final) this.raid = null;
      if (this.raid?.final) {
        if (this.raid.rally) this.raid.rally.time -= dt;
        if (!this.raid.returning && this.raid.team.every(p => p.hp <= 0)) expedition.withdraw(this);
        expedition.update(this, dt);
      } else if (this.raid && !this.raid.reinforcementsCalled && this.raid.target.hp > 0) {
        const { target, team } = this.raid;
        const leader = closest(target, team, (p, d) => p.hp > 0 && d < Math.max(280, threats.radius(target)));
        if (leader) {
          this.raid.reinforcementsCalled = true;
          target.coreOpen = false;
          // a small lair's cyclops is its boss, so it sends no extra giant
          const giant = !target.minor && this.day >= threats.CYCLOPS.raidDay && threats.spawnCyclops(this, target, leader);
          this.wakeNest(target, leader, raidGuardCount(this.enemyPressure), true);
          target.reinforced = true;
          if (giant) this.notice('主巢派出独眼巨人迎战远征队');
        }
      }
      for (const tower of this.towers.values()) {
        const rules = TOWER_RANKS[tower.rank || 1];
        tower.cooldown -= dt;
        // towers turn on the marching lord or its core whenever they can reach it (the reckoning is their fight)
        const enemy = tower.cooldown <= 0 && (closest(tower, this.enemies, (e, d) => (e.doomBoss || e.doomCore) && e.hp > 0 && d < rules.range) ||
          closest(tower, this.enemies, (e, d) => e.hp > 0 && d < rules.range));
        if (enemy) {
          this.hitEnemy(enemy, rules.damage, { ...tower, hp: 1 }, true, 'shot');
          this.strikeFx(tower, enemy, 'dart', '#ffe1a1');
          tower.cooldown = rules.interval;
        }
      }
      for (const cart of this.siegeCarts) if (cart.hp <= 0) this.notice(this.siegeCarts.length > 1 ? '一辆攻城车被毁' : '攻城车被毁 · 队伍可步行破坏核心');
      this.siegeCarts = this.siegeCarts.filter(cart => cart.hp > 0);
      this.siegeCarts.forEach((cart, index) => {
        const leader = this.raid && !this.raid.returning && closest(this.raid.target, this.raid.team,
          person => person.hp > 0 && ['archer', 'warrior'].includes(person.role));
        const nest = leader && this.raid.target;
        // parked carts spread round the fire instead of stacking on one spot
        const park = index ? { x: this.camp.x + Math.cos(index * 2.3) * 46, y: this.camp.y + Math.sin(index * 2.3) * 46 } : this.camp;
        const target = leader || park;
        const rules = root.LongNightRules.SIEGE_RANKS[cart.rank || 1];
        if (cart.blast && (cart.blast.time -= dt) <= 0) cart.blast = null;
        cart.walking = false;
        cart.cooldown -= dt;
        if (nest && nest.hp > 0 && distance(cart, nest) < rules.range && !this.coreDefended(nest)) {
          if (cart.cooldown <= 0) {
            threats.damageNest(nest, rules.core);
            this.launchSiegeStone(cart, nest);
            cart.cooldown = 2.5;
            if (nest.hp <= 0) this.destroyNest(nest);
          }
        } else {
          // on any expedition it shells the target nest's guards; parked at the camp it shells raiders at night
          const guarding = !leader && this.night && distance(cart, this.camp) < 120;
          if ((leader || guarding) && cart.cooldown <= 0) {
            const valid = e => e.hp > 0 && !e.retreated && (!e.boss || e.doomBoss) && !e.flying && (!nest || e.nest === nest) &&
              distance(cart, e) <= rules.range;
            const hit = this.siegeAim(cart, valid, rules.radius);
            if (hit) this.siegeVolley(cart, hit, rules, valid);
          }
          if (distance(cart, target) > (leader || !index ? 75 : 20)) this.travel(cart, target, 105, dt);
        }
      });
    }

    // a lobbed stone flies over walls; aim where it catches the most monsters
    siegeAim(cart, valid, radius) {
      const pool = this.enemies.filter(valid);
      let best = null, most = 0;
      for (const enemy of pool) {
        let count = 0;
        for (const other of pool) if (distance(enemy, other) <= radius) count++;
        if (count > most || count === most && best && distance(cart, enemy) < distance(cart, best)) { best = enemy; most = count; }
      }
      return best && { x: best.x, y: best.y };
    }

    siegeVolley(cart, hit, rules, valid) {
      const group = this.enemies.filter(e => valid(e) && distance(e, hit) <= rules.radius)
        .sort((a, b) => distance(a, hit) - distance(b, hit)).slice(0, rules.targets);
      for (const enemy of group) {
        this.hitEnemy(enemy, rules.damage, cart);
        if (enemy.kind !== 'cyclops') enemy.stunned = Math.max(enemy.stunned || 0, 0.5);
      }
      cart.cooldown = rules.interval;
      cart.blast = { ...hit, size: rules.radius, time: 0.45 };
      if (this.raid) this.raid.barrage = { ...hit, size: rules.radius, time: 0.4 };
      this.launchSiegeStone(cart, hit);
      impact.sound(this, 'boom', hit);
      impact.shake(this, group.length >= 4 ? 0.22 : 0.12, hit);
    }

    launchSiegeStone(cart, target) {
      this.animate(cart, 'throw', 0.6);
      cart.motion.angle = angleTo(cart, target);
      const { x, y } = cart;
      this.effects.push({ from: { x, y }, to: target, kind: 'stone', life: 0.42, duration: 0.42 });
    }

    update(dt) {
      if (this.state === 'playing' && !this.modal) {
        if (this.dawnReport && (this.dawnReport.left -= dt) <= 0) this.dawnReport = null;
        this.goldFlights = this.goldFlights.filter(flight => (flight.left -= dt) > 0);
        this.clinks = this.clinks.filter(clink => (clink.left -= dt) > 0 || void impact.sound(this, clink.kind, clink.at, clink.level));
        if (this.completedTask && (this.completedTask.left -= dt) <= 0) this.completedTask = null;
      }
      this.speed = Math.min(this.speed, journey.cap(this));
      // Keep collision, pathfinding and cooldown steps identical to normal play.
      for (let i = 0; i < this.speed; i++) {
        this.stepRealm(dt);
        if (this.state !== 'playing' || this.modal) break;
      }
    }

    stepRealm(dt) {
      this.clock += dt;
      this.messageTimer = Math.max(0, this.messageTimer - dt);
      if (this.tutorial) root.LongNightTutorial.update(this, dt);
      if (this.state !== 'playing' || this.modal) return;
      this.startedAt += dt;
      this.dangerLeft = Math.max(0, this.dangerLeft - dt);
      if (this.journey.guardSeconds !== null) {
        this.journey.guardSeconds = Math.max(0, this.journey.guardSeconds - dt);
        this.phaseLeft = Math.max(10, this.journey.guardSeconds);
      } else if (!this.tutorial) {
        if (!this.night && this.phaseLeft > 30 && this.phaseLeft - dt <= 30) this.soundCue = 'dusk';
        this.updateCycle(dt);
      }
      this.retireInactiveBosses();
      this.ashFields = this.ashFields.filter(field => (field.time -= dt) > 0);
      this.syncGates();
      this.updatePlayer(dt);
      this.updateSpells(dt);
      this.updateWorld(dt);
      this.updateDefense();
      nightDefense.updateAlerts(this, dt);
      if (this.nightPost && this.inspectNightPost(this.nightPost).problem) {
        this.clearNightPost();
        this.notice('原守位已无法到达，部队恢复自动守营');
      }
      if (this.dragon) this.dragon.arrival = Math.max(0, this.dragon.arrival - dt);
      this.updateArmy(dt);
      doom.update(this, dt);
      for (const e of this.enemies) {
        if (e.hp > 0 && e.bleed > 0) {
          e.bleed -= dt;
          this.hitEnemy(e, 1.1 * dt, this.residents.find(p => p.id === e.bleedBy));
        }
        threats.updateAbility(this, e, dt);
      }
      threats.updateCarriers(this, dt);
      recruitment.update(this);
      this.updateResidents(dt);
      this.autoStaff();
      this.syncRoleTiers();
      this.autoBranch();
      this.promptFarmPlot();
      if (this.inspectedResident && !this.residents.includes(this.inspectedResident)) this.inspectedResident = null;
      for (const person of this.residents) {
        if (person.wardTime > 0) person.wardTime -= dt;
        if (person.blessedAttack > 0) person.blessedAttack -= dt;
        if (person.role === 'priest' && person.hp > 0) this.tendWounded(person, dt);
        if (person.hp > 0 && distance(person, this.camp) < CAMP_RANGE) {
          person.hp = Math.min(residentMaxHp(person), person.hp + CAMP_HEAL_PER_SECOND * dt);
        }
        if (!person.counted && person.arrived) {
          person.counted = true;
          if (person.merchant) { this.bankPending = true; this.notice('富商已抵达 · 在篝火旁按 F 或在工坊栏开设银行'); }
          else this.rescues++;
        }
      }
      this.updateShots(dt);
      for (const e of this.enemies) {
        if (this.stage?.goal !== 'battle' && e.boss && !e.nest?.minor && e.hp <= 0 && !this.parts.battle && !this.loot.some(p => p.kind === 'battle')) {
          this.bossWins++;
          if (this.bossWins >= BOSS_DROP_LIMIT || Math.random() < 0.48) this.loot.push({ x: e.x, y: e.y, kind: 'battle', amount: 1 });
          else this.notice(PARTS.battle + '未掉落 · 保底 ' + this.bossWins + '/' + BOSS_DROP_LIMIT);
        }
        if (e.boss && e.nest?.minor && e.hp <= 0 && this.stage?.goal === 'lairBoss' && !this.stageClear) {
          this.stageClear = 4;
          this.notice(e.title + '倒下了 · 第 ' + this.chapter + ' 章完成');
        }
      }
      if (!this.stageClear && this.stageGoalMet()) {
        this.stageClear = 4;
        this.notice('本章目标达成 · 第 ' + this.chapter + ' 章「' + this.stage.title + '」完成');
      }
      if (this.stageClear > 0 && (this.stageClear -= dt) <= 0) return this.completeStage();
      this.updateEnemies(dt);
      for (const person of this.residents) if (person.hp <= 0) this.recordResidentLoss(person);
      this.effects = this.effects.filter(e => (e.life -= dt) > 0);
      this.collectLoot(dt);
      journey.update(this, dt);
      if (this.camp.hp <= 0) this.fail('主营地被摧毁');
      else if (this.player.hp <= 0) this.respawn();
      else if (this.nearCamp && !(this.player.healBlock > this.clock)) this.player.hp = Math.min(this.player.maxHp, this.player.hp + CAMP_HEAL_PER_SECOND * dt);
      if (this.saveDue && this.state === 'playing') { this.saveDue = false; this.saveCheckpoint(); }
    }

    depart() {
      const team = this.safe.filter(person => this.selected.has(person.id));
      this.safe = this.safe.filter(person => !this.selected.has(person.id));
      this.selected.clear();
      if (!this.retrying) this.chapter++;
      this.resetRealm(team);
      if (this.stage) this.showCampaignMap();
      this.saveCheckpoint();
    }

    // story chapters open on the campaign map; Enter (or 出征) starts the chapter
    showCampaignMap() {
      this.state = 'campaign';
      this.modal = null;
      this.atlasPick = this.chapter;
      this.clearInput();
    }

    beginChapter() {
      if (this.state !== 'campaign') return;
      this.state = 'playing';
      this.atlasPick = null;
      if (this.guideTask) this.notice('王城陷落了 · 沿金色标记寻找幸存者');
      else if (this.stage) this.notice('第 ' + this.chapter + ' 章「' + this.stage.title + '」' + (this.stage.goalText ? ' · 目标：' + this.stage.goalText : ''));
      this.saveCheckpoint();
    }

    leaveCampaignMap() {
      this.saveCheckpoint();
      this.state = 'menu';
      this.modal = null;
      this.clearInput();
    }

    restart() {
      if (this.state === 'lost' && this.safe.length) {
        this.retrying = true;
        this.rescued = 0;
        this.page = 0;
        this.selected.clear();
        this.state = 'safe';
        return;
      }
      if (this.state !== 'lost') {
        this.safe = [];
        this.casualties = [];
        this.chapter = 1;
        this.staff = this.magic = this.keptTokens = this.residentId = 0;
        this.staffAwake = false;
        this.learnedSpells = {};
        this.spellRanks = {};
        this.spellSlots = { KeyQ: 'KeyQ', KeyE: 'KeyE' };
        this.hasMount = false;
      }
      this.resetRealm([]);
      if (this.stage) this.showCampaignMap();
      this.saveCheckpoint();
    }

    readCheckpoint() { return root.LongNightSave.readCheckpoint(this); }

    saveManually(exit = false) {
      if (this.state !== 'playing') return;
      if (!this.saveCheckpoint()) return this.notice('保存失败 · 浏览器本地存档不可用');
      if (exit) {
        this.state = 'menu';
        this.modal = null;
        this.clearInput();
      } else this.notice('战役进度已保存');
    }

    saveCheckpoint() { return root.LongNightSave.saveCheckpoint(this); }

    resume() { return root.LongNightSave.resume(this); }

    keyDown(code) {
      if (this.state === 'campaign') {
        if (code === 'Enter' || code === 'Space') this.beginChapter();
        else if (code === 'Escape') this.leaveCampaignMap();
        else if (code === 'ArrowLeft' || code === 'ArrowRight') {
          const pick = (this.atlasPick || this.chapter) + (code === 'ArrowLeft' ? -1 : 1);
          this.atlasPick = Math.max(1, Math.min(root.LongNightRules.STORY_CHAPTERS, pick));
        }
        return;
      }
      if (this.modal === 'atlas' && code === 'Escape') { this.modal = 'pause'; this.atlasPick = null; return; }
      if (this.tutorial && this.state !== 'playing') {
        if (code === 'Escape') this.exitTutorial();
        else if (code === 'Enter' || code === 'Space') {
          if (this.tutorial.completed) this.exitTutorial();
          else this.startTutorial(this.tutorial.step);
        }
        return;
      }
      if (this.state === 'menu' || this.state === 'won' || this.state === 'lost') {
        if (code === 'Escape' && this.state === 'menu') {
          if (this.modal === 'overwrite') this.showSaveSlots();
          else this.modal = null;
        }
        if (this.state === 'menu' && this.modal === 'slots' && /^Digit[1-3]$/.test(code)) this.selectSaveSlot(Number(code.at(-1)) - 1);
        if (code === 'Enter' || code === 'Space') {
          if (!this.modal && this.state === 'lost') this.restart();
          else if (!this.modal) this.showSaveSlots();
        }
        return;
      }
      if (this.state === 'safe') return;
      if (this.modal) { if (code === 'Escape' || code === 'KeyM' || code === 'KeyR' && this.modal === 'magic') this.modal = null; return; }
      if (!this.tutorial && !this.sidePanel && /^Digit[123]$/.test(code)) return journey.speed(this, Number(code.at(-1)));
      if (this.sidePanel && /^Digit[1-9]$/.test(code)) {
        const item = root.LastStandRealmView.buttons(this).find(button => button.shortcut === code);
        if (item) item.run();
        return;
      }
      this.keys.add(code);
      if (code === 'KeyF') this.interact();
      if (code === 'Space') this.attackStaff(true);
      if (code === 'KeyQ' || code === 'KeyE') this.useSpell(code);
      if (code === 'KeyR') this.openSkills();
      if (code === 'KeyM') this.openModal('map');
      if (code === 'KeyB') this.openConstruction();
      if (code === 'Tab' && this.sidePanel) this.cyclePanel();
      if (code === 'KeyT') this.raid ? this.cancelRaid() : this.prepareRaid();
      if (code === 'KeyX') this.toggleGather();
      if (code === 'KeyV') this.toggleDefense();
      if (code === 'Escape') {
        if (this.spellAiming) this.spellAiming = null;
        else if (this.nightPostAiming) this.nightPostAiming = false;
        else if (this.buildMode === 'field') this.cancelBuildMode();
        else if (this.sidePanel) this.setPanel(null);
        else if (this.buildMode) this.cancelBuildMode();
        else if (this.inspectedWall != null) this.inspectedWall = null;
        else this.openModal('pause');
      }
    }

    get shiftHeld() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }



    pointerUp(id, touch, canceled = false, button = 0) {
      if (touch || canceled || button === 0) super.pointerUp(id, touch);
    }

    worldInputAt(x, y) {
      if (x < 0 || x >= 960 || y < 132 || y >= 541) return false;
      if (this.tutorial && !this.sidePanel && y >= 126 && y < 202) return false;
      const side = root.LastStandRealmView.sidebarBounds(this);
      return !side || x < side.x || x >= side.x + side.w || y < side.y || y >= side.y + side.h;
    }

    residentAt(x, y) {
      let result = null, best = Infinity;
      for (const person of this.residents) {
        if (person.hp <= 0 || !this.exploration.has(person)) continue;
        const at = this.screen(person);
        const { width, height } = root.LastStandRealmArt.residentBounds(person);
        const dx = x - at.x, dy = y - at.y;
        if (Math.abs(dx) > width / 2 + 2 || dy < -height - 3 || dy > 5) continue;
        const score = Math.hypot(dx, dy + height / 2);
        if (score >= best) continue;
        result = person;
        best = score;
      }
      return result;
    }

    pointerDown(x, y, id, touch, button) {
      this.touchMode = touch;
      const action = root.LastStandRealmView.buttons(this).find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
      if (action && button === 0) { action.run(); return; }
      if (this.state !== 'playing' || this.modal || !this.worldInputAt(x, y)) return;
      if (touch && Math.hypot(x - 121, y - 443) <= 70) {
        if (this.joy === null) this.joy = { id, x, y, baseX: x, baseY: y };
        return;
      }
      if (this.spellAiming) {
        if (button === 2) this.spellAiming = null;
        else if (button === 0 && this.castSpell(this.spellAiming, false, this.worldPoint(x, y))) {
          this.spellAiming = null;
          this.pointer.down = false;
        }
        return;
      }
      if (this.buildMode && button === 2 && !touch) {
        if (this.wallChain) { this.wallChain = null; return; }
        if (this.cancelPlan(this.worldPoint(x, y, 0))) return;
        return this.cancelBuildMode();
      }
      if (button === 0 && this.canDragPlan(this.buildMode)) {
        return this.drawWallPoint(this.worldPoint(x, y));
      }
      if (this.buildMode && (button === 0 || touch)) {
        return this.buildWall(this.worldPoint(x, y, 0));
      }
      if (touch && !this.sidePanel && !this.nightPostAiming) {
        if (Math.hypot(x - 861, y - 482) <= 50) {
          if (this.fireTouch === null) this.fireTouch = id;
          this.attackStaff(true);
          return;
        }
        if (Math.hypot(x - 756, y - 482) <= 39) return this.placeAhead();
      }
      if (button === 2 && this.raid?.final && !this.raid.returning) return expedition.regroup(this, this.worldPoint(x, y));
      if (this.canIssueOrders && (button === 2 || this.nightPostAiming && button === 0)) {
        return this.setNightPost(this.worldPoint(x, y));
      }
      if (button !== 0) return;
      this.inspectedResident = this.residentAt(x, y);
      this.inspectedWall = null;
      if (this.inspectedResident) return;
      const point = this.worldPoint(x, y);
      const tile = cell(point.x, point.y);
      const wall = this.walls.get(tile);
      if (wall && !wall.temporary && this.exploration.has(point)) {
        this.inspectedWall = wall.gateId ?? tile;
        return;
      }
      if (touch) return expedition.regroup(this, this.worldPoint(x, y));
      Object.assign(this.pointer, { x, y, used: true, hover: true, down: true });
      this.attackStaff(false);
    }

    draw() { root.LastStandRealmView.draw(this); }
  }

  root.LastStandRealm = { Realm };
})(globalThis);
