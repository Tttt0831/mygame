# Claude Code 进度

## 当前 · 2026-12-11（北京时间）

- **怪物不重叠、动作、游猎怪腿、夜里不出墙（12-11 20:20 / 20:40 用户提出，已完成；22:35 与 Codex 的巢穴首领、血月攻营巨人、夜间领工具一起提交为 `ac3d210` 并推送 GitHub `main`，公开 Sites 尚未发布，需 Codex 重新发布）**，21:56 北京时间。
  - 怪物分离：`simulation.js` 新增 `separateEnemies()`（`updateEnemies` 每帧调用）。48 格网格，按体型半径互推（巡夜 13、游猎 15、破墙兽 22、巨人 25、首领 27，默认 12），重的推得少，蓄力/扑击/投掷/扎根时 ×4 质量；地面怪逐轴用 `nav.open(…, 9)` 防挤进墙；共线时按配对 ±0.35 弧度错开；夜蝠只和夜蝠互推。`travel()` 非友方进入路径点所在格就换下一个点（原来要贴到 1 单位内，两只怪抢同一点会卡死）。
  - 动作：`art/sprites/creatures.js` `monster()` 攻击前冲 + 压低、受击后仰，朝向加回差（`faceLeft`，|cos|>0.3 才翻），步频改按 `stride * 0.42` 四相；`bosses.js` 同样的朝向回差。`hound()` 腿重画为三节犬腿（后腿膝前跗后、前腿腕前折），小跑对角步，身体高度跟着地脚走。22:10 用户嫌关节感太明显：弯折角度和抬腿弯曲收小，各节粗细连续，近侧腿改为整腿先描黑边再填色（原来每节单独描边，关节处有黑线）。22:25 用户要腿部肌肉更像狼：大腿 4→2.4 粗并加肌肉椭圆、小腿上段隆起、前腿肩臂加厚，下段收细，脚掌加宽，近侧腿加亮面和后缘阴影。期间一次脚本替换误把 `creatures.js` 写坏，已从 `HEAD` 重建并重新应用本轮全部改动（`monster()` 步频/朝向回差/前冲后仰 + `hound()`），506 项软/严格都通过。
  - 夜里不出墙：`realm.js` 新增 `beyondWalls(point)`（围墙闭合时看防区，否则看篝火到该点的连线是否穿过城墙/营门），`interceptNightAttack`、`holdNightPost` 的战士追击、`night-defense.js` 沿墙拦截突破怪都过滤掉墙外的怪；守位本身在墙外时照常出击。`settlement.js` `updateDefense` 把山崖/海算作围合，但区域里含主巢/小魔窟/孢囊小巢就不算闭合——原先山崖不算，角落营地接崖的墙几乎永远认不出防区。
  - 测试：`tests/realm.html` 加怪群分离（12 只挤一格、靠墙，30 次后最近 >24、都在可走格）、夜蝠不推地面怪、闭合围墙带门时不出门/墙内照常迎击、单段墙也算墙外；警卫出巢用例改跑 6 帧，防守基准 `firstInjury` 为空按无穷大。软模式与严格模式各 506 项全过（含 Codex 同期的血月巨人与夜间领工具改动）。冒烟：怪群最近距 26、分离 0.24 ms/帧；整夜血月模拟（3–9 格围墙接崖）战斗兵种出墙 0 帧，但换回旧代码在这些规整围墙里也没复现出墙，是按代码路径（迎击、守位追击、沿墙拦截）逐个堵的，等用户试玩确认；pose 截图看过游猎怪新腿。
  - `GAME_DESIGN.md`：自动守营、实际防区、怪物不重叠、美术动作四处已写。

- **国王削弱、独眼巨人、士兵血量、农舍再调（12-11 用户定，已完成，仅本地未提交）**，19:29 北京时间。
  - `rules.js`：`STAFF_RANGE = 270`（法杖弹 `life = 270/630`、辅助瞄准、`spells.aim` 落点都用它）；`SPELLS.*.castCost`（落雷/旋风/地焰/神佑/缄星印 2，临壁 1，元素增援 3，赏金猎人不加），`realm.castSpell` 不够魔晶就拒绝、成功才扣；战士 20 血、`promotionHp: 6`（重装 26），盾卫 42，刺客 20（旧档 `warriorBaseHp` 迁移会给在世战士补差额）；`FARM_CYCLE` 60.8 秒 7 金 / 52.8 秒 9 金 / 48 秒 12 金。
  - 独眼巨人：伤害仍是 4（试过 5，会两下打死 10 血国王，和用户要的「三下」不符），改为砸中国王后 `healBlock` 6 秒不在营地回血（`CYCLOPS.healBlock`，不进存档），三下必死。
  - `view.js` 法术面板显示「每次施放 N 魔晶」和法杖射程；教程第 7 课提示补耗魔晶（30 魔晶够唤醒+学两招+各放一次）。`GAME_DESIGN.md`、`README.md` 同步。测试 487 项软/严格都通过，截图看过法术面板。

- **血月、农民、小型魔窟（12-11 用户提出，已完成，仅本地未提交）**，18:40 北京时间。
  - 血月：`rules.js` `BLOOD_WAVE`/`bloodWaveSize`，首次每波 30 只，之后每次血月每波 +10（10 夜 40、15 夜 50、30 夜 80），不封顶，仍受 84×压力场内上限。
  - 农民：`FARM_CYCLE` 76 秒 5 金 / 66 秒 6 金 / 60 秒 8 金；`FARM_DELIVERY = 10`，攒满就白天回营交（`realm.js` 交付条件）；`realm.promptFarmPlot()` 每帧检查，农民多于农舍时自动进入 `buildMode = 'field'` 并提示，补齐后自动退出（`farmPlotPrompt`/`farmPlotAsked`）。
  - 小型魔窟：`map.js` `CORNER.lairs` + 内陆侧 `spores`（2 阶）；`threats.js` `MINOR_LAIR`（80 耐久 +16/阶、半径 200、3 守卫、首领为魔窟独眼巨人、摧毁掉 8 魔晶），`edgeNests` 生成 `minor: true` 的 5 格小巢，`cornerSatellites` 改 2 阶，删掉 `spawnWarden`（旧档的镇守巨人逻辑保留）。`realm.js`：`raidFronts` 排除小巢，`spawnBoss`/`checkNest`/`wakeNest` 数量/远征增援/心核掉落/`destroyNest` 按 `minor` 分支，主巢决战不能选小巢；`simulation.js` 小巢摧毁不重建。`view.js`/`world-view.js` 名称与 0.62 倍魔窟图；图鉴加「小型魔窟」。
  - 文档：`GAME_DESIGN.md`、`README.md`、教程第 4 课提示同步。测试新增/改写，483 项软/严格都通过。截图看过魔窟和图鉴。
  - 国王削弱（普攻/技能耗魔晶、缩短射程）未动，等用户定方案。现状：法杖弹速 630 × 0.75 秒 ≈ 470 射程，辅助瞄准 455。

以下改动已于 16:50（北京时间）提交为 `907b77a` 并推送到 GitHub `main`；Codex 已于 16:53 发布公开 Sites 第 14 版（对应 `6e4b216`）。下面的新手教学修正在其之后，尚未上线。大陆可访问的托管方案已调研，等用户选。
- **新手教学同步（12-11 17:50，已提交 `d88ffd2` 并推送 GitHub，公开 Sites 尚未发布，需 Codex 重新发布）**：`tutorial.js` 第 7 课先提示唤醒法杖再练射击（原来先让射击，法杖未唤醒时卡住）；第 8 课改名「建筑升级与远征」，预建猎弓工坊、给 130 金、加一名建筑师，要求升级猎弓工坊后再派远征（原来提示逐人升阶，已不存在）；第 4 课农具棚、农舍提示改成固定位置和左键放 2×2。`tests/realm.html` 加 3 项教学检查，并修两处随机地图偶发失败（难民营贴着猎弓工坊抢 F；主巢测试改站在朝营地一侧）。471 项软/严格都通过。
- **README 重写（12-11 17:05）**：快速上手、键位（B/Tab 面板、Shift 点拐点连墙、V 集合/撤回）、开发版要点表按当前规则更新；`GAME_DESIGN.md` 顺手改掉三处旧说法（兵营 16 金升阶、U 侧栏）。纯文档改动，未跑测试。

- **修道院招募护卫（12-11 用户选「弓箭手也能护卫 + 人数可调，三级就能带」，已完成）**，16:38 北京时间。`recruitment.js`：`ESCORT = { level: 3, max: 2, roles: ['warrior','archer'] }`，`order.guards` 默认 1，`setGuards`/`escorts()`，trip 改为 `escorts` 数组（旧存档的 `escort` 读档时迁移），任一护卫阵亡全队返营，弓箭手按 `attackRange` 迎敌，牧师等全部护卫跟上。`view.js` 修道院面板加「随行护卫 N 人」行和 −/+。`GAME_DESIGN.md` 招募一节已同步。测试 468 项软/严格模式都通过（新增面板、0 人、2 人含两种职业、旧档迁移，原四级战士护送用例改成三级弓箭手）。截图看过面板。
- **怪物阶段与图鉴（12-11 用户追加，已完成）**：`threats.tier` 改为第 5、10 日（原 7、14）；`GRUNT_KIT` + `realm.hitEnemy` 第 5 个参数 `kind`（`'shot'` = 箭矢/法杖弹/弓塔箭/霰弹）：荆棘巡夜怪被近战命中反刺 1 点（0.6 秒间隔），暮色卫兵正面受箭伤减半。`art/sprites/creatures.js` 的 `grunt` 画三阶外形（刺、铁盔与塔盾），缓存键带阶。`art/library.js` 图鉴补上夜蝠、血翼夜蝠，强化巡夜怪改名为「荆棘巡夜怪（5 日）」「暮色卫兵（10 日）」。其他怪物的升阶仍只是数值和颜色。
- **攻城车、升阶随建筑、分支名额、夜蝠（12-11 用户提出，已完成，等试玩）**，16:26 北京时间。规则写进了 `GAME_DESIGN.md`（职业与升阶、四级分支转职、远征里的攻城车、怪物表里的夜蝠）。
  - `rules.js`：去掉 `ROLES.*.promotion`；`WORKSHOP_UPGRADES`（木匠棚 80 金 / 猎弓工坊 96 金 / 兵营 144 金 / 修道院 80 魔晶，用户定的前三个数，修道院是我按约 10 倍定的）、`upgradeFor`；`SIEGE_RANKS` 三级数值。
  - `settlement.js`：升级建筑走 plan，kind 为 `builderUpgrade`/`archerUpgrade`/`barracksUpgrade`/`monasteryUpgrade`，完工 `shop.rank = 2` 后 `syncRoleTiers()`（每帧也跑，管新转职和旧存档）；`canPromote` 恒为 false，逐人升阶全删；`inspectWorkshopUpgrade`/`planWorkshopUpgrade`；`inspectSiegeUpgrade`/`upgradeSiege`（不在远征就能改装）；`equipResident` 按建筑等级给 tier。
  - `realm.js`：`canUpgradePriest` 恒 false，`nearbyPromotion` 返回 null；分支名额 `branchTarget`/`branchCount`/`setBranchTarget`/`autoBranch`（名额存在工坊的 `branches` 上，随存档；四级后每帧自动转职，不要求人在营地，排除远征中的人）；`applySpecialty`；攻城车 `siegeAim`/`siegeVolley`，任何远征都轰守军，夜里留营轰来袭怪，不打飞行和首领；`combatTarget` 里射程 ≤60 的打不到飞行怪；夜袭名单第 7 日起加两格 `bat`。
  - `simulation.js`：`flyerTarget`（夜里优先后排，锁 5 秒，天亮回巢）、`fly`（直线飞，不受墙和山崖阻挡）。`threats.js`：`MONSTERS.bat`，`makeEnemy` 加 `flying`。
  - `art/sprites/actors.js`：`bat()` 粗像素夜蝠（2× 像素、四帧扇翅、飞在影子上方）；`world-view.js` 夜蝠小影子并排在墙前面画、攻城车「N 级攻城车」标签和守营爆心圈；`view.js` 升阶页改为四个建筑升级 + 升级攻城车，工坊页去掉兵营升级行，人员面板加分支名额行（−/+），删掉逐人升阶和分支按钮。
- **节奏与营地大改（12-11 用户提出，已完成，等试玩）**，15:40 北京时间。规则写进了 `GAME_DESIGN.md`（昼夜表、血月加强、怪物索敌、工坊与营地升级、农舍、城墙、角落营地的小巢和赠墙、法杖）。
  - `rules.js`：`HOURS = { day: 150, night: 90, blood: 100 }`（用户先要夜 45 秒，后改 1.5 分钟；血月随之定 100 秒，比平夜长一点）；`BLOOD_CYCLE = 5`、`BLOOD_GROWTH`（每轮 +20% 生命 +10% 伤害）、`nightPhase`、`bloodMoonsPassed`；`PLANS.field`（玩家选址的 2×2 农舍，免费）；`FARM_CYCLE` 84/74/66 秒、4/5/7 金，升级 30/60 金；删了 `WALL_RELOCATION_COST`。
  - `settlement.js`：取消领地、赠墙和迁墙（`buildCornerWalls`、`relocateWalls` 等都删了，`TERRITORY` 只留作内部营地半径）；`BUILDING_LAYOUT` 固定工坊位 + `layoutTile`/`buildingSite`/`reservedFor`/`openSites`/`onRoad`；`inspectField`/`layField`/`fieldOrigin`；任何已探索地块都能远程规划；农民白天收成攒在 `carrying`，夜里才交。
  - `realm.js`：`STAFF_ASLEEP`，法杖未唤醒不能攻击；夜袭数量翻倍（首两夜 14、20 只，平夜每波约 6×压力），每夜 3 波，间隔 36/40 秒铺满 90 秒；血月按 `nightPhase`。
  - `simulation.js`：怪物锁定看到的国王/居民 4 秒，追到视野 1.6 倍，出现近一半以上的人才换目标（`enemy.focus`，存档不存）；镇守巨人只追入侵者。
  - `threats.js`：`bloodGrowth` 作用于所有新刷怪物；野生小巢开局 3 阶，`spawnWarden` 放一只守巢型独眼巨人，警戒区提示，杀掉不再刷。
  - `world-view.js` / `view.js`：未建工坊位画金色虚线框和名字；农舍 2×2 虚线预览；小巢警戒圈；删了领地方框和迁墙按钮。`tutorial.js` 提示同步。
  - 血月也翻倍（用户追加）：`sendBloodWave` 每波 `2 × (25 + …)` 只，间隔 35 → 50 秒，100 秒血月出两波共约 100 只。场内上限仍是 `84 × 压力`（第 5 夜约 114）。
  - 没动的：花名册第 4/5/7 日、第 7/14 日怪物升阶、难民威胁第 7 日都按天数算，白天变短后会提前到来。
- **简化操作（12-11 用户采纳全部十条，已完成，等试玩；其中迁墙、领地免靠近两条已被上面的大改取消）**：规则见 `GAME_DESIGN.md`「界面与美术」里的「操作简化」及城墙一节。
  - `realm.js`：左键确认、右键退出选址；Shift 连墙改用左键；去掉 G/U，Tab 翻页；夜里 V 无守位时 `setNightPost(this.player)`；`recruit` 从钱袋扣；每帧 `autoStaff()`。
  - `settlement.js`：`openConstruction`/`cyclePanel`/`lastPanel`（F 选址打开工坊页时也记 `lastPanel`）；`setStaffTarget`/`autoStaff`；`autoRepair`/`toggleAutoRepair`/`maintenanceFund`/`spendMaintenance`（`job.fromCoins` 记钱袋出资，退款按来源退）；`inspectPlacement` 领地内所有建筑免靠近；`upgrade()` 有可迁墙时弹 `wallRelocation`；`inspectPromotion` 无目标时挑离营地最近的合格居民。
  - 自动营门：`inspectLine` 对木墙线，直线段跨过营地所在列或行（道路）时改规划一座营门，`gateTiles(i, at, along)` / `inspectPlacement(..., along)` / `plan(..., along)` 多了朝向参数，门柱顺墙线。预览金色。
  - `rules.js` `WALL_RELOCATION_COST = 0`；`recruitment.js` 旧 `fund` 并回钱袋。
  - `view.js`：工坊行 −/+（`top:true` 按钮最后画）、自动维修行、免费迁墙行、夜间「集合/撤回」「选位」、修道院去掉存取按钮。`tutorial.js` 提示同步。
  - 修正一个说法：居民**过不了墙**，只能走营门，所以做了连墙跨路自动出门。
- **悬崖正式开局的观感**（12-11，用户反馈正式版不如全开图预览）：原因是迷雾里的山被画成平地、网格外是黑底。`world-view.js`：
  - `outerTerrain` 让网格外继续画山（西/东/北逐级升高，南面平接）和海；`plateauTier` 抽出来共用；`depthsFor` 多存 `rock`。
  - 迷雾中的山画成罩 `VEIL` 的台地剪影（`drawPlateau(..., veil)`、`cliffFace(..., veil)`）；山格附近 2 格（网格外 3 格）有已探索陆地就完整显示。
  - 世界层 `add()` 多了 `always` 参数，地形高台不受探索过滤。
  - `plateauCorner` 去掉网格边缘不抖动的特判。
- **沙滩**（12-11 用户要求）：`depthsFor` 多存 `shore`（离海距离），`sandShore` 画第一格整格沙地、往内两格碎成沙斑。道路和浅水洼不铺。

- **角落营地原型**取代了 12-09 的贴边海崖版。规则见 `GAME_DESIGN.md` 的「角落营地原型」一节。
  - **地图**：`src/world/map.js`
    - `region(rows, 'corner')` 生成悬崖环绕的不规则陆地：`cornerTerrain` 负责外缘起伏、岬角和岩脊，`cornerRegion` 负责连通检查和镜像。
    - 新增 `CORNER_ROWS = 60`，地图对象上有 `map.cliffs`（Set）、`map.facing` 和 `map.cornerPlan`。
    - 12-11 晚：北、东两边是 L 形海岸线，外面是海；营地背后的西、南两边是山。`map.span` 是镜头和地图显示的列范围，只到最东的陆地外约 10 格；`simulation.js` 的镜头限位和 `view.js` 的 `fitMap` 都读它。`cornerTerrain` 返回 `{cliffs, sea}`，地图对象多了 `map.sea`；`cliffs` 仍是山和海的并集，寻路、建墙照旧只看它。
    - `Navigation` 的第 5 个参数改为 `cliffs`。`Exploration` 新增 `solid` 和 `land`，悬崖不计入探索百分比。
  - **巢穴**：`src/world/threats.js` 的 `edgeNests` 读 `map.cornerPlan`，放 1 座魔窟和 2 座野生孢囊小巢。小巢按天数进化，见 `satelliteStage`。
  - **赠墙**：`src/game/settlement.js` 的 `buildCornerWalls` 改用行列坐标。悬崖在墙线外 3 格内算这一侧有悬崖背靠，前墙延伸到崖面。
  - **其他游戏逻辑**：`realm.js` 的 `regionLayout` 默认是 `'corner'`。`simulation.js` 和 `save.js` 处理 `cliffs` 的创建、存读和探索计数，`save.js` 也存读 `sea`。12-09 版加的镜头下移已撤回。
  - **画面**：用户嫌岩台像一堵墙；中间试过一版尖峰群山，被评「像碎石」，现为参考 Thronefall 的分层台地（原创画法）。
    - `src/ui/world-view.js`：
      - `depthsFor` 算每格台地层数和高度（离空地距离加 `valueNoise`），以及海的离岸深度，按地图缓存；
      - `drawPlateau` 画平顶、边缘高光、树和石块，`cliffFace` 画岩壁和崖脚碎石坡（用户嫌岩壁突兀后加的过渡）；
      - `plateauCorner` 让格角错落，`pz` 是台地专用的轻微透视；
      - `seaTile` 画海面、浪花和拍岸白沫，`beach` 画沙滩，`cliffShade` 画山脚阴影。
    - 世界层的 `add()` 多了 `lift` 参数，`terrain()` 多画屏幕下方 4 行山格，免得高台在屏幕底部被裁掉。
    - `src/ui/view.js`：大小地图上山是岩石色、海是深蓝，探索百分比按陆地计算。
  - **测试**：`tests/realm.html` 末尾的角落地图检查有 13 项，其中 9 项各抽 12 张随机图验证（新增：北、东是海岸，营地背后西、南是山，魔窟 18 格内有海，显示范围不足 90 列；读档保留海）。`check()` 里加了 `window.__trace` 开关，打开时逐条打印检查名，排查卡死用。
- **快速建墙**（12-11）：规则见 `GAME_DESIGN.md` 的「城墙、营门与弓塔」。
  - 交互是「按住 Shift 依次点拐点」（现为左键；拖动和框选的版本已被用户否掉并删除）。
  - `settlement.js`：`linePath`（两格之间的四连通直线）、`inspectLine`、`planLine`、`canDragPlan`；`inspectPlacement` 的距离检查对木墙和升级城墙放宽到「领地外围 3 格内」。
  - `realm.js`：Shift+左键时第一下单建并记 `wallChain`，之后每下 `planLine` 从上个拐点连过来；`keyUp` 松开 Shift 清掉链。`simulation.js` 的 `clearInput` 也清掉。
  - `view.js` 按住 Shift 时用 `inspectLine` 预览上个拐点到鼠标；`world-view.js` 画金框拐点、绿格（会规划）和红格（会跳过）。
  - 弓箭手回营概率（12-11）：`rules.js` 的 `HUNT_RETURN` / `huntReturnChance`，`realm.js` 的 `hurtAnimal` 每次猎杀后掷一次，复用 `huntReturning`，状态文字为「带猎获回营」。测试新增 1 项。
  - 用户反映弓箭手不打猎：模拟了直接生成、工坊领弓、围墙三种情况都能正常打猎，没复现，等用户给弓箭手的状态文字。
  - 测试新增 6 项。
- **飞龙粗像素**（12-09）：改在 `art/sprites/monuments.js`。
- **与 Codex 的重叠**：`threats.js` 和 `tests/realm.html` 上 Codex 未提交的改动都保留了。
- **验证**（12-11 16:33 北京时间）：怪物阶段与图鉴改完后 **464 项严格模式通过（招募护卫改动后为 468 项）**（新增 5 项：5/10 日升阶、反刺、反刺间隔、远程不反刺、塔盾正面减半）。上一轮 459 项严格模式连续两遍通过。旧测试按新规则改写（建筑升级全员升阶、修道院 80 魔晶、分支按名额、攻城车轰守军后要重置冷却），新增 21 项：建筑升级价格与全员/后来者升阶、分支名额（四级前只记、钱不够等、调低不退）、攻城车改装/守营/打不中夜蝠/装填慢、夜蝠飞越城墙/扑后排/战士打不到/天亮回巢。又修一条随机地图偶发：难民营挨着修道院时 F 先招募（测试里挪开难民营）。截图确认夜蝠、攻城车标签、人员面板名额行和升阶页。
  - 上一轮（16:01）：节奏大改与血月翻倍 438 项全过；血月第 5 夜 114 只怪时整帧绘制中位数 5.7 ms。
- **下一步**：等用户试玩。重点看：80/96/144 金的建筑升级在白天变短后是否攒得起来、夜蝠对后排的压力（第 7 日起）、攻城车守营是否太强、分支名额用起来顺不顺；白天 2.5 分钟里农舍涨价后经济是否够用、夜袭翻倍加 90 秒夜晚的难度、第 5 夜血月和之后的加强、开局小巢巨人会不会太凶、工坊固定布局观感；以及之前的新操作手感、连墙跨路出门、山和沙滩观感。还在等用户给弓箭手不打猎时的状态文字。海目前只是屏障，没有玩法。
