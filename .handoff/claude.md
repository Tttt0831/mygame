# Claude Code 进度

## 当前 · 2026-12-16（北京时间）

- **黑魔导师隔墙施法 + 护佑牧师圣光弹（用户 12-16 定，已完成，仅本地未提交）。**
  - `night-defense.js`：新增 `castOver`，判定方式同弓箭手的 `wallShot`，可越过守位墙段及左右各一格，距墙 84 以内；`tendLine` 记下 `person.watchLine`；黑魔导师就位后优先打首领和咒祭者，再打最近的怪物，状态「隔墙施法」。
  - `realm.js` 新增 `holyBolt`：`tendWounded` 找不到伤员或治疗次数用完时，护佑牧师按 `COMBAT.ward` 出手，150 范围、4 伤害、间隔 1.6 秒，与治疗共用冷却，治疗优先；需要越墙时同样用 `castOver`。
  - `rules.js` 新增 `COMBAT.ward`，护佑牧师说明改为「治疗、护盾和攻击增益，空闲时发射圣光弹」（缩短以免转职界面两栏重叠）。`world-view.js` 新增 `STRIKES.holy`（淡金光点和十字光）。
  - 测试新增 4 项。软/严格各 641 项通过（中途一次旧的修道院随机地图偶发失败，重跑即过）；截图看过 4 名施法者分到墙后，黑魔导师隔墙施法。

## 最近 · 2026-12-15 17:50（北京时间）

- **牧师也分到各面墙后（用户 12-15 定，已完成，12-15 提交并推送 GitHub main，公开试玩站未发布）。** `night-defense.js` 的 `watchPlan` 加入牧师，与弓箭手、战士错开四分之一步；新增 `tendLine`，牧师站到墙内约 30 单位处，状态「墙后照应」；`chooseLine` 发现附近墙段受压时，牧师移到那段墙后，状态「墙后支援」。治疗仍由 `tendWounded` 每帧处理。`realm.js` 的 `holdCamp` 让牧师（含暗法师）也走 `guardWall`。测试新增 2 项（牧师在墙后、两名牧师分开、能治到附近守墙的伤员）。软/严格各 637 项通过；截图看过两名牧师分在对角墙后。

## 最近 · 2026-12-15 17:20（北京时间）

- **夜间沿墙戒备 + 国王法杖穿墙（用户 12-15 提出，已完成，12-15 提交并推送 GitHub main，公开试玩站未发布）。**
  - `night-defense.js` 改动：
    - 新增 `watchLines`：只取最外圈墙，按绕篝火的角度排序。
    - 新增 `watchPlan`：弓箭手和战士各自等距分配，战士错开半步；每帧缓存一次。
    - 新增 `guardWall`。
    - 原来 `holdWall` 选好墙段后的逻辑拆成 `holdLine` 复用。
  - `realm.js` 的 `holdCamp`：处理顺序依次是有敌情时守墙、执行守位指令、拦截入营的怪物、回营交金，之后才轮到沿墙戒备；没有墙时仍回篝火。
  - 国王穿墙：
    - `simulation.js` 新增 `passesWall`，`wallPass === 'walls'` 时可穿过所有墙和营门（地形不行）；`clearShot` 和 `updateShots` 都走它。
    - `realm.js` 的 `shoot` 给国王的法杖弹设上 `wallPass = 'walls'`，辅助瞄准也按穿墙判视线。
  - 测试新增 5 项（散开到墙边、四面分布、战士在墙内侧、辅助瞄准锁墙外、法杖弹穿墙命中且墙不掉血）。软/严格各 635 项通过；截图看过 11×11 方墙内 10 人沿四面散开。
  - 试玩机器人第 1–3 章 × 均衡/龟缩 × 3 种子：第 1 章 83 分、第 2 章 92 分、第 3 章 70 分，均衡胜率 100/100/67%，龟缩 67/100/33%，与基线相近。`GAME_DESIGN.md` 自动守营与法杖两处已写入。

## 最近 · 2026-12-14 15:00（北京时间）

> 12-15 补记：下面金币重做与之前各项已由 Codex 提交（游戏改动在 `34e2bbe`），并随公开试玩站第 21 版上线，不再是仅本地。

- **金币重做（用户 12-14：太普通，参考王国新大陆的金币风格，并去掉「+xx 金」字样；已完成，仅本地未提交）。** `world-view.js` 新的金币绘制函数组：
  - `coinSprite`：6 行 2px 圆形像素币，带叠加光晕，翻转时显示侧面。
  - `coinFlight`：确定性重力弹跳，按种子计算两次弹跳。
  - `groundCoin`：地面静止的金币，带光池、摆动和闪星。
  - `restSpots`：用 WeakMap 缓存落点。

  `coinBurst` 改为逐枚抛出（数量等于猎物金币，最多 8 枚），带影子。国王的金币落在哪里，地面金币就画在哪里，接续无缝；弓箭手的金币在空中被收走。国王拾取时金币逐枚跳入，最后只有光和星，不显示数字。顶栏也是逐枚飞入、钱袋发光，同样不显示数字；`coinSprite` 和 `coinGlow` 已导出给 `view.js` 用。
  - 其他文件：
    - `rules.js`：新增 `COIN_SETTLE = 1`。
    - `realm.js`：掉落带 `seed`；新增 `clinks` 延时音效（国王金币两次落地声，弓箭手入袋声）；拾取等待时间改为 `COIN_SETTLE`。
    - `sfx.js`：形状支持多个音，`coin` 和 `gold` 改为非谐泛音的金属声。
    - 测试：等待时间改为按 `COIN_SETTLE` 计算。
  - 验证：软模式 630 项通过；严格模式一次偶发旧的修道院随机地图失败，重跑两次都是 630 项通过。截图看过抛出、弹跳、落地、国王逐枚吸入、顶栏钱袋发光。

## 最近 · 2026-12-14 14:20（北京时间）

- **打猎金币特效 + 吸金币（用户 12-14 提出，已完成，仅本地未提交）。** 国王和弓箭手打死动物时都会迸出旋转的像素金币，并浮出「+N 金」，有叮当声。国王的金币约 0.6 秒后落成发光的金币堆，在魔晶同款 96 单位范围内被吸入：金色光迹带一串金币飞向国王，然后闪金圈、显示「+N 金」。原来要贴到 25 单位才能拾取。弓箭手的金币飞进弓箭手身上。每次交付金币都会有金币飞进顶栏钱袋，并在数字右侧标「+N」；原来只有第一次交付有动画，单个 `goldFlight` 改为 `goldFlights` 列表。
  - 文件：`realm.js`（`hurtAnimal` 推 `coinBurst` 特效，国王掉落 `coins` 带 `age`；`collectLoot` 改为金币落稳后按 `CRYSTAL_PICKUP_RADIUS` 吸入并进 `crystalPickups`；`deliverGold` 推 `goldFlights`）、`world-view.js`（`coinSprite`、`STRIKES.coinBurst`、地面金币堆与光晕、拾取范围圈对金币也显示、`drawCrystalPickups` 分魔晶/金币两种样式）、`view.js`（顶栏金币飞入 + 「+N」）、`impact.js`/`sfx.js`（新音效 `coin`、`gold`）、`tests/realm.html`（新增 4 项，改 2 项魔晶拾取用例：范围内金币现在也被吸入）、`GAME_DESIGN.md`「金币与魔晶」。
  - 验证：软/严格各 630 项通过；Edge 截图看过金币迸出、落堆、弓箭手收金、国王吸入和顶栏「+12」。

## 最近 · 2026-12-14 13:40（北京时间）

- **主巢决战首领降到约 3000 血（用户 12-14 定，已完成，仅本地未提交）。** `expedition.js` `BOSS_RULES`：裂岩巨兽 4650→3200、暮翼猎主 4150→2900、腐冠祭司 4350→3050（保留高低顺序；人数、天数加成与章节倍率不变）。终局亲征倍率 `DOOM.bossScale` 1.1→1.3（用户定），亲征首领约 3800–4200 × 章节倍率，`GAME_DESIGN.md` 的终局平衡实测标注为旧数据。`tests/realm.html` 首领生命阈值 4000→2800。软/严格各 626 项通过。机器人重跑第 4、5 章（均衡/龟缩/速攻 × 3 种子）：第 4 章均衡 0%→33%（第 14 天过关一局），速攻、龟缩仍 0%；第 5 章均衡 33%→0%（基线那局胜局这次走岔），但失败中位天数 23→35。记录撤退时机后发现主巢决战几乎都折在守军第 1–5 波（每波最多 25–30 只），首领还没出场，瓶颈是守军波次而不是首领血量。顺手修了机器人首领已倒仍撤退的问题。

## 最近 · 2026-12-14 13:10（北京时间）

- **建墙改为「起点 + 终点」两次点击（用户 12-14 定，已完成，仅本地未提交）。** 第一次左键只定起点（金框，不扣钱），第二次左键定终点并把两点间直线一次下单，然后回到选起点；同一格点两下是单墙；终点被拒时保留起点；右键 / 「取消起点」放弃起点，Esc 退出。「升级城墙」同样两点整段升级。去掉连续拐点、矩形围墙、「自由绘制 / 矩形围墙 / 结束连线 / 确认围墙」按钮和 `wallRectangle`。
  - `fortifications.js`：`drawWallPoint` 两次点击；`inspectLine` 去掉矩形参数与「矩形必留一门」；`wallPreview` 去掉对角；`commitWalls(line)` 不再带连线链，每段一笔撤销记录；删 `confirmRectangle`。`view.js` 底栏只剩「吸附开/关、撤销、取消起点（有起点时）、退出建墙」，提示改为「点起点，再点终点建墙 · Esc 退出」「点终点 · N 段 · 门 · 金」。`realm/settlement` 删 `wallRectangle`；`journey`/`tutorial` 引导文字同步；`world-view` 注释。
  - 测试：改写连墙与触屏防线两组用例（两次点击、右键取消、Esc 退出、两点一段自动留门、逐段撤销、三边后预览闭合 81 格、取消起点不扣款、四段围成 32 项 76 金）。软/严格各 626 项通过；截图看过起点金框、预览、底栏和提示。`GAME_DESIGN.md`「绘制防线」与 `README.md` 城墙行已改。

## 最近 · 2026-12-14 12:40（北京时间）

- **自动试玩机器人 + 打分程序（用户 12-14 提出，已完成，仅本地未提交）。** 新增 `tools/playtest/`，不改游戏逻辑文件：
  - `bot.js`（`LongNightBot`）：虚拟摇杆走路、空格自动瞄准攻击、只调玩家按钮背后的方法；白天按优先级招募/升营地/取信物/远征/银行/基座/探索，随时处理工坊、目标人数、同心方墙（11×11 起，9×9 会撞修道院和银行预留格留缺口）、石墙、弓塔、攻城车、农舍、法术与赏金猎人；夜里守篝火、对密集怪放落雷/旋风。存钱优先级、血月前防御优先、复活费留底、远征三成战士门槛、折损过半撤退。四种策略 balanced/turtle/rush/lazy。
  - `metrics.js`（`LongNightPlaytest`）：只读记录器（采样、每夜压力、里程碑、阵亡、破口、远征、提示统计）+ `session()` 开局与分段推进。
  - `run.py`：自带静态服务器，Edge 无头多进程并行，种子固定 `Math.random`、关掉 rAF 直接步进（`dt 0.05`），失败局截图；`--watch` 开窗口实时看。`score.py`：完成/张力/节奏/经济四项打分、胜率目标区间、自动列问题，写 `report.md`/`summary.json`。`README.md` 说明用法与口径。项目 `README.md` 目录与开发说明各加一行，`.gitignore` 加 `playtest-report/`。
  - 验证：同种子两次结果逐条一致；24 局约 150 秒；观看模式无脚本错误；失败截图可用。
  - 机器人已发现的问题（待用户判断，未改游戏）：墙线经过修道院/银行预留格（篝火下方第 4 行左右各 2 格）会被跳过留缺口，只提示「跳过 N 格」；第 5 章从零开局第 5 夜血月约 65 只、第 10 夜约 95 只，三种策略大多倒在第 10 夜前后；主巢决战 18 人多次全灭；第 1 章后期金币闲置、第 3 夜后多数夜晚无压力；第 2 章「只守不建」也能过。
  - 基线（60 局，第 1–5 章 × 4 策略 × 种子 1–3，`playtest-report/report.md`，本地）：总体验分 70；均衡胜率第 1 章 100%、第 2 章 100%、第 3 章 67%、第 4 章 0%（主巢决战打不下，27 天超时或第 11 夜失守）、第 5 章 33%（第 19 天过关一局）；「只守不建」第 2 章 3/3 过关，第 3–5 章都倒在第 10 夜血月；第 1 章第 3 夜后 84% 的夜晚无压力。一局第 3 章因跑批中途改了游戏文件卡死，重跑正常；`session.run` 已加每段 60 秒真实时间上限。
  - 下一步：等用户看报告；按需要补机器人能力（守位、专精、更多法术）或调 `score.py` 的目标值。

## 最近 · 2026-12-14 11:13（北京时间）

- **终局「巢主亲征」+ 打击感（用户 12-14 定，已完成，仅本地未提交）。** 用户没回答的细节按默认：召龙章节（主线 5–10 章、旧战役）统一第 40 夜，可用 `STORY_STAGES[n].doomDay` 改；击碎巢心直接过关（与召龙等效）；暂不加炮台。
  - 新增 `src/game/doom.js`（`LongNightDoom`）：第 40 夜入夜最近主巢首领（`doomBoss`）出征，生命 = 远征首领 ×1.1 × 章节倍率，带护卫（半个血月波次，之后每 35 秒四分之一波，成片集结）；普通夜袭和血月暂停、天不亮；砸墙 4 点/1.6 秒；招式复用 `expedition.prepareSkill`，第三招有墙或塔时放「崩城」；倒下后掉巢心（`doomCore`，1000 血，不动不挤，每 12 秒召 4 只），击碎后怪物溃逃、`stageClear = 4` 过关。弓塔优先打首领和巢心，弓塔和攻城车对它们 ×3。`rules.js` 新增 `DOOM`；`expedition.js` 导出 `BOSS_RULES/prepareSkill/inHazard`；`realm.js` 接入（`nightfall`、`update`、`checkNest`/`sendBloodWave` 暂停、`assaultTarget/Route`、`attackWall`、塔和攻城车、`hitEnemy`）；`simulation.js` 新增 `enemyFell` 钩子（过滤后统一调用）、巢心不跑 AI、首领砍篝火 2 秒一次；`save.js` 存 `doom`；`view.js` 顶栏倒数/「终局之夜」与首领血条；`world-view.js` 巢心像素精灵、招式区域；`music.js` 终局用决战配乐。
  - 打击感：新增 `src/game/impact.js`（震屏、顿帧、音效队列，按类型限频、按距离衰减和声像）与 `src/audio/sfx.js`（合成 12 种音效，走音乐音量）。`canvas-game.frame` 用真实时间消化顿帧和震屏，测试不受影响；`view.draw` 只让世界画面抖动；受击闪亮 + 后仰、倒下碎屑（`STRIKES.burst`）；砸墙、破墙/营门、攻城车、巨人重砸、破墙兽、首领招式、国王受伤等处触发。`index.html`/`tests/realm.html` 新增三个脚本。
  - 平衡模拟（国王不出手，第 5 章）：42 人 + 6 座三级塔 + 3 辆三级攻城车 + 两圈石高墙约 122 秒击倒首领并取胜；30 人篝火失守时首领余 1,200 血；20 人一圈墙 4 塔约 80 秒失守。
  - 测试新增 16 项（触发条件、预告、生命、暂停夜袭、长夜不结束、砸墙、塔 3 倍、巢心阶段、巢心召怪、读档、胜利、不重复触发、音效限频、顿帧不推进模拟、倒下特效）。软/严格各 627 项通过；Edge 实时运行终局 10 秒无脚本错误，截图看过首领血条、顶栏和巢心阶段。`GAME_DESIGN.md` 新增「终局」「打击感」两节，`README.md` 加终局一行。
  - 下一步：用户实玩第 40 夜手感；音效音量与震屏强度可能要按耳感调（`sfx.js` 的 `SHAPES`、`impact.js` 的数值）。

## 最近 · 2026-12-14 10:35（北京时间）

- **营门加强 + 怪物成片来袭（用户试玩后提出，已完成，仅本地未提交）。**
  - 营门耐久 ×4：`rules.js` 新增 `GATE_TOUGHNESS = 4`、`wallMaxHp(wall)`（营门根格和门柱都按 4 倍），木门 24 / 石矮门 48 / 石高门 72。`settlement.js` 的建门（接墙作门柱按剩余比例换算）、升阶、维修、自动维修，`night-defense.js` 告急阈值，`view.js` 耐久显示都改用它。
  - 成片来袭：`threats.fanWave(game, list, origin)` 给每波地面怪（游猎怪、飞行怪除外）分配营地这一侧弧线上的集结点（最外圈墙外约 125，张角随数量到 ±57°，绕路过远的点收窄），同波记 `packId`。`realm.assaultWaypoint`：先找破口，再去集结点；到点记 `fanAt` 原地等，同伴到齐 3/4 或先到者等 10 秒后整队清掉 `fan` 冲锋；天亮或已越过集结线时放弃。`checkNest`（首两夜和常规夜袭）与 `sendBloodWave`（按出兵巢穴分组）都调用。
  - 模拟（角落地图，11×11 围墙，第 3 夜 7 只）：主力接墙时的方位角跨度由 0–15° 变为约 90°，到达距离差约 100 以内。
  - 测试：改 3 处营门满血数值，新增 5 项（营门 4 倍、扇形集结点、先到者等待、10 秒超时冲锋、3/4 到齐冲锋）。软/严格各 611 项通过。`GAME_DESIGN.md` 已记。
  - 下一步：用户试玩夜袭手感和难度；营门变硬、集结拖慢约 10 秒，首两夜可能更容易，需要时再调。

## 最近 · 2026-12-14 10:15（北京时间）

- **接手 Codex 的「简化城墙建造」，已完成，仅本地未提交。** Codex 已把六项都写好并通过 605 项测试（`src/game/fortifications.js` 新模块：自由连墙、矩形围墙、吸附、防区预览与缺口、Ctrl+Z 撤销、点墙单格/整段升级、木匠棚工程金目标墙级；`view.js` 底栏工具和左侧升级按钮；`world-view.js` 预览绘制；`main.js` Ctrl+Z）。之后 Codex 停在边界测试，我补了下面几处：
  - `fortifications.js` `enclosure`：角落地图被崖壁围着，墙没闭合时填充碰不到地图边，会把整片区域连巢穴算进去，画第一段墙就提示「圈内有巢穴 · 无法设防」。现在只有城墙真的隔开了外侧地块才报巢穴，否则按「未闭合」处理，缺口红格在角落地图上也能出现。
  - `view.js` `wallUpgrades`：没有高级建筑师等条件时，点墙原本什么都不显示；现在显示「单格升级 / 升级营门」，按钮下写原因，点击会弹提示。
  - `tests/realm.html` 新增 1 项：崖壁环绕区域里墙未闭合时不误报巢穴，真把小巢圈在营地一侧才报。
  - `README.md` 新增「城墙」按键行，去掉旧的 Shift 连墙；`GAME_DESIGN.md` 的「快速建墙」改写为「绘制防线」（自由绘制、矩形、吸附、防区预览、撤销、点墙升阶、工程金目标墙级）。
  - 验证：软/严格模式各 606 项通过；Edge 截图看过角落地图的连线预览与缺口、11×11 矩形预览、点墙升阶按钮与整段悬停高亮，无脚本错误。
  - 下一步：用户试玩画墙手感。连同 Codex 的上手/节奏/配乐本地更新一起，尚未提交、推送或发布。

## 当前 · 2026-12-13（北京时间）

- **已推送 GitHub `main`：`ac02c16`**（14:05 北京时间）。包含本页 12-13 的全部条目（六项调整、巢穴守卫、封面像素按钮、操作简化、主线 10 章、征途地图）。公开 Sites 尚未发布，需 Codex 重新发布；部署包要新增 `src/ui/campaign-map.js`，并同步 `index.html`。上面各条里「仅本地未提交」的字样以这一条为准。

- **征途地图（12-13 用户提出，已完成）**：新增 `src/ui/campaign-map.js`（`LongNightAtlas`，`index.html` 与 `tests/realm.html` 已引入，**Sites 打包要带上这个新文件**）。新战役 `restart`、过关 `depart` 后 `showCampaignMap()` 进入 `state: 'campaign'`；`beginChapter()`（出征 / Enter）开打，`leaveCampaignMap()`（Esc / 主菜单）存档回主菜单；暂停菜单「进度地图」开 `modal: 'atlas'`。`STORY_STAGES` 加 `brief/news/threat` 文案。`view.js` 导出 `parts.button`、存档槽显示「征途地图」。测试新增 3 项并改 4 处开局流程，软/严格各 548 项通过；截图看过第 1、4 章地图与暂停菜单。

- **主线 10 章（12-13 用户定，已完成，仅本地未提交）**，13:46 北京时间。前 4 章逐章解锁、第 5 章全开、6–10 章加难度；用户没回复的细节按默认：每章从篝火重开、第一关保留法术/银行、第 2 章只要求撑过血月。
  - `rules.js` `STORY_STAGES` 1–10（`title`/`campMax`/`upgrades`/`lockedWorkshops`/`locked` 怪物/`raidScale`/`hp`/`damage`/`caveBoss`/`goal`/`goalText`/`hint`）、`STORY_CHAPTERS = 10`。`realm.js`：`maxChapter`（主线 10、旧档 3）、`bossProfile(nest)`（按章指定主巢首领，`spawnBoss`/`wakeNest`/`expedition.awakenBoss`/`world-view` 名称都走它）、`stageGoalMet()`（bloodMoon：第 6 日白天；relicCave：古符 + `caveFelled`；battle：暮巢心核）、`stageProgress()`、开章提示。`destroyNest` 记 `caveFelled`（存档）。`threats.makeEnemy` 把本章未登场的怪换成巡夜怪（夜蝠换游猎怪），生命/伤害乘 `stage.hp/damage`；`spawnCyclops` 本章锁定时不出、血量乘倍率；决战首领 `bossHealth` 乘倍率。`settlement` 升阶白名单与工坊锁。`view` 第 N/10 章、顶栏目标 + 进度（仅前 4 章）、引导提示。
  - 测试新增 10 项（第 2–5、10 章的解锁、怪物替换、过关条件、倍率、第 10 章通关），改 2 项旧用例。软模式 545 通过；严格模式一次在「警戒圈外施法会惊动守卫和咒祭者」随机地图失败，连跑两次 545 全过（站位依赖随机地形，与本轮无关）。截图看过第 3 章顶栏。`GAME_DESIGN.md` 主线章节表、`README.md` 已同步。
  - 下一步：用户试玩各章难度与时长；2–4 章没有实测通关时长。

- **主线第一关（12-13 用户提出，已完成，仅本地未提交）**，13:30 北京时间。用户定：替换战役第 1 章；第一关不开放任何职业升阶；小型魔窟每晚派少量怪；保留建筑师/城墙、农民/农舍、法杖法术、黑马/富商/银行。
  - `rules.js` `STORY_STAGES[1] = { campMax: 2, upgrades: false, lairOnly: true, bossHp: 500, raidScale: 0.5, goal, hint }`。`realm.js`：`story` 标记（`selectSaveSlot` 新建战役时置 true，存档保存；旧档/教学没有 → 旧玩法）、`stage`/`campCap` getter、`keepSingleLair()`（只留一座小型魔窟，删孢囊小巢）、`regionLayout` 第一关强制角落地图、`raidFronts` 第一关含魔窟、夜袭/血月数量 ×0.5、不扩散孢囊、不派血月巨人、`spawnBoss` 魔窟首领 500 血、首领倒下 4 秒后 `completeStage()`（存活居民 + 弓塔驻守进 `safe`，`clearedStage` 存档）。`settlement.js` 营地上限与「本章暂未开放」。`view.js` 顶栏「本章目标」、引导提示、升阶行「营地已满级 / 本章最高 2 级」、安全营地「第 N 章完成」。
  - 测试：主测试点「新建战役」后先验证进入第一关，再 `story = false` 重开回完整玩法；新增第一关 11 项（单魔窟、2 级上限、升阶禁用、首夜 3 只、血月无巨人、500 血巨人、过关进安全营地、存档、第 2 章恢复、旧战役不变）。软/严格各 535 项通过。截图看过第一关顶栏。
  - 下一步：等用户试玩第一关难度；第 2、3 章的解锁内容待用户设计。

- **操作简化 + 技能面板独立（12-13 用户采纳，已完成，仅本地未提交）**，13:19 北京时间。
  - ① 部队指令统一：`realm.js` `canIssueOrders`（原 `canIssueNightOrders`，去掉「夜里」条件）、`defending` 改为 getter（白天有指令即为真，不再存档；旧档 `defending` 读成篝火处指令）。右键白天也能设守位，`workOrDefend` 白天有指令时战士/弓箭手/牧师走 `holdNightPost`；指令入夜保留、天亮撤销（`changePhase` 只在白天清）。V：有指令撤回；无指令向国王集合，国王在营外则回营防守；决战中 V 改为向国王 `regroup`，撤退改用 T（`cancelRaid`）。白天按 V 不再中止普通远征。顶栏白天也显示「集合/撤回 + 选位」，决战显示「全队集结」。
  - ② Q/E 鼠标在地图上时本来就直接对准鼠标施放（之前回复说要再点地面是我说错了），补了测试。
  - ③ 去掉 H、C 键；建造模式右键施工地块调用 `cancelPlan`（现返回是否取消），右键空地才退出。R 改为 `openSkills()`（再按 R 关闭），底栏「升级营地」换成「技能」按钮；营地升级挪到 B 面板「升阶」第 6 行（原「法杖与法术」行，图标换篝火，满级时可修复）。研习、升阶、装备法术和强化法杖不再要求篝火旁/白天；唤醒法杖仍需篝火旁。教程第 2、7 课提示同步。
  - 测试：改写白天 V、普通远征撤退（改 `cancelRaid`）、决战 V/T、C 键取消农舍、远离篝火升阶、夜里换法术 6 处；新增 H 键无效、白天右键驻守、入夜保留/天亮撤回、R 面板与底栏、按 E 直接施放、升阶页升级营地。软/严格模式各 523 项通过。截图看过底栏「技能」、升阶页、技能面板。README 按键表与 `GAME_DESIGN.md`（部队指令、农舍/施工取消、营地升级、法术研习、远征撤退）已同步。
  - 右键闪退排查：8 种状态下狂点/拖动右键无报错、无跳转，判断是浏览器鼠标手势（右键拖动=后退/关标签页），已请用户在 Edge 关掉鼠标手势确认。

- **封面按钮像素化（12-13 用户提出，已完成，仅本地未提交）**，12:50 北京时间。`view.js` `plaque()` 改为 2 像素网格：阶梯切角、粗黑描边、斜面亮边/暗边、3×3 铆钉、悬停时的像素箭头；标题用 `art.pixelText`（11 号 ×2，字重 500、阈值 100；13:00 用户嫌大，由 13/12 号缩小），备注用 11 号 ×1 无描边（字重 400、阈值 90）——字重 900 在这个尺寸会把「战」「档」「课」的笔画糊在一起。`typography.js` 的 `pixelText` 新增 `threshold` 选项（默认 118，进缓存键），`outline: null` 时不描边。软模式 518 项通过，截图核对过封面两种按钮和悬停状态。

- **试玩后六项调整（12-13 用户提出，已完成，仅本地未提交）**，12:35 北京时间。
  - ① 战斗数值：`rules.js` 新增 `COMBAT` / `fighterDamage` / `fighterCooldown`；高级弓箭手 12 血、2 伤、0.8 秒（`promotionHp: 7`），重装战士 34 血、5 伤、0.6 秒（`promotionHp: 14`）；丛林猎手 16 血、每箭 3、0.75 秒；霰弹 18 血、近 6 远 3、1.3 秒；盾卫 64 血、4 伤、受伤 ×0.6；刺客 32 血、7 伤、0.5 秒；黑魔导师 20 血、10 + 溅射 4、2 秒；护佑牧师 20 血。基础弓箭手/战士不变。`simulation.strike`、`realm.strike`/`shoot`/`hurt`、远征打小巢都改读表。
  - ② 特效：`simulation.loose()` 射出带 `arrow`/`flight`/`age` 的箭（打猎、射巢穴用 `cosmetic` 箭，只显示不判定），命中推 `spark`；`strikeEffect`/`strikeFx` 生成 `slash`/`bash`/`rend`/`spark`/`dart`/`hex`/`chain`/`pellet`/`blast`。`world-view.js` 的 `drawArrow`（低弧线、影子、尾迹）和 `STRIKES` 逐个绘制；弓塔改为 `dart`。`threats.shieldedArrow` 忽略装饰箭。
  - ③ 技能栏：`view.js` 的 `skillSlot`（`style: 'skill'` 按钮，Q/E 两格：专属像素图标、冷却遮罩与秒数、阶数小方块、魔晶价格不足变红、未学变灰、选落点金角）；`icons.js` 新增 bolt/whirl/flame/bounty/halo/sprout/star，法术书列表也用这些图标（按钮支持 `iconColors`）。赏金猎人 `recovery: 0`，法术书显示「无冷却」。
  - ④ 决战首领援军：`expedition.js` `SUMMON = { min: 3, max: 5 }`，每次召 3–5 只（原一整波 25–30 只），间隔与「场上 ≤9」条件不变。
  - ④b 普通远征守卫（12:50 用户追加）：`rules.js` `RAID_GUARDS = { min: 1.5, max: 2 }` / `raidGuardCount(pressure)`，每次随机 1.5–2 倍压力并取整、至少 1 只，主巢和小型魔窟相同（原主巢 5 倍、小魔窟 3 倍；删掉 `MINOR_LAIR.expeditionGuards`）。第 6 日起主巢另派的独眼巨人算在总数里。第九天远征用例改为 2–3 只。软/严格各 518 项通过。
  - ⑤ 攻城车与远征：`settlement.js` `SIEGE_MAX = 3`，`siegeCarts` 列表 + 兼容的 `siegeCart` 读写（指第一辆）、`siegeRank`/`siegeLevel` 共用改装等级，改装一次全体升级、新车按当前等级；`realm.updateArmy` 逐辆处理，留营分开停（第 2、3 辆停在篝火 46 外）；`save.js` 存 `siegeCarts`/`siegeLevel`，旧档单车迁移；`expedition`/`threats`/`world-view`/`view` 同步。新增 `realm.cancelRaid()`，T 键和底栏按钮在远征中变「取消远征」（返营途中显示「返营中」），走 `expedition.withdraw`。
  - ⑥ 修道院：`recruitment.js` `RECRUIT = { daily: 4, escorted: 6, party: 3, pace: 150, check: 0.4 }`，不带护卫也能一趟顺路接三人；`settlement.travelToWork` 加速度参数；`realm.travel` 让随队难民走 95（自行回营仍 58）；可达判定按 80 速估时。
  - 测试：改写 14 项旧数值用例，新增多车（建造、上限、分开停、毁一辆）、取消远征、箭矢飞行与命中火花、挥砍弧光、技能栏、数值表等 9 项。软模式 517 项连续两轮通过，严格模式 517 项通过。期间各偶发一次旧的随机地图失败（修道院地块被站位占住；远处空地测试点落在不可建格），重跑即过，与本轮无关。截图看过箭矢/各职业特效和技能栏（冷却、魔晶不足、未学、选落点四种状态）、法术书图标。
  - 文档：`GAME_DESIGN.md`（招募节奏、战士行、新增战斗数值表、分支表、取消远征、决战援军、攻城车、赏金猎人、技能栏与攻击特效）和 `README.md` 已同步。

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
