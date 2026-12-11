# Codex 进度

## 当前 · 2026-12-11 21:55（北京时间）

- 已限制巢穴首领只在普通远征或主巢决战中登场。探索只会引出普通守卫，撤退时存活首领离场，核心继续封闭。每次血月额外派一只攻营独眼巨人，第 5 夜 2,000 生命，此后每轮加 200。旧档存活的攻营巨人按新上限保留剩余生命比例。
- 修改 `src/game/{realm,expedition,save}.js`、`src/world/threats.js`、`GAME_DESIGN.md` 与 `tests/realm.html`，保留了 Claude Code 并行的怪物分离与美术改动。Edge 三轮各通过 505 项，抽查 32 张随机地图均生成了数值正确、可到达营地的巨人。以上改动仅在本地，未推送或发布。

- 已完成夜间领取职业工具。普通夜晚和血月，已回营的待命居民可前往可达的营内工坊领工具，随后按新职业回防。通路受阻或库存为空时回篝火。改动在 `src/game/{realm,settlement}.js`、`GAME_DESIGN.md` 与 `tests/realm.html`。Edge 连续三轮各通过 498 项。该改动仅在本地，未推送或发布。

- 农舍取消已推送 GitHub `main`（`325dcb2`），并发布到[原公开试玩站第 18 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)。Sites 源码提交为 `0a8f4e9959513a05d1ed62d86638ad4d36f07b63`。
- Esc、右键和触屏按钮可退出选址，C 或附近的互动按钮可撤销未完工农舍或升阶施工。撤销建造会释放四格地并恢复原有杂草，撤销升阶会退款。改动在 `src/game/{realm,settlement}.js`、`src/ui/{view,world-view}.js`、`GAME_DESIGN.md` 和 `tests/realm.html`。Edge 连续三轮各通过 493 项，打包检查确认四个更新的脚本均可由 Worker 返回。

- 12 月 11 日晚版已推送 GitHub `main`，游戏代码提交 `cfb2a4c6c2c37f8f538fe83ef706eb2c00c00e22`。同一份游戏代码已发布为 [公开 Sites 第 17 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)，Sites 源码提交 `19d29059f330a9a3460ada8a2e33cdb452d5b346`。
- 已上线可远征的小型魔窟、血月波次、法杖射程与施法消耗、战士血量与农舍调整，以及第 7 课的魔晶拾取和施法消耗提示。Edge 两轮各通过 487 项，核对了启动页、小型魔窟图鉴、Worker 打包和留言接口。原留言数据库沿用。

- 公开 Sites 第 16 版已发布。第 7 课改为循标记走近地上的魔晶，使用正式拾取流程入账后引导回篝火唤醒法杖。此前该课开局直接把魔晶放进余额。
- 修改 `src/game/tutorial.js` 和 `tests/realm.html`。Edge 连续两轮各通过 475 项，另验证 20 张随机地图的魔晶可达与自动拾取。Worker 已核对教程脚本，Sites 源码提交为 `6423ab707224dbc2d915f68137da7f24481210d2`。


## 下一次接手时

- 下一次发布时带上首领、血月巨人与夜间领工具改动。接手前对照 Claude Code 的进度页与最新提交。
