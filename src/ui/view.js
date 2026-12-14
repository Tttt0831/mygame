(function (root) {
  'use strict';

  const { PARTS, WORKSHOPS, WORKSHOP_UPGRADES, PLANS, MAX_CHAPTER, BANK_GOAL, BANK_SITE, MERCHANT_WORKERS, FOUNDATION_WORK, BOSS_DROP_LIMIT, ROLES, PHASES, TEAM_MAX,
    CAMP_UPGRADE_COSTS,
    STAFF_AWAKEN_COST, SPELLS, SPECIALTIES, REFUGEE_COST, residentName, residentIdentity, residentMaxHp,
    FARM_UPGRADES, PRIEST_PROMOTION_COST, MAX_CAMP_LEVEL } = root.LongNightRules;
  const { INK, PANEL, BORDER, GOLD, TEXT, MUTE, PERIOD, CAMP_NAMES, MAP_FRAME, ROLE_ICONS, PART_ICONS } = root.LongNightTheme;
  const threats = root.LastStandThreats;
  const expedition = root.LongNightExpedition;
  const recruitment = root.LongNightRecruitment;
  const journey = root.LongNightJourney;
  const doom = root.LongNightDoom;
  const { COLS, SIZE, WIDTH, clamp, distance } = root.LastStandMap;
  const { world, coinSprite, coinGlow } = root.LongNightWorldView;
  const { titleScene, titleLockup } = root.LongNightTitle;
  const art = root.LastStandRealmArt;

  const BEARINGS = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'];
  const SPELL_SLOTS = ['KeyQ', 'KeyE'];
  // each spell's pixel icon on the skill bar and in the spell book, tinted from the spell's own colour
  const SPELL_ICONS = { KeyQ: 'bolt', KeyE: 'whirl', groundFire: 'flame', bounty: 'bounty', blessing: 'halo', barrier: 'wall', elemental: 'sprout', starSeal: 'star' };
  const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  const spellColors = key => { const base = SPELLS[key].color; return [base, shade(base, 0.68), shade(base, 0.4)]; };
  const SPELL_DETAILS = {
    KeyQ: r => ['短暂预警后落雷，中心伤害更高。', `中心 ${r.centerDamage} · 边缘 ${r.edgeDamage} 伤害`],
    KeyE: r => ['把敌人拉到一起，重型怪抗牵引。', `范围 ${r.radius} · 持续 ${r.duration} 秒`],
    groundFire: r => ['在方形地块燃起持续伤害的火焰。', `边长 ${r.half * 2} · 每半秒 ${r.damage} 伤害 · 持续 ${r.duration} 秒`],
    bounty: r => ['施法时消耗魔晶，立刻获得金币。', `${r.crystals} 魔晶 → ${r.gold} 金币`],
    blessing: r => ['标记区域内的友军，并立即回复生命。', `回复 ${r.heal} · 增伤 ${Math.round(r.bonus * 100)}% · 减伤 ${Math.round(r.reduction * 100)}% · ${r.duration} 秒`],
    barrier: r => ['在空地升起一段可被怪物打碎的石障。', `${r.hp} 耐久 · 持续 ${r.duration} 秒`],
    elemental: r => ['召唤大地精灵，守住落点附近。', `${r.hp} 生命 · ${r.damage} 伤害 · 存在 ${r.duration} 秒`],
    starSeal: r => ['标记敌军。首领与独眼巨人仅受易伤。', `沉默 ${r.silence} 秒 · 易伤 ${Math.round(r.exposure * 100)}% · ${r.duration} 秒`]
  };
  const CAMP_TABS = [
    { key: 'construction', title: '施工', rows: Object.keys(PLANS).length },
    { key: 'workshops', title: '工坊', rows: Object.keys(WORKSHOPS).length + 2, rowHeight: 36 },
    { key: 'upgrades', title: '升阶', rows: 9 }
  ];

  function button(x, y, w, h, title, run, note = '', active = false) { return { x, y, w, h, title, run, note, active }; }

  function action(x, w, title, icon, keycap, run, active = false) {
    return { ...button(x, 550, w, 38, title, run, '', active), icon, keycap };
  }

  function tiles(game, list, make, columns = 3) {
    const size = columns * 2, start = game.page * size;
    const result = list.slice(start, start + size).map((entry, i) => make(entry, i % columns, Math.floor(i / columns)));
    if (game.page > 0) result.push(button(189, 462, 74, 38, '上一页', () => game.page--));
    if (start + size < list.length) result.push(button(697, 462, 74, 38, '下一页', () => game.page++));
    return result;
  }

  const PERSONNEL_TABS = [['staff', '在岗'], ['reserve', '待转职'], ['lost', '阵亡']];
  const PERSONNEL_PAGE_SIZE = 6;

  function personnelList(game) {
    const role = game.personnelRole, tab = game.personnelTab;
    let list;
    if (tab === 'lost') list = game.casualties.slice().reverse();
    else if (tab === 'reserve') list = game.residents.filter(p => p.hp > 0 && p.role === 'resident' && !p.merchant);
    else {
      list = game.residents.filter(p => p.role === role && p.hp > 0);
      if (role === 'archer') for (const tower of game.towers.values()) {
        if (tower.garrison) list.push({ ...tower.garrison, tower });
      }
      list.sort((a, b) => a.id - b.id);
    }
    const start = game.page * PERSONNEL_PAGE_SIZE;
    const shown = list.slice(start, start + PERSONNEL_PAGE_SIZE);
    return { list, shown, current: shown.find(p => p.id === game.personnelSelection) || shown[0] };
  }

  function personnelStatus(game, person) {
    if (person.reason) return `第 ${person.chapter} 章 · 第 ${person.day} 日 · ${person.reason}`;
    if (person.tower) return '驻守弓塔';
    if (!person.arrived) return '正在回营';
    if (game.raid?.team.includes(person)) return '远征中';
    if (person.activity) return person.activity;
    return game.inTerritory(person) ? '在营地' : '在营地外';
  }

  function personnelButtons(game, close) {
    const role = game.personnelRole, tab = game.personnelTab, workshop = WORKSHOPS[role];
    const { list, shown, current } = personnelList(game);
    const manage = game.canManagePersonnel(role);
    const ready = manage && current && game.personnelAvailable(current);
    const tools = game.workshops.get(role).tools;
    const currency = workshop.toolCurrency === 'tokens' ? ' 魔晶' : ' 金';
    const result = [close,
      ...Object.entries(WORKSHOPS).filter(([kind]) => game.workshops.has(kind)).map(([kind, item], i) =>
        button(180 + i * 124, 151, 116, 30, item.name, () => game.openPersonnel(kind), '', kind === role)),
      ...PERSONNEL_TABS.map(([key, title], i) => button(180 + i * 93, 193, 86, 30, title, () => {
        game.personnelTab = key;
        game.personnelSelection = null;
        game.page = 0;
      }, '', key === tab)),
      ...shown.map((p, i) => button(180, 231 + i * 38, 272, 34, residentIdentity(p), () => { game.personnelSelection = p.id; },
        personnelStatus(game, p), p === current)),
      button(482, 465, 146, 43, '购置' + workshop.tool, () => game.buyTool(role), `${ROLES[role].cost}${currency}`, manage)];
    if (game.page > 0) result.push(button(180, 470, 82, 30, '上一页', () => game.page--));
    if ((game.page + 1) * PERSONNEL_PAGE_SIZE < list.length) result.push(button(370, 470, 82, 30, '下一页', () => game.page++));
    if (role === 'builder') result.push(button(639, 465, 142, 43, '自动维修', () => game.openMaintenance()));
    if (role === 'priest') result.push(button(639, 465, 142, 43, '自动招募', () => game.openMonastery()));
    // branch quotas: how many of each branch this trade should field; conversion happens by itself
    if (tab === 'staff') {
      const branches = Object.keys(SPECIALTIES).filter(key => SPECIALTIES[key].role === role);
      const payIn = role === 'priest' ? ' 魔晶' : ' 金';
      for (const [i, key] of branches.entries()) {
        const branch = SPECIALTIES[key], y = 342 + i * 47;
        const note = game.camp.level < MAX_CAMP_LEVEL ? `${MAX_CAMP_LEVEL} 级营地解锁 · 可先定名额 ${game.branchTarget(key)}` :
          `名额 ${game.branchTarget(key)} · 现有 ${game.branchCount(key)} · 每人 ${branch.cost}${payIn}`;
        result.push(button(482, y, 232, 43, branch.name, () => game.notice(branch.name + '：' + branch.detail), note));
        result.push({ ...button(718, y, 30, 43, '−', () => game.setBranchTarget(key, -1)), top: true });
        result.push({ ...button(751, y, 30, 43, '+', () => game.setBranchTarget(key, 1)), top: true });
      }
      if (branches.length) return result;
    }
    if (!current || tab === 'lost') return result;
    if (tab === 'reserve') {
      result.push(button(482, 343, 299, 48, '转职为' + ROLES[role].name, () => {
        if (!game.assignPersonnel(current, role)) return;
        game.personnelTab = 'staff';
        game.personnelSelection = current.id;
        game.page = Math.floor(personnelList(game).list.indexOf(current) / PERSONNEL_PAGE_SIZE);
      },
        tools ? '使用 1 件库存装备' : `购置装备 · ${ROLES[role].cost}${currency}`, !!ready));
    } else if (ready) {
      const payer = role === 'priest' ? game.tokens : game.coins;
      if (role === 'farmer') {
        const farm = [...game.farms.values()].find(p => p.owner === current.id);
        if (game.canUpgradeFarm(farm)) {
          const rank = farm.rank + 1, cost = FARM_UPGRADES[rank].price;
          result.push(button(482, 343, 299, 48, `农舍升至 ${rank} 级`, () => game.promotePersonnel(current), `${cost} 金`, payer >= cost));
        }
      }
    }
    return result;
  }

  function slotButtons(game) {
    if (game.modal === 'overwrite') return [
      button(287, 383, 184, 50, '取消覆盖', () => game.showSaveSlots()),
      button(489, 383, 184, 50, '确认覆盖', () => game.selectSaveSlot(game.overwriteSlot, true), '', true)
    ];
    return [
      button(734, 148, 67, 36, '返回', () => { game.modal = null; }),
      ...game.saveSlots.flatMap((save, slot) => {
        const x = 175 + slot * 209;
        return [
          button(x + 12, 330, 170, 48, save ? '继续战役' : '开启新战役', () => game.selectSaveSlot(slot), '', true),
          ...(save ? [button(x + 12, 388, 170, 42, '新战役覆盖此存档', () => game.selectSaveSlot(slot, true))] : [])
        ];
      })
    ];
  }

  function tutorialButtons(game) {
    const training = game.tutorial;
    if (training.completed) return [button(365, 391, 230, 56, '返回主菜单', () => game.exitTutorial(), '', true)];
    if (game.state === 'lost') return [
      button(272, 390, 198, 53, '重试本课', () => game.startTutorial(training.step), '', true),
      button(490, 390, 198, 53, '退出教学', () => game.exitTutorial())
    ];
    if (game.modal === 'pause') return [
      button(341, 240, 278, 51, '继续练习', () => { game.modal = null; }, '', true),
      button(341, 304, 278, 51, '重练本课', () => game.startTutorial(training.step)),
      button(341, 368, 278, 51, '退出教学', () => game.exitTutorial())
    ];
    if (game.modal || game.state !== 'playing' || game.sidePanel) return [];
    return [button(784, 145, 146, 40, training.done ? '下一课' : '跳过本课', () => {
      if (training.step + 1 < root.LongNightTutorial.lessons.length) game.startTutorial(training.step + 1);
      else game.exitTutorial();
    }, '', training.done)];
  }

  function buttons(game, interaction = game.state === 'playing' && !game.modal ? game.interaction() : null) {
    const close = button(746, 112, 62, 34, '返回', () => { game.modal = null; });
    if (game.state === 'campaign' || game.modal === 'atlas') return root.LongNightAtlas.buttons(game);
    if (game.state === 'menu') {
      return game.modal ? slotButtons(game) : [
        { ...button(152, 370, 220, 54, '战役存档', () => game.showSaveSlots(), '三个存档位 · Enter', true), style: 'plaque' },
        { ...button(152, 436, 220, 46, '新手教学', () => game.startTutorial(), '十课掌握全部玩法'), style: 'plaque' }
      ];
    }
    const training = game.tutorial ? tutorialButtons(game) : [];
    if (game.tutorial && (game.state !== 'playing' || game.modal === 'pause')) return training;
    if (game.state === 'lost') return [
      button(271, 391, 198, 56, '再次出征', () => game.restart(), '', true),
      button(491, 391, 198, 56, '返回存档', () => game.showSaveSlots())
    ];
    if (game.state === 'won') return [button(363, 391, 234, 59, '返回存档', () => game.showSaveSlots(), '', true)];
    if (game.state === 'safe') {
      return [...tiles(game, game.safe, (p, x, y) => button(189 + x * 196, 215 + y * 73, 184, 52,
        residentIdentity(p), () => game.togglePerson(p.id),
        residentName(p) + (game.selected.has(p.id) ? ' · 随队出征' : ' · 留守营地'), game.selected.has(p.id))),
      button(365, 452, 230, 55, game.retrying ? '再次出征' : '前往下一区域', () => game.depart(), game.selected.size + ' / ' + TEAM_MAX + ' 人', true)];
    }
    if (game.modal === 'bank') return [close, button(363, 350, 234, 56, '存入 10 金币', () => game.deposit(), '每个游戏日可存一次', true)];
    if (game.modal === 'personnel') return personnelButtons(game, close);
    if (game.modal === 'monastery') {
      const order = recruitment.board(game);
      if (!order) return [close];
      return [close,
        button(642, 112, 95, 34, '人员', () => game.openPersonnel('priest')),
        button(330, 314, 300, 50, `随行护卫 ${order.guards} 人`, () => game.notice('护卫从营地附近空闲的战士和弓箭手里挑'),
          game.camp.level < recruitment.ESCORT.level ? `${recruitment.ESCORT.level} 级营地解锁` :
            `战士或弓箭手 · 现在可派 ${recruitment.escorts(game).length} 人`),
        { ...button(640, 314, 38, 50, '−', () => recruitment.setGuards(game, -1)), top: true },
        { ...button(684, 314, 38, 50, '+', () => recruitment.setGuards(game, 1)), top: true },
        button(245, 384, 219, 54, order.enabled ? '暂停自动招募' : '开启自动招募', () => game.toggleRecruitment(), '', true),
        button(494, 384, 219, 54, '购置魔晶圣印', () => game.buyTool('priest'), `${ROLES.priest.cost} 魔晶`, game.tokens >= ROLES.priest.cost)];
    }
    if (game.modal === 'maintenance') return [close,
      button(642, 112, 95, 34, '人员', () => game.openPersonnel('builder')),
      button(218, 219, 255, 43, game.autoRepair ? '关闭自动维修' : '开启自动维修', () => game.toggleAutoRepair(), '', game.autoRepair),
      button(487, 219, 255, 43, '购置木槌', () => game.buyTool('builder'), '4 金'),
      ...[5, 10].map((gold, k) => button(218 + k * 176, 309, 172, 42, '存入 ' + gold + ' 金', () => game.depositMaintenance(gold))),
      button(570, 309, 172, 42, '取回余额', () => game.withdrawMaintenance()),
      ...['只维修', '升至石矮墙', '升至石高墙'].map((name, k) => button(218 + k * 176, 395, 172, 42, name,
        () => { game.workshops.get('builder').wallTarget = k + 1; }, '', (game.workshops.get('builder').wallTarget ?? 3) === k + 1))];
    if (game.modal === 'parts') return [close];
    if (game.modal === 'magic') {
      const key = game.selectedSpell, spell = SPELLS[key], rank = game.spellRank(key), next = spell.ranks[rank];
      const prerequisite = !game.parts.explore ? '需要引龙古符' : !game.staffAwake ? '先唤醒法杖' : '';
      return [close, ...Object.entries(SPELLS).map(([id, choice], i) => {
        const slot = SPELL_SLOTS.find(s => game.spellSlots[s] === id && game.spellRank(id));
        const level = game.spellRank(id);
        return { ...button(180, 173 + i * 38, 238, 34, choice.name, () => { game.selectedSpell = id; },
          level ? `${level} 阶` : '未学', id === key), icon: SPELL_ICONS[id], iconColors: spellColors(id), keycap: slot?.at(-1) };
      }),
      button(448, 306, 344, 49, next ? (rank ? `升至 ${rank + 1} 阶` : `学习${spell.name}`) : '已满阶',
        () => rank ? game.upgradeSpell(key) : game.learnSpell(key), next ? prerequisite || `${next.cost} 魔晶` : '',
        !!next && !prerequisite && game.tokens >= next.cost),
      ...SPELL_SLOTS.map((slot, i) => {
        const equipped = game.spellSlots[slot] === key && rank;
        return button(448 + i * 175, 367, 169, 45, `${equipped ? '已装备' : '装备到'} ${slot.at(-1)}`,
          () => game.equipSpell(key, slot), '', !!rank);
      }),
      ...(game.staffAwake ? [button(448, 445, 169, 42, '强化法杖伤害', () => game.evolve('staff'), game.staff < 4 ? `${5 + game.staff * 3} 魔晶` : '已满阶'),
        button(623, 445, 169, 42, '强化法杖射速', () => game.evolve('magic'), game.magic < 4 ? `${5 + game.magic * 3} 魔晶` : '已满阶')]
        : [button(448, 445, 344, 42, '唤醒法杖', () => game.awakenStaff(), `${STAFF_AWAKEN_COST} 魔晶`, true)])];
    }
    if (game.modal === 'specialty') return [close, ...game.specialtiesFor(game.specialtyTarget).map((key, i) => {
      const branch = SPECIALTIES[key];
      return button(210 + i * 285, 222, 254, 64, branch.name, () => game.chooseSpecialty(key),
        branch.cost + (branch.role === 'priest' ? ' 魔晶' : ' 金'), true);
    })];
    if (game.modal === 'encounter') {
      const event = game.journey.event;
      if (!event) return [close];
      return [close, button(330, 295, 300, 51, event.accepted ? '继续追踪' : journey.encounters[event.kind][2],
        () => journey.choose(game, 'accept'), '', true),
        ...(!event.accepted && event.kind === 'rescue' ? [button(330, 355, 300, 48, '派两名护卫 · 3 金', () => journey.choose(game, 'guards'))] : []),
        button(330, 415, 300, 48, '放弃此次事件', () => journey.choose(game, 'skip'))];
    }
    if (game.modal === 'pause') return [close,
      ...(game.stage?.lairOnly ? [button(626, 241, 172, 50, game.journey.guide ? '关闭新手引导' : '开启新手引导', () => {
        game.journey.guide = !game.journey.guide;
        game.completedTask = null;
        journey.updateGuide(game);
      })] : []),
      button(341, 240, 278, 51, '继续游戏', () => { game.modal = null; }),
      button(341, 304, 278, 51, '保存进度', () => game.saveManually(), '', true),
      button(341, 368, 278, 51, '保存并返回主菜单', () => game.saveManually(true)),
      ...(game.story && !game.tutorial ? [button(341, 432, 278, 51, '进度地图', () => { game.modal = 'atlas'; game.atlasPick = game.chapter; })] : [])];
    if (game.modal === 'raid') {
      const finalAvailable = game.camp.level >= MAX_CAMP_LEVEL;
      return [close, ...game.discoveredNests().map((n, i) => button(185 + i * 199, 182, 186, 46, n.minor ? '小型魔窟' : '巢穴 ' + n.id,
        () => { if (n.hp > 0) game.raidTarget = n; }, n.hp ? `${Math.ceil(n.hp)}/${n.maxHp} 耐久` : n.minor ? '已摧毁' : '修复中', game.raidTarget === n)),
      ...tiles(game, game.raidCandidates(), (p, x, y) => button(185 + x * 199, 253 + y * 58, 186, 46,
        residentIdentity(p), () => game.togglePerson(p.id), residentName(p) + (game.selected.has(p.id) ? ' · 已选派' : ' · 留守'), game.selected.has(p.id))),
      button(finalAvailable ? 273 : 365, 454, finalAvailable ? 180 : 230, 52, '普通远征', () => game.dispatchRaid(), '一名战士与一名弓箭手起', true),
      ...(game.stage?.lairOnly ? [button(327, 386, 306, 52, '推荐编队 · 已选 ' + game.selected.size + ' 人',
        () => game.assembleExpedition(), '建议 10–12 人 · 战士和弓箭手各半')] : []),
      ...(finalAvailable ? [button(494, 454, 193, 52, '主巢决战', () => game.dispatchRaid(true), '15–20 人 · 攻城车可选', true),
        button(540, 390, 228, 43, '推荐编队 · ' + game.selected.size + ' 人', () => game.assembleExpedition(), '自动挑选最多 18 人')] : [])];
    }
    if (game.modal === 'map') return [close, ...knownSites(game).map(site => {
      const p = mapPoint(site, fitMap(game, MAP_FRAME, true));
      return button(p.x - 10, p.y - 9, 20, 20, null, () => { game.tracked = site; game.modal = null; });
    })];
    const follower = ['promote', 'specialize'].includes(interaction?.kind) && game.canHireFollower(interaction.site) ? interaction.site : null;
    if (game.canDragPlan(game.buildMode)) return [
      button(126, 19, 46, 27, '暂停', () => game.openModal('pause')),
      ...wallTools(game), ...sidebarButtons(game), ...training
    ];
    const guided = game.stage?.lairOnly && game.journey.guide;
    const magicVisible = !guided || game.journey.milestones.crystals || game.staffAwake || game.tokens;
    const troops = !guided || game.residents.some(p => p.arrived && ['archer','warrior','priest'].includes(p.role));
    const event = game.journey.event;
    return [button(126, 19, 46, 27, '暂停', () => game.openModal('pause')),
      ...(!game.tutorial ? [button(283, 20, 42, 27, '×' + game.speed, () => journey.speed(game), '', game.speed > 1)] : []),
      ...(event && !game.sidePanel ? [button(14, 141, 158, 45, journey.encounters[event.kind][0], () => game.openModal('encounter'),
        (event.accepted ? '进行中' : '查看机会') + ' · ' + Math.ceil(game.phaseLeft) + ' 秒', true)] : []),
      ...(magicVisible ? [button(499, 61, 110, 28, null, () => game.openModal('magic'))] : []),
      button(783, 11, 162, 82, null, () => game.openModal('map')),
      ...(!game.stage || game.materialCount && !game.stage.goalText ? [button(616, 11, 151, 82, null, () => game.openModal('parts'))] : []),
      ...(game.canIssueOrders && troops ? [
        // V rallies the troops to the king; the small button aims a post elsewhere (touch has no right-click)
        { ...button(751, 103, 104, 28, game.nightPost ? '撤回' : '集合', () => game.toggleDefense(), '', !!game.nightPost), icon: 'shield', keycap: 'V' },
        { ...button(859, 103, 86, 28, game.nightPostAiming ? '取消' : '选位', () => game.aimNightPost(), '', game.nightPostAiming) }
      ] : game.raid?.final && !game.raid.returning ? [{ ...button(751, 103, 194, 28, '全队集结',
        () => game.toggleDefense()), icon: 'shield', keycap: 'V' }] : []),
      ...(!guided || game.residents.length || game.sidePanel ? [action(14, 104, '营地', 'build', 'B', () => game.openConstruction(), !!game.sidePanel)] : []),
      ...(magicVisible ? [action(124, 123, '技能', 'staff', 'R', () => game.openSkills(), game.modal === 'magic')] : []),
      ...(!guided || game.raid || game.discoveredNests().length ? [action(253, 111, !game.raid ? '远征' : game.raid.returning ? '返营中' : '取消远征', 'sword', 'T',
        () => game.raid ? game.cancelRaid() : game.prepareRaid(), !!game.raid)] : []),
      ...(game.map.altar && !game.dragon && !(game.journey.guardSeconds > 0) ? [action(370, 120, game.gathering ? '取消集结' : '集结', 'signal', 'X', () => game.toggleGather())] : []),
      ...(follower ? [{ ...action(573, 141, follower.follow ? '解除跟随' : '雇作随从 · 2 金', 'shield', '', () => game.toggleFollower(follower)), y: 507 }] : []),
      ...(!magicVisible ? [] : game.staffAwake
        ? SPELL_SLOTS.map((slot, i) => ({ ...button(500 + i * 108, 536, 103, 52, SPELLS[game.spellSlots[slot]].name,
          () => game.useSpell(slot, true)), style: 'skill', slot }))
        : guided ? [] : [action(500, 213, '法杖与法术', 'staff', '', () => game.openModal('magic'))]),
      ...(interaction ? [action(720, 226, interaction.label, 'hand', 'F', () => game.interact(), true)] : []),
      ...(game.buildMode === 'field' ? [button(583, 455, 126, 36, '取消选址', () => game.cancelBuildMode())] : []),
      ...wallUpgrades(game), ...sidebarButtons(game), ...training];
  }

  function orderName(mode) {
    if (mode === 'bank') return BANK_SITE.name;
    if (WORKSHOP_UPGRADES[mode]) return WORKSHOP_UPGRADES[mode].name;
    return (PLANS[mode] || WORKSHOPS[mode])?.name;
  }

  // wall tool: click the start, click the end; the bar only keeps snapping, undo, dropping the start and exit
  function wallTools(game) {
    return [
      button(14, 550, 120, 38, game.wallSnap ? '吸附开' : '吸附关', () => { game.wallSnap = !game.wallSnap; },
        game.touchMode ? '' : 'Shift 临时关闭', game.wallSnap && !game.shiftHeld),
      button(139, 550, 120, 38, '撤销', () => game.undoWalls(), game.touchMode ? '仅未开工' : 'Ctrl + Z'),
      ...(game.wallChain ? [button(264, 550, 120, 38, '取消起点', () => { game.wallChain = null; }, game.touchMode ? '' : '右键')] : []),
      button(798, 550, 148, 38, '退出建墙', () => game.cancelBuildMode(), game.touchMode ? '' : 'Esc')
    ];
  }

  function wallUpgrades(game) {
    const i = game.inspectedWall, wall = game.walls.get(i);
    if (!wall || game.inspectedResident || game.sidePanel || game.buildMode || game.tutorial) return [];
    const actions = [];
    for (const segment of [false, true]) {
      if (segment && wall.gate) continue;
      const quote = game.upgradeQuote(i, segment);
      if (segment && quote.plans.length <= 1 && quote.plans[0]?.i === i) continue;
      if (!quote.plans.length) {
        // say why instead of showing nothing, e.g. no senior builder yet
        if (!segment && quote.problem) actions.push(button(16, 311, 192, 38, wall.gate ? '升级营门' : '单格升级',
          () => game.notice(quote.problem), quote.problem));
        continue;
      }
      actions.push({ ...button(16, 311 + actions.length * 42, 192, 38,
        segment ? '整段升级' : wall.gate ? '升级营门' : '单格升级',
        () => game.commitWalls(game.upgradeQuote(i, segment)),
        quote.plans.length + ' 处 · ' + quote.cost + ' 金' + (quote.problem ? ' · ' + quote.problem : '')),
        wallQuote: quote });
    }
    return actions;
  }

  function wallHint(game, preview) {
    const exit = game.touchMode ? '' : ' · Esc 退出';
    if (!game.wallChain) return (game.buildMode === 'wall' ? '点起点，再点终点建墙' : '点起点墙体，再点终点整段升级') + exit;
    const gates = preview.plans.filter(p => p.along).length;
    const count = preview.plans.length - gates;
    return '点终点' + (preview.snapped ? '（吸附）' : '') + ' · ' + count + ' 段' + (gates ? ' · ' + gates + ' 座门' : '') +
      ' · ' + preview.cost + ' 金' + (preview.skipped.length ? ' · 跳过 ' + preview.skipped.length + ' 格' : '') +
      (preview.problem ? ' · ' + preview.problem : '');
  }

  function sidebarBounds(game) {
    const tab = CAMP_TABS.find(item => item.key === game.sidePanel);
    return tab ? { x: 755, y: 137, w: 192, h: 69 + tab.rows * (tab.rowHeight || 41) } : null;
  }

  function sidebarButtons(game) {
    if (!game.sidePanel) return [];
    function choose(key, level) {
      if (game.camp.level < level) return game.notice(`${level} 级营地解锁`);
      game.wallChain = null;
      game.inspectedWall = null;
      game.inspectedResident = null;
      game.buildMode = key;
      game.messageTimer = 0;
    }
    function workshopItem(key, item) {
      const ws = game.workshops.get(key), toolCost = ROLES[key]?.cost;
      if (ws && toolCost) {
        // built workshops show staff against the target; the − / + buttons beside the row set the target
        const staff = game.staffCount(key);
        return [item.name, ws.target ? `${staff}/${ws.target} 人 · 自动` : `${staff} 人 · 按 + 设目标`,
          () => game.openPersonnel(key), key, key];
      }
      const price = item.crystalCost ? `${item.price} 金 + ${item.crystalCost} 魔晶` : `${item.price} 金 · 建在营地旁`;
      return [item.name, ws ? '已建成' : game.workshopLock(key) || price,
        () => ws ? game.notice('已建成') : game.selectWorkshop(key), key];
    }
    // a workshop upgrade promotes the whole trade; the note says what stands in the way
    const tradeUpgrade = kind => {
      const rule = WORKSHOP_UPGRADES[kind], shop = game.workshops.get(rule.role);
      const note = shop?.rank >= 2 ? '已升级 · 全员高级' : game.planAt(shop?.cell) ? '建筑师施工中' :
        game.camp.level < rule.level ? `${rule.level} 级营地解锁` : !shop ? '需要' + WORKSHOPS[rule.role].name :
          (rule.crystalCost ? `${rule.crystalCost} 魔晶` : `${rule.price} 金`) + ' · 全员升阶';
      return [rule.name, note, () => game.planWorkshopUpgrade(kind), kind];
    };
    const siege = game.inspectSiegeUpgrade();
    const siegeNote = !game.siegeCarts.length ? '先在施工栏造攻城车' : !siege.rank ? '已满级' :
      siege.problem && !siege.problem.startsWith('需要') ? siege.problem : `升 ${siege.rank} 级 · ${siege.cost} 金`;
    const items = game.sidePanel === 'construction' ? Object.entries(PLANS).map(([key, item]) => [item.name,
      game.camp.level < item.level ? `${item.level} 级解锁` : key === 'tower' ? '选地新建或升阶' :
        key === 'farm' ? `${item.price} 金起` : key === 'field' ? '框选 2×2 · 免费' : item.price ? `${game.planPrice(key)} 金` : '规划',
      () => choose(key, item.level), key])
      : game.sidePanel === 'workshops' ? Object.entries(WORKSHOPS).filter(([key]) => key !== 'priest').map(([key, item]) => workshopItem(key, item)).concat([
        ['自动维修', game.workshops.has('builder') ? (game.autoRepair ? `开 · 保留 ${game.maintenanceReserve} 金` : '关') : '需要木匠棚', () => game.toggleAutoRepair()],
        [BANK_SITE.name, game.bank ? '靠近后可存款' : game.bankPending ? '免费 · 点击开设' : '护送富商后解锁', () => game.selectBankSite(), 'bank'],
        workshopItem('priest', WORKSHOPS.priest)
      ]) : [
        ...Object.keys(WORKSHOP_UPGRADES).map(tradeUpgrade),
        ['升级攻城车', siegeNote, () => game.upgradeSiege()],
        [game.camp.level >= game.campCap ? '营地已满级' : '升级营地', game.camp.level === MAX_CAMP_LEVEL ? '已满级 · 可修复' :
          game.camp.level >= game.campCap ? `本章最高 ${game.campCap} 级` : `${CAMP_UPGRADE_COSTS[game.camp.level]} 金 · 篝火旁`,
          () => game.camp.level === MAX_CAMP_LEVEL ? game.repairCamp() : game.upgrade()],
        ['强化射速', game.magic < 4 ? `${5 + game.magic * 3} 魔晶` : '已满阶', () => game.evolve('magic')],
        ['打造' + PARTS.craft, game.parts.craft ? '已完成' : game.foundation ? '制作中' : '3 级 · 两名建筑师', () => game.craftFoundation()],
        ['修复营地', game.camp.level < 3 ? '3 级解锁' : '7 金', () => game.repairCamp()]
      ];
    const height = CAMP_TABS.find(tab => tab.key === game.sidePanel)?.rowHeight || 41;
    // staffing target steppers come first so they win the click over the row beneath them
    const steppers = items.flatMap(([, , , , staff], i) => staff ? [
      { ...button(886, 175 + i * height + (height - 26) / 2, 22, 22, '−', () => game.setStaffTarget(staff, -1)), top: true },
      { ...button(911, 175 + i * height + (height - 26) / 2, 22, 22, '+', () => game.setStaffTarget(staff, 1)), top: true }] : []);
    return [...steppers, button(910, 142, 27, 26, '×', () => game.setPanel(null)),
      ...CAMP_TABS.map((tab, i) => button(767 + i * 47, 142, 44, 26, tab.title,
        () => game.setPanel(tab.key), '', game.sidePanel === tab.key)),
      ...items.map(([name, note, run, key, staff], i) => {
        let icon = key;
        if (game.sidePanel === 'workshops') icon = ROLE_ICONS[key] || 'build';
        if (game.sidePanel === 'upgrades') icon = ['build', 'bow', 'shield', 'seal', 'siege', 'fire', 'gem', 'altar', 'build'][i];
        return { ...button(768, 175 + i * height, 170, height - 4, name, run, note, !!key && game.buildMode === key),
          icon, keycap: staff ? '' : String(i + 1), shortcut: 'Digit' + (i + 1) };
      })];
  }

  function panel(c, x, y, w, h, fill = PANEL, edge = BORDER) {
    art.rect(c, x + 2, y + h, w - 2, 3, '#05090880');
    art.rect(c, x, y, w, h, '#0a110fef');
    art.rect(c, x + 2, y + 2, w - 4, h - 4, edge);
    art.rect(c, x + 3, y + 3, w - 6, h - 6, fill);
    if (h > 20) {
      art.rect(c, x + 3, y + 3, w - 6, Math.min(10, Math.floor(h / 4)), '#ffffff08');
      art.rect(c, x + 3, y + h - 6, w - 6, 3, '#00000024');
    }
    art.rect(c, x + 6, y + 4, w - 12, 1, '#f1d29a2e');
    for (const [dx, dy] of [[2, 2], [w - 6, 2], [2, h - 6], [w - 6, h - 6]]) {
      art.rect(c, x + dx, y + dy, 4, 4, '#7a6141');
      art.rect(c, x + dx + 1, y + dy + 1, 2, 2, '#d6b47a');
    }
  }

  function dim(c, alpha) {
    c.fillStyle = 'rgba(6,10,12,' + alpha + ')';
    c.fillRect(0, 0, 960, 600);
  }

  function heading(game, label, x, y, align = 'left', color = null) {
    art.pixelText(game.ctx, label, x, y, { size: 15, scale: 2, align, weight: 900,
      ramp: color ? [color, color] : ['#fff0c8', '#f1c77f', '#d39a52'], outline: '#130c07', shadow: '#00000080' });
  }

  function hovered(game, b) {
    const p = game.pointer;
    return !game.touchMode && p.hover && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }

  function drawPersonnel(game) {
    const role = game.personnelRole, tab = game.personnelTab;
    const { list, current } = personnelList(game);
    const shop = game.workshops.get(role), manage = game.canManagePersonnel(role);
    heading(game, WORKSHOPS[role].name + ' · 人员', 180, 132);
    game.text(`${shop.tools} 件装备 · ${game.coins} 金 · ${game.tokens} 魔晶`, 482, 210, 14, MUTE);
    game.text(`${game.page + 1} / ${Math.max(1, Math.ceil(list.length / PERSONNEL_PAGE_SIZE))} 页`, 316, 485, 12, MUTE, 'center');
    if (!current) {
      game.text(tab === 'lost' ? '暂无阵亡记录' : tab === 'reserve' ? '暂无待转职居民' : '暂无该职业的在岗人员', 482, 256, 17, TEXT);
      return;
    }
    const farm = role === 'farmer' && tab === 'staff' ? [...game.farms.values()].find(p => p.owner === current.id) : null;
    game.text(residentIdentity(current), 482, 249, 26, GOLD, 'left', '800');
    game.text(residentName(current) + (farm ? ` · ${farm.rank} 级农舍` : ''), 482, 281, 15, TEXT);
    if (current.reason || current.tower) {
      const status = current.tower ? `驻守 ${current.tower.rank} 级弓塔 · 工事耐久 ${Math.ceil(current.tower.hp)}/${current.tower.maxHp}` : personnelStatus(game, current);
      game.text(status, 482, 309, 14, current.reason ? '#eda795' : MUTE);
      return;
    }
    game.text(`${personnelStatus(game, current)} · 生命 ${Math.ceil(current.hp)}/${residentMaxHp(current)}`, 482, 310, 14, MUTE);
    if (!manage) game.text('回到篝火旁或对应工坊后可调整人员。', 482, 441, 13, MUTE);
    else if (!game.personnelAvailable(current)) game.text('该居民回营且结束当前任务后可调整。', 482, 441, 13, MUTE);
  }

  // a cover-menu plaque drawn on the 2-pixel sprite grid: stepped corners, a thick dark outline, a bevelled
  // rim, corner rivets and pixel-font lettering, so it matches the title lockup and the sprites
  function plaque(game, b) {
    const c = game.ctx, hot = hovered(game, b), u = 2;
    const x = b.x, y = b.y + (hot ? -u : 0), w = b.w, h = b.h;
    const notched = (px, py, pw, ph, n, color) => {
      art.rect(c, px + n, py, pw - n * 2, ph, color);
      art.rect(c, px, py + n, pw, ph - n * 2, color);
    };
    const tone = b.active ? { rim: hot ? '#e2b062' : '#c48f4c', lit: '#f6d48d', face: hot ? '#74502a' : '#603f21', top: '#8f6234', low: '#3e2814' }
      : { rim: hot ? '#93795a' : '#715c44', lit: '#b9a07a', face: hot ? '#36443a' : '#28322c', top: '#3f4c40', low: '#18201b' };
    notched(x + u * 2, b.y + h + u, w - u * 2, u * 2, u, '#00000070');
    notched(x, y, w, h, u * 2, '#120b07');
    notched(x + u, y + u, w - u * 2, h - u * 2, u, tone.rim);
    art.rect(c, x + u * 2, y + u, w - u * 6, u, tone.lit);
    art.rect(c, x + u, y + u * 2, u, h - u * 6, tone.lit);
    art.rect(c, x + u * 2, y + u * 2, w - u * 4, h - u * 4, '#120b07');
    art.rect(c, x + u * 3, y + u * 3, w - u * 6, h - u * 6, tone.face);
    art.rect(c, x + u * 3, y + u * 3, w - u * 6, u, tone.top);
    art.rect(c, x + u * 3, y + h - u * 4, w - u * 6, u, tone.low);
    for (const dx of [u * 5, w - u * 8]) for (const dy of [u * 5, h - u * 8]) {
      art.rect(c, x + dx, y + dy, u * 3, u * 3, '#120b07');
      art.rect(c, x + dx + u, y + dy + u, u, u, b.active ? '#f6d48d' : '#a99067');
    }
    if (hot) {
      const mx = x - u * 7, my = y + h / 2;
      art.rect(c, mx, my - u * 3, u, u * 6, '#120b07');
      art.rect(c, mx + u, my - u * 3, u, u * 6, '#f2cc84');
      art.rect(c, mx + u * 2, my - u * 2, u, u * 4, '#f2cc84');
      art.rect(c, mx + u * 3, my - u, u, u * 2, '#fff1c5');
    }
    const title = b.active ? ['#fff7de', '#ffe3a6', '#f0bf72'] : ['#f2ecdc', '#d8cfb6', '#b9ae92'];
    art.pixelText(c, b.title, x + w / 2, y + h * (b.note ? 0.4 : 0.5), { size: 11, scale: 2, align: 'center', weight: 500, threshold: 100,
      ramp: title, outline: '#120b07', shadow: '#00000080' });
    if (b.note) art.pixelText(c, b.note, x + w / 2, y + h * 0.74, { size: 11, scale: 1, align: 'center', weight: 400, threshold: 90,
      ramp: [b.active ? '#f6d48d' : '#a9b3a5'], outline: null, shadow: '#00000099' });
  }

  // a skill slot: the spell's icon in a dark well with the cooldown drawn down over it, then its name,
  // rank and crystal price; a gold rim while it waits for a target
  function skillSlot(game, b) {
    const c = game.ctx, key = game.spellSlots[b.slot], spell = SPELLS[key], rank = game.spellRank(key);
    const rule = spell.ranks[Math.max(0, rank - 1)], time = game.spellTimers[key] || 0;
    const price = key === 'bounty' ? rule.crystals : spell.castCost || 0, short = game.tokens < price;
    const aiming = game.spellAiming === key, ready = rank > 0 && time <= 0 && !short, hot = hovered(game, b);
    panel(c, b.x, b.y, b.w, b.h, aiming ? '#5d4a2c' : hot ? '#334438' : '#27352e', aiming ? '#f2cc84' : ready ? '#b6925f' : BORDER);
    const well = { x: b.x + 5, y: b.y + 5, s: 42 };
    art.rect(c, well.x, well.y, well.s, well.s, '#141b18');
    art.rect(c, well.x + 1, well.y + 1, well.s - 2, well.s - 2, ready ? '#24302a' : '#1b221f');
    art.icon(c, SPELL_ICONS[key], well.x + 4, well.y + 4, 3.4, rank ? spellColors(key) : ['#6d6a62', '#4c4a45', '#33312d']);
    if (time > 0 && rule.recovery > 0) {
      const cover = Math.ceil(well.s * Math.min(1, time / rule.recovery));
      art.rect(c, well.x, well.y, well.s, cover, '#0b100ec8');
      game.text(String(Math.ceil(time)), well.x + well.s / 2, well.y + well.s / 2 + 1, 17, '#fff1d4', 'center', '800');
    } else if (!rank) art.rect(c, well.x, well.y, well.s, well.s, '#0b100e90');
    if (aiming) for (const [dx, dy] of [[0, 0], [well.s - 4, 0], [0, well.s - 4], [well.s - 4, well.s - 4]]) art.rect(c, well.x + dx, well.y + dy, 4, 4, '#f2cc84');
    const tx = b.x + 53;
    game.text(spell.name, tx, b.y + 14, spell.name.length > 3 ? 11 : 14, rank ? TEXT : MUTE, 'left', '800');
    game.text(!rank ? '未学' : key === 'bounty' ? '无冷却' : `${rank} 阶`, tx, b.y + 29, 10, rank ? GOLD : MUTE, 'left');
    for (let i = 0; i < rank; i++) art.rect(c, well.x + well.s - 7 - i * 6, well.y + well.s - 6, 4, 3, '#f2cc84');
    art.icon(c, 'gem', tx - 1, b.y + 36, 1.1, short ? ['#f19a86', '#b4574a', '#5e2a24'] : ['#d6bcff', '#9a74d8', '#4f3b78']);
    game.text(key === 'bounty' ? `${price}→${rule.gold}金` : price ? `${price} 魔晶` : '免费', tx + 13, b.y + 42, 10, short ? '#f19a86' : '#cdb6f2', 'left');
    art.rect(c, well.x - 2, well.y - 2, 13, 13, '#1b241f');
    art.rect(c, well.x - 2, well.y - 2, 13, 1, '#6a5638');
    game.text(b.slot.at(-1), well.x + 4.5, well.y + 5, 10, GOLD, 'center', '800');
  }

  function renderButton(game, b) {
    if (!b.title) return;
    if (b.style === 'plaque') return plaque(game, b);
    if (b.style === 'skill') return skillSlot(game, b);
    const hot = hovered(game, b);
    panel(game.ctx, b.x, b.y, b.w, b.h, b.active ? (hot ? '#664d33' : '#55412d') : (hot ? '#334438' : '#27352e'),
      b.active || hot ? '#b6925f' : BORDER);
    if (b.icon) art.icon(game.ctx, b.icon, b.x + 8, b.y + (b.h - 18) / 2, 1.8, b.iconColors);
    const align = b.icon ? 'left' : 'center';
    const x = b.icon ? b.x + 33 : b.x + b.w / 2;
    const titleSize = b.icon ? (b.title.length > 9 ? 12 : 14) : (b.w > 157 ? 16 : 14);
    game.text(b.title, x, b.y + b.h * (b.note ? 0.34 : 0.5), titleSize, TEXT, align, '800');
    if (b.note) game.text(b.note, x, b.y + b.h * 0.73, 10, b.active ? GOLD : MUTE, align);
    if (b.keycap) {
      art.rect(game.ctx, b.x + b.w - 21, b.y + (b.h - 15) / 2, 14, 15, '#1b241f');
      game.text(b.keycap, b.x + b.w - 14, b.y + b.h / 2, 10, GOLD, 'center');
    }
  }

  function knownSites(game) {
    const group = recruitment.trip(game), target = group?.target;
    const guide = group && game.residents.find(p => p.id === group.priest && p.hp > 0 && distance(p, game.camp) > 100);
    return [{ ...game.camp, color: game.map.altar ? '#d2ade8' : '#ffc879', label: game.map.altar ? '主营地 · 祭坛' : '主营地' },
      ...game.map.refugees.map(p => {
        const peril = threats.refugeePeril(game, p);
        const note = peril || (p.cell === target ? '招募队前往' : '');
        return { ...p, color: peril ? '#ed9680' : p.cell === target ? '#bce7aa' : '#e3cb8f', label: note ? `难民营 · ${note}` : '难民营' };
      }),
      ...(guide ? [{ x: guide.x, y: guide.y, color: '#9fe2bf', label: target === null ? '招募队返程' : '招募队' }] : []),
      ...game.map.nests.map(p => ({ ...p, color: p.hp > 0 ? '#e38883' : '#81716a', label: p.minor ? '小型魔窟' : '巢穴 ' + p.id })),
      ...game.satelliteNests.map(p => ({ ...p, color: ['#9fb17b', '#d1b878', '#db8f9d'][(p.stage || 1) - 1],
        label: '孢囊小巢 ' + (p.stage || 1) + ' 阶' })),
      ...game.map.materials.filter(p => !p.taken).map(p => ({ ...p, color: '#a5b9e6', label: PARTS.explore })),
      ...(game.mountSite ? [{ ...game.mountSite, color: '#e8ae70', label: '黑马' }] : []),
      ...(game.bank?.site ? [{ ...game.bank.site, color: '#d4a1df', label: BANK_SITE.name }] : []),
      ...(game.merchantSite ? [{ ...game.merchantSite, color: '#d4a1df', label: '富商' }] : [])].filter(p => game.exploration.has(p));
  }

  const exploredBounds = new WeakMap();

  // World-space rectangle that frames everything explored so far (cached until exploration grows).
  function exploredArea(game) {
    const cached = exploredBounds.get(game.exploration);
    if (cached && cached.count === game.exploration.count) return cached;
    let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    for (const [row, a, b] of game.exploration.revealedRuns()) {
      top = Math.min(top, row); bottom = Math.max(bottom, row);
      left = Math.min(left, a); right = Math.max(right, b);
    }
    const area = Number.isFinite(top) ? { count: game.exploration.count, x0: left * SIZE, x1: right * SIZE, y0: top * SIZE, y1: (bottom + 1) * SIZE }
      : { count: game.exploration.count, x0: 0, x1: WIDTH, y0: 0, y1: game.map.rows * SIZE };
    exploredBounds.set(game.exploration, area);
    return area;
  }

  function fitMap(game, frame, zoom = false) {
    const fullHeight = game.map.rows * SIZE;
    // corner maps only show their span of columns; the open sea beyond it is left out
    const [left, right] = game.map.span ? game.map.span.map(col => col * SIZE) : [0, WIDTH], spanW = right - left;
    let x0 = left, y0 = 0, w = spanW, h = fullHeight;
    if (zoom) {
      const area = exploredArea(game), pad = 3 * SIZE;
      const minW = 30 * SIZE, minH = minW * frame.h / frame.w;
      const cx = (area.x0 + area.x1) / 2, cy = (area.y0 + area.y1) / 2;
      w = Math.min(spanW, Math.max(minW, area.x1 - area.x0 + pad * 2));
      h = Math.min(fullHeight, Math.max(minH, area.y1 - area.y0 + pad * 2));
      // match the frame's aspect so the zoomed map fills the panel
      if (w / h < frame.w / frame.h) w = Math.min(spanW, h * frame.w / frame.h);
      else h = Math.min(fullHeight, w * frame.h / frame.w);
      x0 = clamp(cx - w / 2, left, right - w); y0 = clamp(cy - h / 2, 0, fullHeight - h);
    }
    const scale = Math.min(frame.w / w, frame.h / h);
    return { x: frame.x + (frame.w - w * scale) / 2 - x0 * scale, y: frame.y + (frame.h - h * scale) / 2 - y0 * scale, scale,
      w: WIDTH * scale, h: fullHeight * scale,
      clip: { x: frame.x + (frame.w - w * scale) / 2, y: frame.y + (frame.h - h * scale) / 2, w: w * scale, h: h * scale } };
  }

  function mapPoint(p, fit) { return { x: fit.x + p.x * fit.scale, y: fit.y + p.y * fit.scale }; }

  function raidBearings(game, warning) {
    return [...new Set(warning.fronts.map(nest => {
      const angle = Math.atan2(nest.y - game.camp.y, nest.x - game.camp.x);
      return (Math.round(angle * 4 / Math.PI) + 8) % 8;
    }))];
  }

  function raidCaption(game, warning, bearings) {
    const phase = warning.phase === 'blood' ? '血月' : '夜袭';
    return phase + (game.night ? '来袭' : '预警') + ' · ' + (bearings.map(i => BEARINGS[i]).join(' / ') || '主巢沉寂');
  }

  function raidArrow(c, fit, bearing, color, size) {
    const angle = bearing * Math.PI / 4;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const box = fit.clip;
    const x = box.x + box.w / 2 + Math.round(dx) * (box.w / 2 - size * 1.2);
    const y = box.y + box.h / 2 + Math.round(dy) * (box.h / 2 - size * 1.2);
    c.save(); c.translate(x, y); c.rotate(angle);
    c.beginPath(); c.moveTo(-size, 0); c.lineTo(size * 0.6, -size * 0.66);
    c.lineTo(size * 0.6, size * 0.66); c.closePath();
    c.fillStyle = color; c.fill(); c.lineWidth = 1.75; c.strokeStyle = '#362321'; c.stroke();
    c.restore();
  }

  // runs of explored mountain and sea tiles per row as [row, from, to, sea], cached until more
  // of the map is revealed
  const cliffCache = new WeakMap();
  function cliffRuns(game) {
    const cliffs = game.nav.cliffs, sea = game.map.sea || new Set(), tiles = game.exploration.tiles;
    if (!cliffs.size) return [];
    const key = game.exploration.count + ':' + game.exploration.origin + ':' + game.exploration.radius;
    const cached = cliffCache.get(game.exploration);
    if (cached?.key === key) return cached.runs;
    const runs = [];
    for (let row = 0; row < game.map.rows; row++) {
      let start = -1, kind = 0;
      for (let col = 0; col <= COLS; col++) {
        const i = row * COLS + col, on = col < COLS && tiles[i] === 1 && cliffs.has(i) ? (sea.has(i) ? 2 : 1) : 0;
        if (start >= 0 && on !== kind) { runs.push([row, start, col, kind === 2]); start = -1; }
        if (on && start < 0) { start = col; kind = on; }
      }
    }
    cliffCache.set(game.exploration, { key, runs });
    return runs;
  }

  function drawMap(game, frame, large, warning) {
    const c = game.ctx;
    const fit = fitMap(game, frame, large);
    const { x, y, w, h, scale } = fit;
    panel(c, frame.x - 2, frame.y - 2, frame.w + 4, frame.h + 4, '#192521');
    c.save();
    c.beginPath(); c.rect(fit.clip.x, fit.clip.y, fit.clip.w, fit.clip.h); c.clip();
    art.rect(c, x, y, w, h, '#18231e');
    // parchment-like terrain: explored land lighter, with a darker rim
    for (const [row, a, b] of game.exploration.revealedRuns()) {
      art.rect(c, x + a * SIZE * scale - 1, y + row * SIZE * scale - 1, (b - a) * SIZE * scale + 2.5, SIZE * scale + 2.5, '#2e4436');
    }
    for (const [row, a, b] of game.exploration.revealedRuns()) {
      art.rect(c, x + a * SIZE * scale, y + row * SIZE * scale, (b - a) * SIZE * scale + 0.5, SIZE * scale + 0.5, '#46684f');
    }
    // explored mountains and sea on the corner map
    for (const [row, a, b, sea] of cliffRuns(game)) {
      art.rect(c, x + a * SIZE * scale, y + row * SIZE * scale, (b - a) * SIZE * scale + 0.5, SIZE * scale + 0.5, sea ? '#28566b' : '#6b6458');
    }
    const grid = large ? 10 * SIZE * scale : w / 8;
    for (let gx = x + grid; gx < x + w; gx += grid) art.rect(c, gx, y, 1, h, '#b3c3881a');
    for (let gy = y + grid; gy < y + h; gy += grid) art.rect(c, x, gy, w, 1, '#b3c3881a');
    const dot = large ? 8 : 4;
    const labels = [];
    const sites = knownSites(game);
    for (const site of sites) {
      const p = mapPoint(site, fit);
      if (site.id && site.footprint && site.hp > 0) {
        const size = threats.radius(site);
        art.ellipse(c, p.x, p.y, size * scale, size * scale, '#b86c7d24', '#dc8c7b82');
      }
      art.rect(c, p.x - dot / 2 - 1, p.y - dot / 2 - 1, dot + 2, dot + 2, '#0d1411');
      art.rect(c, p.x - dot / 2, p.y - dot / 2, dot, dot, site.color);
      if (!large) continue;
      // greedy label placement: try below, above, right, left; skip if every slot collides
      const width = site.label.length * 12 + 8;
      const slots = [[0, 14], [0, -14], [width / 2 + 8, 0], [-width / 2 - 8, 0]];
      for (const [dx, dy] of slots) {
        const box = { x: p.x + dx - width / 2, y: p.y + dy - 8, w: width, h: 16 };
        if (labels.some(o => box.x < o.x + o.w && o.x < box.x + box.w && box.y < o.y + o.h && o.y < box.y + box.h)) continue;
        labels.push(box);
        art.rect(c, box.x, box.y + 1, box.w, box.h - 2, '#0f1712b8');
        game.text(site.label, p.x + dx, p.y + dy, 12, TEXT, 'center');
        break;
      }
    }
    if (game.tracked && game.exploration.has(game.tracked)) {
      const p = mapPoint(game.tracked, fit);
      art.ellipse(c, p.x, p.y, dot, dot, null, GOLD);
    }
    if (game.nightPost) {
      const at = mapPoint(game.nightPost, fit);
      art.ellipse(c, at.x, at.y, dot, dot, null, '#9ed8ff');
    }
    for (const alert of game.wallAlerts.values()) {
      if (!game.exploration.has(alert)) continue;
      const at = mapPoint(alert, fit), color = alert.kind === 'breach' ? '#ff8c77' : '#f5bf65';
      art.rect(c, at.x - dot / 2, at.y - dot / 2, dot, dot, color);
      if (large) game.text(alert.kind === 'breach' ? '破口' : '告急', at.x, at.y - 11, 11, color, 'center');
    }
    const me = mapPoint(game.player, fit);
    art.rect(c, me.x - 3, me.y - 3, 7, 7, '#1b140c');
    art.rect(c, me.x - 2, me.y - 2, 5, 5, '#fff2be');
    c.restore();
    if (warning) for (const bearing of raidBearings(game, warning)) {
      raidArrow(c, fit, bearing, warning.phase === 'blood' ? PERIOD.blood : '#ffc37d', large ? 12 : 6);
    }
  }

  function guidance(game) {
    if (game.dragon) return game.dragon.arrival ? '飞龙将在 ' + Math.ceil(game.dragon.arrival) + ' 秒后抵达 · 居民集结 ' + game.boarded.length + '/' + game.residents.length : '飞龙已降落 · 居民集结 ' + game.boarded.length + '/' + game.residents.length;
    if (game.stage?.rule === 'endless' && game.map.altar && game.journey.guardSeconds === null) return '整备防线 · 祭坛按 F 开启最后的长夜';
    if (game.map.altar) return '祭坛已就绪 · 回主营地按 F 召唤飞龙 · X 提前集结';
    if (game.bankPending) return '富商已回营 · 在篝火旁按 F 开设银行';
    if (!game.workshops.has('archer')) return '回到篝火旁按 F 建猎弓工坊 · 5 金';
    if (game.exploreCargo) return '把' + PARTS.explore + '带回营地，按 F 交付';
    if (!game.residents.some(p => p.role === 'archer') && !game.workshops.get('archer').tools) return '靠近猎弓工坊按 F 打开人员面板，购置猎弓';
    if (!game.residents.length) return '探索附近的难民营，花 3 金币招募并护送回营';
    if (!game.hasMount && game.mountSite && distance(game.player, game.mountSite) < 110)
      return '靠近黑马按 F 上马 · 5 金';
    if (!game.residents.some(p => p.role === 'builder')) return '在营地的工坊页修建木匠棚，让居民领取木槌';
    if (game.stage?.goal === 'bloodMoon') return '守住第 5 夜的血月 · 提前布置弓塔和两道防线';
    if (game.stage?.goal === 'relicCave') return !game.parts.explore ? '在荒野找到引龙古符，带回营地' : '白天组织远征 · 击败腐冠祭司后打破主巢核心';
    if (game.stage?.goalText) return game.camp.level < game.campCap ? '升级营地、扩充人手 · 本章营地最高 ' + game.campCap + ' 级' : '本章目标：' + game.stage.hint;
    return '升级营地、发展经济，集齐召唤祭坛的四个部件';
  }

  function meter(c, x, y, w, amount, max, tint) {
    art.rect(c, x - 1, y - 1, w + 2, 8, '#0d1210');
    art.rect(c, x, y, w, 6, '#36402f');
    art.rect(c, x, y + 4, w, 2, '#2a3226');
    const fill = amount > 0 ? Math.max(1, Math.round(w * Math.min(1, amount / max))) : 0;
    if (fill) {
      art.rect(c, x, y, fill, 6, tint);
      art.rect(c, x, y, fill, 2, '#ffffff40');
      art.rect(c, x, y + 4, fill, 2, '#00000030');
    }
    for (let i = 1; i < 4; i++) art.rect(c, x + Math.round(w * i / 4), y, 1, 6, '#0d121080');
  }

  // Small sun / moon / blood-moon glyph for the day clock.
  function phaseGlyph(c, game, x, y) {
    if (game.phase === 'day') {
      const dusk = game.phaseLeft < 55;
      const core = dusk ? '#f39a5b' : '#f6d27c', ray = dusk ? '#c8693e' : '#d9a64f';
      art.rect(c, x + 3, y + 3, 10, 10, core);
      art.rect(c, x + 5, y + 1, 6, 14, core);
      art.rect(c, x + 1, y + 5, 14, 6, core);
      art.rect(c, x + 5, y + 4, 3, 2, '#fff3c4');
      for (const [dx, dy] of [[7, -3], [7, 17], [-3, 7], [17, 7]]) art.rect(c, x + dx, y + dy, 2, 2, ray);
    } else {
      const tint = game.phase === 'blood' ? ['#ff8a76', '#c2414b'] : ['#e7e2f5', '#9aa6cc'];
      art.rect(c, x + 4, y + 1, 8, 14, tint[0]);
      art.rect(c, x + 2, y + 3, 12, 10, tint[0]);
      art.rect(c, x + 7, y + 1, 7, 10, '#1d291f');
      art.rect(c, x + 9, y + 3, 6, 8, '#1d291f');
      art.rect(c, x + 3, y + 10, 4, 3, tint[1]);
    }
  }

  function purse(game, x, y) {
    art.coinPouch(game.ctx, x, y, game.coins);
    game.text(String(game.coins), x + 56, y + 20, 22, GOLD, 'left', '800');
    game.text('金币', x + 56, y + 41, 10, MUTE);
  }

  function sidebar(game) {
    const bounds = sidebarBounds(game);
    if (!bounds) return;
    const { x, y, w, h } = bounds;
    panel(game.ctx, x, y, w, h, '#1a281ff4');
    const hint = game.canDragPlan(game.buildMode) ? '绿格新墙 · 金格营门 · 红格跳过' : game.buildMode ? (game.touchMode ? '轻触' : '左键确认') + '地块' : game.touchMode ? '点选项目' : '点击项目或按数字键 · Tab 翻页';
    game.text(hint, x + w / 2, y + h - 15, 12, TEXT, 'center');
  }

  function clockText(value) {
    const time = Math.max(0, Math.ceil(value));
    return Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
  }

  function partList(game) {
    const c = game.ctx;
    const cards = {
      craft: ['建筑', '三级营地，安排两名建筑师打造。', game.foundation
        ? '打造进度 ' + Math.floor(100 * game.foundation.work / FOUNDATION_WORK) + '%' : '在升阶侧栏安排打造'],
      battle: ['战斗', game.stage?.goal === 'battle' ? '赢下主巢决战并破坏核心后拾取。' : '击败魔窟首领后拾取掉落。', game.loot.some(item => item.kind === 'battle')
        ? '已掉落，前往拾取' : game.stage?.goal === 'battle' ? '首胜必掉' : '掉落保底 ' + game.bossWins + ' / ' + BOSS_DROP_LIMIT + ' 场'],
      patron: ['营救', '护送富商回营，给银行选址后存款。', game.bank
        ? '累计利息 ' + Math.min(BANK_GOAL, game.bank.interest) + ' / ' + BANK_GOAL + ' 金'
        : game.bankPending ? '富商已回营 · 在篝火旁按 F 开设银行'
          : '富商现身条件　转职居民 ' + Math.min(MERCHANT_WORKERS, game.professionCount) + ' / ' + MERCHANT_WORKERS],
      explore: ['探索', '交付后扩展探索范围，解锁夜袭预警。', game.exploreCargo ? '携带中，回营后按 F 交付' : '前往野外遗迹寻找古符']
    };
    heading(game, '祭坛部件  ' + game.materialCount + ' / 4', 181, 136);
    Object.entries(PARTS).forEach(([key, name], i) => {
      const x = 180 + i % 2 * 307, y = 180 + Math.floor(i / 2) * 143;
      const [route, source, progress] = cards[key];
      const acquired = game.parts[key];
      panel(c, x, y, 296, 125, '#26352b', acquired ? '#b6925f' : BORDER);
      art.icon(c, PART_ICONS[key], x + 16, y + 22, 2.6);
      game.text(name, x + 54, y + 28, 19, TEXT, 'left', '800');
      game.text(route, x + 272, y + 28, 12, GOLD, 'right');
      game.text(source, x + 17, y + 67, 13, TEXT);
      game.text(acquired ? (key === 'explore' ? '已收集 · 夜袭方位预警生效' : '已收集') : progress, x + 17, y + 98, 13, acquired ? GOLD : MUTE);
    });
  }

  function hud(game, preview, interaction) {
    const c = game.ctx;
    panel(c, 12, 10, 760, 85, '#1d291feb');
    art.pixelText(c, '长夜归途', 24, 34, { size: 11, scale: 2, weight: 900,
      ramp: ['#fff0c8', '#f1c77f', '#cf9450'], outline: '#130c07', shadow: '#00000080' });
    game.text('第 ' + game.chapter + ' / ' + (game.maxChapter || MAX_CHAPTER) + ' 章 · 第 ' + game.day + ' 日', 26, 69, 12, MUTE);
    art.rect(c, 176, 18, 1, 66, '#5d4d37');
    phaseGlyph(c, game, 186, 25);
    game.text(doom.active(game) ? '终局之夜' : game.journey.guardSeconds !== null ? '长夜 ' + (game.journey.guardSeconds > 0 ? Math.ceil(game.journey.guardSeconds) : '∞') :
      PHASES[game.phase] + ' ' + clockText(game.phaseLeft), 203, 33, 14, doom.active(game) ? PERIOD.blood : PERIOD[game.phase], 'left', '800');
    const reckoning = doom.status(game);
    if (reckoning) game.text(reckoning, 182, 68, 12, doom.active(game) || /今夜/.test(reckoning) ? '#ff9a7e' : '#f0c08a', 'left', '700');
    else game.text('居民 ' + game.residents.length + ' · ' + (threats.tier(game.day) ? '怪物强化 ' + threats.tier(game.day) : '城墙 ' + game.walls.size), 182, 68, 12, MUTE);
    const healing = game.nearCamp && game.player.hp < game.player.maxHp;
    game.text(healing ? '国王 · 营地回血中' : '国王 · 复活 ' + game.reviveCost + ' 金', 334, 28, 11, healing ? '#afd398' : TEXT);
    meter(c, 334, 40, 122, game.player.hp, game.player.maxHp, healing ? '#afd398' : '#dfa289');
    game.text(CAMP_NAMES[game.camp.level] + ' · ' + game.camp.level + ' 级', 334, 61, 11, TEXT);
    meter(c, 334, 73, 122, game.camp.hp, game.camp.maxHp, '#a7bb80');
    purse(game, 472, 16);
    art.icon(c, 'gem', 527, 67, 1.15, ['#f1d3ff', '#b08aee', '#6b4e9d']);
    game.text('魔晶 ' + game.tokens, 542, 73, 11, '#d6baf6');
    if (game.stage?.goalText) {
      // an early story chapter shows its goal and progress where the altar parts would be
      game.text(game.guideTask ? '当前任务' : '本章目标', 628, 32, 14, TEXT);
      art.icon(c, 'sword', 628, 48, 1.4);
      game.text(game.guideTask?.title || game.stage.goalText, 648, 56, 12, game.stageClear ? '#b2e2a1' : GOLD);
      game.text(game.guideTask ? '本章 · 击败巨人' : game.stageProgress(), 648, 76, 11, game.stageClear ? '#b2e2a1' : MUTE);
    } else if (game.stage && !game.materialCount) {
      game.text('本章目标', 628, 32, 14, TEXT);
      game.text('集齐信物 · 召龙撤离', 628, 58, 12, GOLD);
      game.text('先寻找引龙古符', 628, 76, 11, MUTE);
    } else {
      game.text('祭坛部件 ' + game.materialCount + '/4  ›', 628, 32, 14, TEXT);
      Object.keys(PARTS).forEach((key, i) => {
        const x = 628 + i * 29;
        art.rect(c, x, 54, 23, 24, game.parts[key] ? '#594833' : '#354437');
        art.icon(c, PART_ICONS[key], x + 3, 57, 1.7, game.parts[key] ? undefined : ['#a7ae95', '#727f6d', '#4f5d50']);
      });
    }
    panel(c, 782, 10, 163, 85, '#1a291f');
    art.icon(c, 'map', 799, 27, 2.5);
    game.text('地图 M', 791, 68, 12, MUTE);
    const warning = game.raidWarning;
    drawMap(game, { x: 854, y: 16, w: 82, h: 72 }, false, warning);
    let message, color = TEXT;
    if (game.raid?.stage === 'guards' && game.raid.waveWait !== null && game.raid.waveWait !== undefined && !game.raid.returning) {
      message = (game.raid.waveIndex + 1 < expedition.WAVE_COUNT ? '下一波守军' : '主巢首领') + ' · ' + Math.ceil(game.raid.waveWait) + ' 秒';
      color = '#f0a989';
    } else if (game.messageTimer > 0) { message = game.message; color = GOLD; }
    else if (preview?.defense) {
      message = wallHint(game, preview);
      color = preview.problem ? '#f0a989' : '#b2e2a1';
    } else if (preview?.problem) { message = preview.problem; color = '#f0a989'; }
    else if (preview && !preview.line) {
      message = game.nightPostAiming ? '点击地面，指定部队守位 · Esc 取消' :
        '左键确认 · ' + orderName(game.buildMode) + (preview.cost ? ' · ' + preview.cost + ' 金' : '') +
        (preview.crystalCost ? ' + ' + preview.crystalCost + ' 魔晶' : '');
      color = '#b2e2a1';
    } else if (game.buildMode) message = orderName(game.buildMode) + (game.touchMode ? ' · 轻触目标确认' : ' · 左键确认 · 右键退出');
    else if (game.nightPostAiming) message = game.touchMode ? '轻触地面，指定部队守位' : '点击地面，指定部队守位 · Esc 取消';
    else if (game.raid?.final) message = (game.raid.returning ? '远征队撤回营地' : game.raid.stage === 'guards' ?
      '守军第 ' + (game.raid.waveIndex + 1) + ' / ' + expedition.WAVE_COUNT + ' 波' : expedition.STAGES[game.raid.stage]) +
      ' · ' + game.raid.team.filter(p => p.hp > 0).length + ' 人' + (game.raid.elapsed ? ' · ' + clockText(game.raid.elapsed) : '');
    else if (game.journey.guardSeconds !== null && !game.dragon) message = game.journey.guardSeconds > 0 ?
      '守住祭坛 · 距可召龙还有 ' + Math.ceil(game.journey.guardSeconds) + ' 秒' : '长夜将持续至撤离 · 回祭坛按 F 召龙';
    else if (game.journey.event?.accepted) message = journey.encounters[game.journey.event.kind][1];
    else if (game.guideTask) message = game.guideTask.hint;
    else if (game.canIssueOrders && (game.night || game.nightPost)) message = game.nightPost ? (game.touchMode ? '部队将守住标记位置' :
      '右键换个位置 · V 撤回指令') : (game.touchMode ? '按「集合」让部队到国王身边' : 'V 让部队到国王身边集合 · 右键地面指定守位');
    else if (interaction?.kind !== 'promote' && !game.tutorial && !game.stage?.lairOnly) message = guidance(game);
    if (message) {
      panel(c, 222, 103, 516, 28, '#1c271edb', '#665d44');
      game.text(message, 480, 117, 13, color, 'center');
    }
    const lord = doom.bar(game);
    if (lord) {
      // the reckoning's foe gets a long bar of its own under the messages
      panel(c, 250, 137, 460, 34, '#24161ef2', '#b4677a');
      game.text(lord.name + (lord.cast ? ' · ' + lord.cast : ''), 264, 153, 13, lord.cast ? '#ffb08f' : '#f3c6d8', 'left', '800');
      meter(c, 424, 150, 230, lord.hp, lord.maxHp, game.doom.stage === 'core' ? '#d98cff' : '#e0675b');
      game.text(Math.ceil(lord.hp) + '', 700, 153, 11, MUTE, 'right');
    }
    if (warning) {
      panel(c, 12, 103, 200, 28, '#392b23', '#af7957');
      game.text(raidCaption(game, warning, raidBearings(game, warning)), 112, 117, 12, warning.phase === 'blood' ? PERIOD.blood : GOLD, 'center');
    }
    if (preview?.defense) {
      const { area, gaps, nest } = preview.defense;
      const text = area ? '预计夜间防区 · ' + area.size + ' 格' : nest ? '圈内有巢穴 · 无法设防' :
        gaps?.length ? '防线缺口 · ' + gaps.length + ' 格' : '防线尚未闭合';
      const tint = area ? '#adebb5' : nest || gaps?.length ? '#ff9884' : GOLD;
      panel(c, 14, 142, 194, 32, '#17251ff2', tint);
      art.icon(c, 'shield', 24, 149, 1.7);
      game.text(text, 50, 158, 13, tint);
    } else journeyHud(game);
    if (!game.guideTask?.target && !game.journey.event?.accepted && game.tracked && game.exploration.has(game.tracked) && distance(game.tracked, game.player) > 75) {
      const at = game.screen(game.tracked);
      const x = clamp(at.x, 25, 935), y = clamp(at.y, 156, 515);
      art.ellipse(c, x, y, 6, 6, '#2b392e', GOLD);
      game.text(Math.ceil(distance(game.tracked, game.player) / SIZE) + ' 格', x, y + 12, 10, GOLD, 'center');
    }
  }

  function journeyHud(game) {
    const c = game.ctx;
    const event = game.journey.event;
    const target = event?.accepted ? journey.target(game) : game.guideTask?.target;
    if (target && !game.sidePanel && !game.modal && !game.buildMode) {
      const at = game.screen(target);
      const x = clamp(at.x, 35, 925), y = clamp(at.y - 54, 158, 495) + Math.round(Math.sin(game.clock * 4) * 3);
      art.rect(c, x - 8, y, 16, 3, GOLD);
      art.rect(c, x - 5, y + 3, 10, 3, GOLD);
      art.rect(c, x - 2, y + 6, 4, 3, GOLD);
      if (distance(target, game.player) > 90) {
        panel(c, x - 26, y - 22, 52, 20, '#19231ff0');
        game.text(Math.ceil(distance(target, game.player) / SIZE) + ' 格', x, y - 12, 11, GOLD, 'center');
      }
    }
    // delivered gold hops up into the purse coin by coin (2026-12-14: every delivery, no numbers)
    for (const { x, y, left, amount } of game.goldFlights || []) {
      const coins = Math.min(6, Math.max(3, Math.ceil((amount || 3) / 2)));
      let landed = 0;
      for (let i = 0; i < coins; i++) {
        const t = clamp((.95 - left - i * .06) / .7, 0, 1);
        if (t >= 1) landed++;
        if (t <= 0 || t >= 1) continue;
        const px = x + (494 - x) * t, py = y + (42 - y) * t - 70 * Math.sin(t * Math.PI);
        coinSprite(c, px, py, game.clock * 14 + i, 2, 1);
      }
      if (landed && left > .05) coinGlow(c, 494, 42, 30, Math.min(1, left / .3) * 1.4);
    }
    if (game.sidePanel || game.modal || game.tutorial) return;
    const report = game.dawnReport;
    if (report) {
      panel(c, 291, 145, 378, 74, '#172721f2', '#ab8759');
      game.text('第 ' + game.day + ' 日 · 黎明', 480, 162, 15, GOLD, 'center');
      game.text('击退 ' + report.kills + ' · 破墙 ' + report.walls + ' · 阵亡 ' + report.losses + ' · 拾取魔晶 ' + report.crystals, 480, 183, 13, TEXT, 'center');
      game.text(report.gift ? '守夜奖励 +' + report.gift + ' 魔晶 · 可在篝火唤醒法杖' :
        report.campDamage ? '营地损失 ' + Math.ceil(report.campDamage) + ' 耐久' : '篝火安然无恙', 480, 203, 12, MUTE, 'center');
    } else if (game.completedTask) {
      c.save();
      c.globalAlpha = Math.min(1, game.completedTask.left * 2.5);
      panel(c, 380, 142, 200, 29, '#2e3421ee', '#af8a50');
      game.text('✓ ' + game.completedTask.title, 480, 157, 13, GOLD, 'center');
      c.restore();
    }
    const person = game.inspectedResident;
    const wall = game.walls.get(game.inspectedWall);
    if (person?.hp > 0 || wall) {
      panel(c, 16, 202, 192, 105, '#18251ef2');
      if (person) {
        const s = person.stats || {};
        game.text(residentIdentity(person) + (person.corrupted ? ' · 腐化' : ''), 28, 222, 14, GOLD);
        game.text('存活 ' + (s.days || 1) + ' 天 · 远征 ' + (s.raids || 0) + ' 次', 28, 245, 12, TEXT);
        game.text('击杀 ' + (s.kills || 0) + ' · 伤害 ' + Math.round(s.damage || 0), 28, 266, 12, TEXT);
        game.text('猎获 ' + (s.hunts || 0) + ' 金 · 携带 ' + (person.carrying || 0) + ' 金', 28, 287, 12, MUTE);
      } else {
        game.text((wall.gate ? '营门' : '城墙') + ' · ' + wall.rank + ' 级', 28, 222, 14, GOLD);
        game.text('耐久 ' + Math.ceil(wall.hp) + ' / ' + root.LongNightRules.wallMaxHp(wall), 28, 245, 12, TEXT);
        game.text('承伤 ' + Math.round(wall.absorbed || 0) + ' · 阻挡 ' + (wall.blocked || 0) + ' 只', 28, 266, 12, TEXT);
        game.text('累计维修 ' + (wall.repairGold || 0) + ' 金', 28, 287, 12, MUTE);
      }
    }
  }

  function overlay(game) {
    const c = game.ctx;
    if (game.state === 'menu') {
      if (!game.modal) {
        titleLockup(game);
        game.text('像素图鉴与试玩留言在页面下方', 262, 506, 11, '#7f889f', 'center');
      } else if (game.modal === 'overwrite') {
        dim(c, 0.55);
        panel(c, 245, 201, 470, 255);
        heading(game, '覆盖存档 ' + (game.overwriteSlot + 1) + '？', 480, 268, 'center');
        game.text('这个槽位原有的战役进度将被替换。', 480, 323, 16, TEXT, 'center');
      } else {
        dim(c, 0.5);
        panel(c, 151, 126, 672, 361);
        heading(game, '战役存档', 181, 165);
        game.saveSlots.forEach((save, slot) => {
          const x = 175 + slot * 209, mid = x + 97;
          panel(c, x, 211, 194, 234, save ? '#26332a' : '#1d2822', save ? '#9c7d52' : BORDER);
          art.icon(c, save ? (save.state === 'won' ? 'altar' : 'fire') : 'fire', mid - 40, 226, 1.6,
            save ? undefined : ['#a7ae95', '#727f6d', '#4f5d50']);
          game.text('存档 ' + (slot + 1), mid - 16, 240, 18, save ? GOLD : MUTE, 'left', '800');
          game.text(save ? `第 ${save.chapter} 章 · 第 ${save.day} 日` : '空槽位', mid, 274, 15, TEXT, 'center');
          const phase = save && (save.state === 'won' ? '已通关' : save.state === 'safe' ? '安全营地' : save.state === 'campaign' ? '征途地图' : PHASES[save.phase]);
          if (phase) game.text(phase, mid, 298, 12, save.state === 'won' ? GOLD : MUTE, 'center');
        });
        game.text('存档保存在当前浏览器。按 1–3 也可打开对应槽位。', 480, 468, 13, MUTE, 'center');
      }
      return;
    }
    c.fillStyle = '#101b17cd'; c.fillRect(0, 0, 960, 600);
    if (game.tutorial?.completed) {
      panel(c, 237, 166, 486, 317);
      heading(game, '已掌握出征要领', 480, 249, 'center');
      game.text('返回主菜单，选择一个存档位开启正式战役。', 480, 313, 16, TEXT, 'center');
      return;
    }
    if (game.state === 'lost' || game.state === 'won') {
      panel(c, 237, 166, 486, 317);
      heading(game, game.state === 'won' ? '最后一班飞龙已启程' : '出征失败', 480, 249, 'center');
      game.text(game.state === 'won' ? '战役结束 · 安全营地已接纳 ' + game.safe.length + ' 人' : game.lostReason, 480, 313, 16, TEXT, 'center');
      if (game.state === 'lost') game.text(journey.failure(game), 480, 353, 14, GOLD, 'center');
      return;
    }
    panel(c, 151, 99, 672, 429);
    if (game.state === 'safe') {
      heading(game, '安全营地', 181, 140);
      game.text(game.retrying ? '选择同行居民，再次出征' : game.clearedStage ? `第 ${game.clearedStage} 章完成 · 营地 ${game.rescued} 人 · 选择下一章同行者` :
        '本轮撤出 ' + game.rescued + ' 人 · 选择下一轮同行者', 182, 177, 14, MUTE);
    } else if (game.modal === 'map') {
      heading(game, '荒野地图', 179, 131);
      const warning = game.raidWarning;
      if (warning) game.text(raidCaption(game, warning, raidBearings(game, warning)), 489, 133, 15, warning.phase === 'blood' ? PERIOD.blood : GOLD, 'center');
      drawMap(game, MAP_FRAME, true, warning);
      game.text('已探索 ' + Math.floor(100 * game.exploration.count / game.exploration.land) + '% · 点击已发现的地点追踪', 480, 506, 13, MUTE, 'center');
    } else if (game.modal === 'encounter' && game.journey.event) {
      const event = game.journey.event;
      const [name, detail] = journey.encounters[event.kind];
      heading(game, name, 480, 164, 'center');
      game.text(detail, 480, 216, 16, TEXT, 'center');
      game.text('黄昏前 · 剩余 ' + Math.ceil(game.phaseLeft) + ' 秒', 480, 253, 14, GOLD, 'center');
    } else if (game.modal === 'personnel') {
      drawPersonnel(game);
    } else if (game.modal === 'bank') {
      heading(game, '商人银行', 181, 137);
      game.text('存款 ' + game.bank.balance + ' 金 · 累计利息 ' + game.bank.interest + ' / ' + BANK_GOAL, 480, 234, 22, TEXT, 'center');
      game.text('清晨返还利息，累计达标后取得' + PARTS.patron, 480, 282, 15, MUTE, 'center');
    } else if (game.modal === 'monastery') {
      const order = recruitment.board(game);
      if (!order) return;
      const group = order.trip;
      const status = group ? group.target !== null ? (group.escorts.length ? `护送队（${group.escorts.length} 名护卫）正在接人` : '牧师正在前往难民营') : '招募队正在回营' :
        !order.enabled ? '自动招募已暂停' : game.night || game.defending ? '守营中 · 白昼出发' : game.coins < REFUGEE_COST ? '钱袋不足 ' + REFUGEE_COST + ' 金' :
          order.day === game.day && order.count >= recruitment.limit(game) ? '今日名额已用完' : '等待空闲牧师与安全路线';
      heading(game, '修道院', 181, 137);
      game.text(`钱袋 ${game.coins} · 圣印库存 ${game.workshops.get('priest').tools}`, 480, 204, 19, TEXT, 'center');
      game.text(`${status} · 今日已招 ${order.day === game.day ? order.count : 0} 人`, 480, 248, 16, GOLD, 'center');
      game.text(`每人 ${REFUGEE_COST} 金，直接从钱袋支付；白昼只前往已发现且有安全路线的难民营。`, 480, 277, 13, MUTE, 'center');
      game.text('有护卫随行时每趟可接两人、每日最多 4 人；护卫阵亡全队返营。', 480, 477, 13, MUTE, 'center');
    } else if (game.modal === 'maintenance') {
      heading(game, '木匠棚 · 城防维护', 181, 137);
      game.text('白昼优先用工程金维修。开启自动维修后可动用钱袋，保留 ' + game.maintenanceReserve + ' 金。', 480, 191, 14, TEXT, 'center');
      game.text('工程金 ' + (game.workshops.get('builder').fund || 0) + ' 金   ·   钱袋 ' + game.coins + ' 金', 480, 287, 17, GOLD, 'center');
      game.text('自动升级目标 · 城墙与营门', 480, 375, 15, TEXT, 'center');
      game.text('需要高级建筑师 · 每升一级只用 2 金工程金 · 已开工任务继续', 480, 471, 13, MUTE, 'center');
    } else if (game.modal === 'parts') {
      partList(game);
    } else if (game.modal === 'magic') {
      const key = game.selectedSpell, spell = SPELLS[key], rank = game.spellRank(key);
      const current = spell.ranks[Math.max(0, rank - 1)], next = rank && spell.ranks[rank];
      const [description, effects] = SPELL_DETAILS[key](current);
      heading(game, '法杖与法术', 181, 137);
      art.icon(c, 'gem', 620, 128, 1.5);
      game.text(`魔晶 ${game.tokens}`, 645, 137, 16, TEXT);
      game.text(spell.name, 448, 194, 24, spell.color, 'left', '800');
      game.text(description, 448, 228, 14, TEXT);
      game.text(effects, 448, 253, 13, TEXT);
      game.text((current.recovery ? `冷却 ${current.recovery} 秒` : '无冷却') + (spell.castCost ? ` · 每次施放 ${spell.castCost} 魔晶` : ''), 448, 277, 13, MUTE);
      if (next) game.text(`下阶 · ${SPELL_DETAILS[key](next)[1]}`, 448, 294, 12, GOLD);
      game.text(`法杖普攻 ${game.staffDamage} · 射击间隔 ${game.staffInterval} 秒 · 射程 ${root.LongNightRules.STAFF_RANGE}`, 448, 430, 13, TEXT);
      game.text(game.parts.explore ? '随时按 R 研习、升阶法术，并为 Q、E 更换装备。' : '将引龙古符带回营地，解锁法术与牧师。', 480, 505, 13, MUTE, 'center');
    } else if (game.modal === 'specialty') {
      const person = game.specialtyTarget;
      heading(game, person?.role === 'priest' ? '牧师分支转职' : '选择专精', 181, 137);
      if (person) {
        const balance = person.role === 'priest' ? ' · 魔晶 ' + game.tokens : '';
        game.text(residentIdentity(person) + ' · ' + residentName(person) + balance, 480, 184, 17, TEXT, 'center');
      }
      game.specialtiesFor(person).forEach((key, i) => {
        game.text(SPECIALTIES[key].detail, 337 + i * 285, 320, 13, MUTE, 'center');
      });
    } else if (game.modal === 'pause') {
      heading(game, game.tutorial ? '教学已暂停' : '战役已暂停', 480, 178, 'center');
      game.text(game.tutorial ? '练习进度独立于战役存档' :
        '存档 ' + (game.saveSlot + 1) + ' · 第 ' + game.chapter + ' 章 · 第 ' + game.day + ' 日 · ' + PHASES[game.phase], 480, 211, 13, MUTE, 'center');
    } else {
      const name = '组织巢穴远征';
      heading(game, name, 181, 136);
    }
    if (game.messageTimer > 0) game.text(game.message, 480, 553, 13, GOLD, 'center');
  }

  function tutorialGuide(game) {
    const training = game.tutorial;
    const { lessons } = root.LongNightTutorial;
    const lesson = lessons[training.step];
    const lines = training.done ? lesson.result || ['本课已完成，可以进入下一课。'] : lesson.hint(game, training);
    panel(game.ctx, 18, 126, 924, 76, '#202e27');
    game.text(`教学 ${training.step + 1}/${lessons.length} · ${lesson.title}`, 32, 144, 16, GOLD, 'left', '800');
    lines.forEach((line, index) => game.text(line, 32, 168 + 19 * index, 14, TEXT));
  }

  function draw(game) {
    const c = game.ctx, v = game.view;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = INK; c.fillRect(0, 0, game.canvas.width, game.canvas.height);
    c.setTransform(v.scale, 0, 0, v.scale, v.ox, v.oy);
    c.imageSmoothingEnabled = false;
    c.save(); c.beginPath(); c.rect(0, 0, 960, 600); c.clip();
    const interaction = game.state === 'playing' && !game.modal ? game.interaction() : null;
    const aiming = game.state === 'playing' && !game.modal && !game.touchMode && game.pointer.hover && game.worldInputAt(game.pointer.x, game.pointer.y);
    let preview = null;
    if (!game.modal && game.state === 'playing' && game.canDragPlan(game.buildMode))
      preview = game.wallPreview(aiming ? game.worldPoint(game.pointer.x, game.pointer.y) : null);
    else if (aiming && game.inspectedWall != null && !game.nightPostAiming && !game.buildMode)
      preview = wallUpgrades(game).find(b => hovered(game, b))?.wallQuote;
    else if (aiming && game.buildMode) {
      preview = game.inspectPlacement(game.buildMode, game.worldPoint(game.pointer.x, game.pointer.y));
    } else if (aiming && game.nightPostAiming) preview = game.inspectNightPost(game.worldPoint(game.pointer.x, game.pointer.y));
    if (game.state === 'campaign' || game.modal === 'atlas') root.LongNightAtlas.draw(game);
    else {
      if (game.state === 'menu') titleScene(game);
      else {
        // screen shake moves only the world, never the HUD
        const quake = game.state === 'playing' && !game.modal ? (game.shake || 0) ** 2 * 10 : 0;
        const dx = quake ? Math.round(quake * Math.sin((game.feelClock || 0) * 71)) : 0;
        const dy = quake ? Math.round(quake * 0.8 * Math.cos((game.feelClock || 0) * 53)) : 0;
        game.camera.x += dx; game.camera.y += dy;
        world(game, aiming, preview, interaction);
        game.camera.x -= dx; game.camera.y -= dy;
      }
      if (game.state === 'playing') { hud(game, preview, interaction); if (!game.modal) sidebar(game); }
      if (game.touchMode && game.state === 'playing' && !game.modal) game.drawTouch(!game.sidePanel && !game.nightPostAiming && !game.spellAiming);
      if (game.tutorial && game.state === 'playing' && !game.modal && !game.sidePanel) tutorialGuide(game);
      if (game.modal || game.state !== 'playing') overlay(game);
    }
    const shown = buttons(game, interaction);
    for (const b of shown) if (!b.top) renderButton(game, b);
    for (const b of shown) if (b.top) renderButton(game, b);
    c.restore();
  }

  root.LastStandRealmView = { draw, buttons, sidebarBounds, parts: { button } };
})(globalThis);
