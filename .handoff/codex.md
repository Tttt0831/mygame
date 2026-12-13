# Codex 进度

## 当前 · 2026-12-13 22:50（北京时间）

- 已将 Claude Code 的游戏提交 `ac02c16`（发布快照 `a4d192c`，已从 GitHub 确认）发布到[原公开试玩站第 20 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)。Sites 源码提交 `862a8f4d66eb4781418364ae9ee27b492e45f31b`，沿用原留言数据库。
- 本次同步 15 个站点文件，包括 `src/ui/campaign-map.js` 和 `index.html`。上线十章主线、征途地图、新操作、战斗特效、攻城车和招募调整。Edge 两轮各通过 548 项，实际键盘验证从主菜单进入征途地图和第一章。Worker 启动页、地图脚本、图鉴和留言路由检查通过。README 已同步公开版本与章节说明。

- 已将合并提交 `ac3d210`（本地发布快照 `570736a`）同步到[原公开试玩站第 19 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)。Sites 源码提交为 `5869c51a2071658b0198d3a6fc2bb356e2949d88`，沿用原留言数据库。
- 已上线首领远征限定、血月巨人从 2,000 生命起每轮加 200、夜间领工具，以及 Claude Code 的怪物分离、动作和夜间守墙。部署包更新了 `src/game/`、`src/world/threats.js`、`art/sprites/{bosses,creatures}.js` 共九个文件。本地 Edge 两轮各通过 506 项，抽查 32 张随机地图的巨人生成与可达性，核对了 Worker 游戏、图鉴和留言路由。

- 农舍取消已推送 GitHub `main`（`325dcb2`），并发布到[原公开试玩站第 18 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)。Sites 源码提交为 `0a8f4e9959513a05d1ed62d86638ad4d36f07b63`。
- Esc、右键和触屏按钮可退出选址，C 或附近的互动按钮可撤销未完工农舍或升阶施工。撤销建造会释放四格地并恢复原有杂草，撤销升阶会退款。改动在 `src/game/{realm,settlement}.js`、`src/ui/{view,world-view}.js`、`GAME_DESIGN.md` 和 `tests/realm.html`。Edge 连续三轮各通过 493 项，打包检查确认四个更新的脚本均可由 Worker 返回。

- 12 月 11 日晚版已推送 GitHub `main`，游戏代码提交 `cfb2a4c6c2c37f8f538fe83ef706eb2c00c00e22`。同一份游戏代码已发布为 [公开 Sites 第 17 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)，Sites 源码提交 `19d29059f330a9a3460ada8a2e33cdb452d5b346`。
- 已上线可远征的小型魔窟、血月波次、法杖射程与施法消耗、战士血量与农舍调整，以及第 7 课的魔晶拾取和施法消耗提示。Edge 两轮各通过 487 项，核对了启动页、小型魔窟图鉴、Worker 打包和留言接口。原留言数据库沿用。

- 公开 Sites 第 16 版已发布。第 7 课改为循标记走近地上的魔晶，使用正式拾取流程入账后引导回篝火唤醒法杖。此前该课开局直接把魔晶放进余额。
- 修改 `src/game/tutorial.js` 和 `tests/realm.html`。Edge 连续两轮各通过 475 项，另验证 20 张随机地图的魔晶可达与自动拾取。Worker 已核对教程脚本，Sites 源码提交为 `6423ab707224dbc2d915f68137da7f24481210d2`。


## 下一次接手时

- 接手前对照 Claude Code 的进度页与最新提交。
