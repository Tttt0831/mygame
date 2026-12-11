(function (root) {
  'use strict';

  const ROLES = {
    resident: { name: '居民', hp: 4 },
    archer: { name: '弓箭手', hp: 5, cost: 5 },
    // 2026-12-11: sturdier soldiers (was 14, +3 when promoted)
    warrior: { name: '战士', hp: 20, cost: 6, promotionHp: 6 },
    builder: { name: '建筑工人', hp: 5, cost: 4 },
    farmer: { name: '农民', hp: 5, cost: 4 },
    priest: { name: '牧师', hp: 9, cost: 6 }
  };
  const PROMOTION_HP = 3;
  const SPECIALTIES = {
    hunter: { role: 'archer', name: '丛林猎手', hp: 9, cost: 18, range: 225, detail: '射程更远，每第三次攻击连射' },
    scatter: { role: 'archer', name: '霰弹弩手', hp: 10, cost: 18, range: 118, detail: '近距离扇形攻击可同时命中多个敌人' },
    shield: { role: 'warrior', name: '盾卫', hp: 42, cost: 22, range: 32, detail: '减免伤害，为附近的后排分担伤害' },
    assassin: { role: 'warrior', name: '刺客', hp: 20, cost: 22, range: 37, detail: '快速接近后排，攻击附带流血' },
    darkMage: { role: 'priest', name: '黑魔导师', hp: 13, cost: 8, range: 170, detail: '暗焰重创主目标并溅射附近怪物，优先攻击首领和咒祭者' },
    ward: { role: 'priest', name: '护佑牧师', hp: 14, cost: 8, detail: '治疗并为两人施加护盾和短时攻击增益' }
  };
  const residentMaxHp = person => SPECIALTIES[person.specialty]?.hp ?? ((person.merchant ? 9 : ROLES[person.role].hp) + (person.tier ? ROLES[person.role].promotionHp ?? PROMOTION_HP : 0));
  const residentName = person => person.merchant ? '富商' : SPECIALTIES[person.specialty]?.name || ((person.tier ? '高级' : '') + ROLES[person.role].name);
  const GIVEN_NAMES = ['Alex', 'Rowan', 'Mira', 'Elias', 'Iris', 'Felix', 'Cora', 'Silas', 'Nora', 'Theo', 'Lyra', 'Finn',
    'Ada', 'Jules', 'Edwin', 'Hazel', 'Clara', 'Reed', 'Milo', 'Wren', 'Leah', 'Owen', 'Ellis', 'Tess'];

  function residentIdentity(person) {
    if (person.name) return person.name;
    const id = person.id;
    const number = id < 10000 ? (id * 3559 + 1511) % 10000 : id;
    return GIVEN_NAMES[((id - 1) * 7 + GIVEN_NAMES.length) % GIVEN_NAMES.length] + '#' + String(number).padStart(4, '0');
  }

  function residentRecord(person) {
    const { id, role, tier, specialty, merchant } = person;
    return { id, name: residentIdentity(person), role, tier, specialty, merchant };
  }
  const attackRange = (person, standardArcher = 180) => SPECIALTIES[person.specialty]?.range || (person.role === 'archer' ? standardArcher : 30);
  const MAX_CAMP_LEVEL = 4, PRIEST_PROMOTION_COST = 8;
  const CAMP_UPGRADE_COSTS = [14, 86, 175, 250];
  const RIDING = { onFoot: 112, pace: 130, gallop: 184, endurance: 5, recovery: 8, cost: 5, siteMin: 550, siteMax: 680, legacyNear: 500 };
  // a brisk clock: 2.5-minute days, 90-second raids; every fifth night is a 100-second blood moon,
  // and each blood moon that has passed makes every monster tougher from then on
  const HOURS = { day: 150, night: 90, blood: 100 };
  const RAID_WARNING = 30;
  const BLOOD_CYCLE = 5;
  const BLOOD_GROWTH = { hp: 0.2, damage: 0.1 };
  const nightPhase = day => day % BLOOD_CYCLE === 0 ? 'blood' : 'night';
  const bloodMoonsPassed = day => Math.floor(Math.max(0, day - 1) / BLOOD_CYCLE);
  // each blood moon sends two waves: 30 a wave the first time, 10 more a wave every blood moon after (2026-12-11)
  const BLOOD_WAVE = { first: 30, step: 10, waves: 2, interval: 50 };
  const bloodWaveSize = day => BLOOD_WAVE.first + BLOOD_WAVE.step * Math.max(0, Math.floor(day / BLOOD_CYCLE) - 1);
  const CAMP_HEAL_PER_SECOND = 1;
  const REFUGEE_REST = 70, REFUGEE_COST = 3;
  const PARTS = { craft: '炉铸基座', battle: '暮巢心核', patron: '商盟金印', explore: '引龙古符' };
  const BANK_GOAL = 50, MERCHANT_WORKERS = 20, FOUNDATION_WORK = 18, BOSS_DROP_LIMIT = 3;
  const BANK_SITE = { name: '商人银行', level: 0, price: 0 };
  const WORKSHOPS = {
    archer: { name: '猎弓工坊', level: 0, price: 5, tool: '猎弓' },
    builder: { name: '木匠棚', level: 0, price: 5, tool: '木槌' },
    farmer: { name: '农具棚', level: 1, price: 7, tool: '锄头' },
    warrior: { name: '兵营', level: 2, price: 10, tool: '剑与盾' },
    priest: { name: '修道院', level: 3, price: 16, crystalCost: 4, needsRelic: true, tool: '魔晶圣印', toolCurrency: 'tokens' }
  };
  // upgrading a workshop promotes every member of its trade at once, now and later (2026-12-11:
  // replaced the one-by-one promotions, priced at roughly a dozen of the old promotions)
  const WORKSHOP_UPGRADES = {
    builderUpgrade: { role: 'builder', name: '升级木匠棚', level: 1, price: 80, seconds: 6 },
    archerUpgrade: { role: 'archer', name: '升级猎弓工坊', level: 2, price: 96, seconds: 6 },
    barracksUpgrade: { role: 'warrior', name: '升级兵营', level: 3, price: 144, seconds: 6 },
    monasteryUpgrade: { role: 'priest', name: '升级修道院', level: 3, price: 0, crystalCost: 80, seconds: 6 }
  };
  const BARRACKS_UPGRADE = WORKSHOP_UPGRADES.barracksUpgrade;
  const upgradeFor = role => Object.keys(WORKSHOP_UPGRADES).find(kind => WORKSHOP_UPGRADES[kind].role === role) || null;
  // the siege cart: slow, long-ranged, splashing stones; it rides along on expeditions and guards the camp at night
  const SIEGE_RANKS = {
    1: { hp: 34, damage: 8, radius: 48, targets: 8, interval: 4.5, range: 215, core: 16 },
    2: { level: 3, price: 40, hp: 46, damage: 11, radius: 56, targets: 10, interval: 4.1, range: 235, core: 22 },
    3: { level: 4, price: 70, hp: 60, damage: 15, radius: 64, targets: 12, interval: 3.7, range: 255, core: 28 }
  };
  const WALL_BUILD_RATE = 1.75;
  const PLANS = {
    wall: { name: '木墙', level: 0, price: 2, seconds: 4 },
    stone: { name: '升级城墙', level: 1, price: 2, seconds: 5 },
    gate: { name: '营门', level: 0, price: 5, seconds: 5 },
    clear: { name: '清理杂物', level: 0, price: 0, seconds: 3 },
    field: { name: '农舍', level: 1, price: 0, seconds: 6 },
    farm: { name: '升级农舍', level: 1, price: 30, seconds: 5 },
    tower: { name: '弓塔', level: 2, price: 12, seconds: 7 },
    siege: { name: '攻城车', level: 3, price: 20, seconds: 10 }
  };
  const WILDLIFE = {
    rabbit: { name: '兔子', hp: 1, speed: 38, gold: 1, delay: 24, sites: 8, min: 160, max: 820 },
    deer: { name: '鹿', hp: 4, speed: 135, gold: 5, delay: 55, sites: 4, min: 440, max: 1220 },
    bear: { name: '熊', hp: 11, speed: 98, gold: 10, delay: 82, sites: 3, min: 1150, max: 1710 }
  };
  // after each kill an archer heads home with the haul with a chance that rises with what it carries:
  // nothing at `from` gold or less, certain at `full` gold
  const HUNT_RETURN = { from: 2, full: 15 };
  const huntReturnChance = carried => Math.min(1, Math.max(0, (carried - HUNT_RETURN.from) / (HUNT_RETURN.full - HUNT_RETURN.from)));
  const FARM_SIZE = 2;
  // 2026-12-11: 0.8 of the time for 1.5 times the gold, rounded down (was 76 s 5 / 66 s 6 / 60 s 8,
  // and before that 84 s 4 / 74 s 5 / 66 s 7)
  const FARM_CYCLE = {
    1: { seconds: 60.8, gold: 7 },
    2: { seconds: 52.8, gold: 9 },
    3: { seconds: 48, gold: 12 }
  };
  // a farmer walks the harvest to the fire once this much has piled up, day or night
  const FARM_DELIVERY = 10;
  const FARM_UPGRADES = {
    2: PLANS.farm,
    3: { level: 3, price: 60, seconds: 8 }
  };
  const TOWER_RANKS = {
    1: { ...PLANS.tower, hp: 12, range: 235, damage: 2, interval: 1.05 },
    2: { level: 3, price: 14, seconds: 8, hp: 18, range: 260, damage: 3, interval: 1 },
    3: { level: 4, price: 22, seconds: 10, hp: 24, range: 285, damage: 4, interval: 0.95 }
  };
  const STAFF_AWAKEN_COST = 6;
  const CRYSTAL_PICKUP_RADIUS = 96, CRYSTAL_PICKUP_FLIGHT = 0.42, CRYSTAL_PICKUP_FLASH = 0.32;
  // the king's reach: staff bolts and spell targets (2026-12-11, was about 470 for the staff and 290 for spells)
  const STAFF_RANGE = 270;
  // every spell cast also costs crystals (`castCost`, on top of the cooldown); the bounty already trades crystals for gold
  const SPELLS = {
    KeyQ: { name: '落雷', color: '#f2d282', afterglow: 0.38, castCost: 2, ranks: [
      { cost: 8, radius: 74, innerRadius: 36, duration: 0.55, recovery: 10, centerDamage: 6, edgeDamage: 3 },
      { cost: 10, radius: 90, innerRadius: 43, duration: 0.55, recovery: 9, centerDamage: 9, edgeDamage: 5 },
      { cost: 16, radius: 108, innerRadius: 51, duration: 0.55, recovery: 8, centerDamage: 12, edgeDamage: 7 }
    ] },
    KeyE: { name: '旋风', color: '#a5e7d7', castCost: 2, ranks: [
      { cost: 10, radius: 104, duration: 3, recovery: 16, pull: 138, heavyPull: 62, bossPull: 19 },
      { cost: 12, radius: 123, duration: 3.7, recovery: 14.5, pull: 155, heavyPull: 68, bossPull: 21 },
      { cost: 18, radius: 142, duration: 4.4, recovery: 13, pull: 172, heavyPull: 75, bossPull: 23 }
    ] },
    groundFire: { name: '地焰', color: '#ed945b', targeted: true, castCost: 2, ranks: [
      { cost: 8, half: 56, damage: 1, duration: 4, recovery: 15 },
      { cost: 12, half: 64, damage: 1.25, duration: 4.5, recovery: 14 },
      { cost: 18, half: 72, damage: 1.5, duration: 5, recovery: 13 }
    ] },
    bounty: { name: '赏金猎人', color: '#f5cd7a', ranks: [
      { cost: 5, crystals: 5, gold: 8, recovery: 75 },
      { cost: 8, crystals: 5, gold: 10, recovery: 75 },
      { cost: 12, crystals: 5, gold: 12, recovery: 75 }
    ] },
    blessing: { name: '神佑', color: '#ece79c', targeted: true, castCost: 2, ranks: [
      { cost: 9, radius: 90, heal: 2, bonus: 0.15, reduction: 0.2, duration: 5, recovery: 22 },
      { cost: 13, radius: 104, heal: 3, bonus: 0.2, reduction: 0.25, duration: 6, recovery: 21 },
      { cost: 19, radius: 118, heal: 4, bonus: 0.25, reduction: 0.3, duration: 7, recovery: 20 }
    ] },
    barrier: { name: '临壁', color: '#b8c5dc', targeted: true, castCost: 1, ranks: [
      { cost: 8, hp: 10, duration: 5, recovery: 19 },
      { cost: 12, hp: 15, duration: 6, recovery: 18 },
      { cost: 18, hp: 20, duration: 7, recovery: 17 }
    ] },
    elemental: { name: '元素增援', color: '#a9c698', targeted: true, castCost: 3, ranks: [
      { cost: 10, hp: 18, damage: 3, duration: 14, recovery: 26 },
      { cost: 14, hp: 24, damage: 4, duration: 17, recovery: 25 },
      { cost: 20, hp: 30, damage: 5, duration: 20, recovery: 24 }
    ] },
    starSeal: { name: '缄星印', color: '#c0b1f4', targeted: true, castCost: 2, ranks: [
      { cost: 10, radius: 78, duration: 4, silence: 2, exposure: 0.15, recovery: 23 },
      { cost: 14, radius: 90, duration: 5, silence: 2.5, exposure: 0.20, recovery: 22 },
      { cost: 20, radius: 102, duration: 6, silence: 3, exposure: 0.25, recovery: 21 }
    ] }
  };
  const MAX_CHAPTER = 3;
  const TEAM_MAX = 3;
  const PHASES = { day: '白昼', night: '夜袭', blood: '血月' };
  const CAMP_RANGE = 108, CAMP_ALERT = 155, TOOL_RANGE = 60;

  root.LongNightRules = { ROLES, PROMOTION_HP, SPECIALTIES, residentMaxHp, residentName, residentIdentity, residentRecord, attackRange, MAX_CAMP_LEVEL, PRIEST_PROMOTION_COST, RIDING,
    HOURS, RAID_WARNING, CAMP_HEAL_PER_SECOND, REFUGEE_REST, REFUGEE_COST, PARTS, CAMP_UPGRADE_COSTS, BLOOD_CYCLE, BLOOD_GROWTH, BLOOD_WAVE, bloodWaveSize, nightPhase, bloodMoonsPassed,
    BANK_GOAL, MERCHANT_WORKERS, BANK_SITE, FOUNDATION_WORK, BOSS_DROP_LIMIT, WORKSHOPS, WORKSHOP_UPGRADES, BARRACKS_UPGRADE, upgradeFor, SIEGE_RANKS, PLANS, WALL_BUILD_RATE, WILDLIFE, HUNT_RETURN, huntReturnChance,
    FARM_SIZE, FARM_CYCLE, FARM_DELIVERY, FARM_UPGRADES, TOWER_RANKS, STAFF_AWAKEN_COST,
    CRYSTAL_PICKUP_RADIUS, CRYSTAL_PICKUP_FLIGHT, CRYSTAL_PICKUP_FLASH, STAFF_RANGE, SPELLS,
    MAX_CHAPTER, TEAM_MAX, PHASES, CAMP_RANGE, CAMP_ALERT, TOOL_RANGE };
})(globalThis);
