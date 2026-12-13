(function (root) {
  'use strict';

  const { distance } = root.LastStandMap;
  const { HOURS, RIDING, MERCHANT_WORKERS, CRYSTAL_PICKUP_RADIUS, STAFF_AWAKEN_COST } = root.LongNightRules;

  function addResidents(game, ...roles) {
    for (const role of roles) {
      const resident = game.makeResident(game.camp, role, undefined, true);
      resident.counted = true;
      game.residents.push(resident);
    }
  }

  function reveal(game, point) {
    game.exploration.reveal(point);
    game.tracked = point;
  }

  const lessons = [
    {
      title: '移动与探索',
      setup(game, lesson) { lesson.origin = { ...game.player }; },
      progress(game, lesson) {
        lesson.moved ||= distance(game.player, lesson.origin) > 42;
        lesson.mapOpened ||= game.modal === 'map';
        return lesson.moved && lesson.mapOpened;
      },
      hint(game, lesson) {
        return lesson.moved
          ? ['按 M 或点「地图」，查看已探索区域并点击地点追踪。', '按 Esc 可暂停。正式战役可以在暂停菜单保存。']
          : ['用 WASD、方向键或触屏摇杆离开篝火。', '地图迷雾会随移动展开。'];
      }
    },
    {
      title: '招募与护送',
      setup(game) { if (game.map.refugees.length) reveal(game, game.map.refugees[0]); },
      progress: game => game.rescues > 0,
      hint: game => game.residents.length
        ? ['难民会自己走向篝火，跟着他回营。', '正式战役里，夜间或魔窟附近可能需要保护他。']
        : ['跟随金色标记到难民营，靠近后按 F 或点「招募」。', '招募消耗 3 金币，每个难民营一次只接走一人。']
    },
    {
      title: '工坊与自动转职',
      setup(game) { addResidents(game, 'resident'); },
      progress: game => game.residents.some(p => p.role === 'archer'),
      hint: game => game.workshops.has('archer')
        ? ['靠近猎弓工坊，按 F 打开人员面板，购置一把猎弓。', '关闭面板后，闲置居民会自己领取猎弓，也可在「待转职」指定人选。']
        : ['在篝火旁按 F 建造猎弓工坊，也可以打开「营地 → 工坊」。', '工坊建在篝火旁的固定位置，点一下就建。']
    },
    {
      title: '营地、金币与农舍',
      setup(game) { addResidents(game, 'builder', 'resident', 'archer'); },
      progress: game => game.camp.level >= 1 && [...game.farms.values()].some(farm => farm.buildLeft === 0),
      hint(game) {
        if (!game.camp.level) return ['在篝火旁按 B 打开营地面板，在「升阶」页点「升级营地」，花 14 金升到一级。', '金币来自狩猎、清理树石和农舍。升级会解锁新建筑。'];
        if (!game.workshops.has('farmer')) return ['按 B 打开营地面板，在「工坊」页点农具棚，它会在固定位置开工。', '建筑工人会执行施工，接着在农具棚买一把锄头。'];
        return ['在「施工」页选「农舍」，左键点空地放下 2×2 的农舍，建筑工人会去搭建。', '新农民转职时会自动进入农舍选址。农民攒满 10 金就回营交钱，靠近农舍可花金币升阶。'];
      }
    },
    {
      title: '修墙与抵御夜袭',
      setup(game) { addResidents(game, 'builder', 'archer', 'archer', 'warrior'); },
      progress(game, lesson, dt) {
        if (game.modal) return false;
        if (game.walls.size && !lesson.night) {
          game.changePhase('night');
          game.openingWaves = 3;
          const attack = game.chooseSite(183, 228, -Math.PI / 2);
          if (attack) game.spawnEnemy(attack);
          lesson.night = true;
          game.phaseLeft = 20;
        }
        if (lesson.night) game.phaseLeft = Math.max(0, game.phaseLeft - dt);
        return lesson.night && game.phaseLeft === 0;
      },
      finish(game) { game.nextDay(); },
      hint: (game, lesson) => lesson.night
        ? [game.touchMode ? '点右上角「集合」让队伍到国王身边，或点「选位」再轻触城墙内侧。' : '站到城墙内侧按 V 集合队伍，或右键点击空地指定守位。',
          '战士留在墙内堵口，弓箭手能越过守位旁的一段墙。再按 V 或点「撤回」恢复自动守营。']
        : ['按 B 打开「施工」并选择木墙，在空地左键确认；按住 Shift 依次点拐点可连成一排。', '等建筑工人完工后会开始一场短夜袭。']
    },
    {
      title: '黑马与引龙古符',
      setup(game) {
        const relic = game.map.materials[0];
        if (game.mountSite) {
          game.claimed.delete(game.mountSite.cell);
          const site = game.chooseSite(145, 185, Math.PI / 2);
          if (site) {
            game.mountSite = site;
          }
          game.claimed.add(game.mountSite.cell);
        }
        reveal(game, game.mountSite || relic);
      },
      progress: game => !!game.parts.explore,
      guide(game) {
        if (game.hasMount && !game.parts.explore) {
          const target = game.exploreCargo ? game.camp : game.map.materials[0];
          if (game.tracked !== target) reveal(game, target);
        }
      },
      hint(game) {
        if (game.exploreCargo) return ['把古符带回篝火，按 F 或点「交付」。', '正式战役中，古符会解锁法术、牧师和天黑前的来袭预警。'];
        if (!game.hasMount && game.mountSite) return [`沿金色标记找到黑马。靠近后按 F 可花 ${RIDING.cost} 金币上马。`, '骑马时按住 Shift 疾驰，触屏可把摇杆推到外圈。'];
        return ['前往标记处，按 F 或点互动按钮拾取引龙古符。', '已探索的地点也可以在地图中点击追踪。'];
      }
    },
    {
      title: '魔晶、法杖与法术',
      setup(game, lesson) {
        game.parts.explore = true;
        const site = game.chooseSite(CRYSTAL_PICKUP_RADIUS + 64, 220, game.map.facing ?? null);
        if (!site) { game.tokens = 30; return; }
        const crystals = { ...site, kind: 'tokens', amount: 30 };
        lesson.crystals = crystals;
        game.loot.push(crystals);
        reveal(game, crystals);
      },
      guide(game, lesson) {
        if (!lesson.crystals || game.loot.includes(lesson.crystals)) return;
        if (game.tracked === lesson.crystals) game.tracked = game.camp;
        lesson.crystals = null;
      },
      progress(game, lesson) {
        lesson.quickShot ||= game.shots.some(shot => shot.source === game.player);
        lesson.lightning ||= game.spellTimers.KeyQ > 0;
        lesson.whirlwind ||= game.spellTimers.KeyE > 0;
        return lesson.quickShot && lesson.lightning && lesson.whirlwind;
      },
      hint(game, lesson) {
        if (lesson.crystals) return ['跟随金色标记，走近地上的紫色魔晶。', '靠近就会自动收取，魔晶余额显示在屏幕上方。'];
        if (!game.staffAwake) return [`回到篝火旁按 R 或点底栏「法杖与法术」，花 ${STAFF_AWAKEN_COST} 魔晶唤醒法杖。`, '正式战役也可以拾取怪物掉落的魔晶。'];
        if (!lesson.quickShot) return ['按下左键、空格或触屏攻击按钮即可发射，按住可连射。', '空格和触屏按钮会辅助瞄准附近怪物。'];
        if (!game.learnedSpells.KeyQ || !game.learnedSpells.KeyE) {
          return ['按 R 打开技能面板，用魔晶学习落雷和旋风。', '正式战役也可在三级营地用魔晶建修道院，培养牧师。'];
        }
        return ['瞄准已探索的空地，分别按 Q 落雷、E 旋风或点底栏按钮。', '每次施放消耗 2 枚魔晶。旋风能聚怪，随时按 R 可为 Q、E 换上已学法术。'];
      }
    },
    {
      title: '建筑升级与远征',
      setup(game) {
        game.camp.level = 2;
        game.selectWorkshop('archer');
        game.coins = 130;
        addResidents(game, 'builder', 'archer', 'archer', 'warrior');
        const nest = game.map.nests[0];
        if (nest) reveal(game, nest);
      },
      progress: game => !!game.raid && game.roleUpgraded('archer'),
      hint(game) {
        if (!game.roleUpgraded('archer')) {
          return [...game.plans.values()].some(plan => plan.kind === 'archerUpgrade')
            ? ['建筑师正在猎弓工坊原址施工，完工后全体弓箭手升为高级。', '之后新转职的弓箭手也直接是高级。']
            : ['按 B 打开营地面板，按 Tab 翻到「升阶」页，选「升级猎弓工坊」。', '升级一次建筑，这一职业全员升阶。木匠棚、兵营和修道院同理。'];
        }
        return ['按 T 或点「远征」，选已发现的魔窟与一名战士、一名弓箭手。', '派出普通远征。正式战役的四级主巢决战需要 15–20 人及攻城车。'];
      }
    },
    {
      title: '富商与银行',
      setup(game) {
        game.merchantSite = game.chooseSite(135, 185, game.map.facing ?? Math.PI / 2, true);
        if (game.merchantSite) {
          game.claimed.add(game.merchantSite.cell);
          reveal(game, game.merchantSite);
        }
      },
      guide(game) {
        if (game.bank?.balance && !game.bank.interest && !game.modal) game.nextDay();
      },
      progress: game => game.bank?.interest > 0,
      result: ['已收到利息。正式战役累计 50 金利息可获得商盟金印。'],
      hint(game) {
        if (game.merchantSite) return [`正式战役有 ${MERCHANT_WORKERS} 名转职居民后，富商才会出现。`, '跟随标记，靠近按 F 花 30 金营救富商，护送他回营。'];
        if (game.bankPending) return ['在篝火旁按 F 或在「营地 → 工坊」开设商人银行。', '靠近银行后按 F 或点互动按钮，打开存款面板。'];
        if (!game.bank) return ['富商走得比普通难民慢，跟着他回主营地。', '富商安全抵达后才能开银行。'];
        return ['在银行面板存入 10 金，再关闭面板。', '每天可存一次，练习会直接跳到次日清晨结息。'];
      }
    },
    {
      title: '集齐祭坛与飞龙撤离',
      setup(game) {
        game.camp.level = 3;
        game.parts = { craft: true, battle: true, patron: true, explore: true };
        game.installAltar();
        addResidents(game, 'builder', 'builder', 'warrior');
      },
      progress: game => game.state === 'safe',
      hint(game) {
        if (!game.dragon) return ['四件部件齐全时，祭坛会直接装到主营地。', '走到祭坛旁按 F 召龙，白天和夜晚都可以。'];
        return ['等待飞龙抵达和全体居民到齐，然后再次在祭坛旁互动。', '正式战役会在安全营地选择少量居民随队进入下一章。'];
      }
    }
  ];

  function start(game, step) {
    const lesson = lessons[step];
    if (!lesson) return;
    game.tutorial = { step, done: false, completed: false };
    game.state = 'menu';
    game.restart();
    game.coins = 65;
    game.phaseLeft = HOURS.day;
    lesson.setup?.(game, game.tutorial);
  }

  function update(game, dt) {
    const training = game.tutorial;
    const lesson = lessons[training.step];
    if (!training.done && lesson.progress(game, training, dt)) {
      training.done = true;
      training.completed = training.step === lessons.length - 1;
      game.setPanel(null);
      lesson.finish?.(game);
    }
    lesson.guide?.(game, training);
  }

  root.LongNightTutorial = { lessons, start, update };
})(globalThis);
