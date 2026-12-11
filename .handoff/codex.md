# Codex 进度

## 当前 · 2026-12-11 20:04（北京时间）

- 已完成农舍取消。Esc、右键和触屏按钮可退出选址，C 或附近的互动按钮可撤销未完工农舍或升阶施工。撤销释放四格地，恢复原有杂草，暂缓自动选址。改动在 `src/game/{realm,settlement}.js`、`src/ui/{view,world-view}.js`、`GAME_DESIGN.md` 和 `tests/realm.html`。Edge 连续三轮各通过 493 项。该改动仅在本地，未推送或发布。

- 12 月 11 日晚版已推送 GitHub `main`，游戏代码提交 `cfb2a4c6c2c37f8f538fe83ef706eb2c00c00e22`。同一份游戏代码已发布为 [公开 Sites 第 17 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)，Sites 源码提交 `19d29059f330a9a3460ada8a2e33cdb452d5b346`。
- 已上线可远征的小型魔窟、血月波次、法杖射程与施法消耗、战士血量与农舍调整，以及第 7 课的魔晶拾取和施法消耗提示。Edge 两轮各通过 487 项，核对了启动页、小型魔窟图鉴、Worker 打包和留言接口。原留言数据库沿用。

- 公开 Sites 第 16 版已发布。第 7 课改为循标记走近地上的魔晶，使用正式拾取流程入账后引导回篝火唤醒法杖。此前该课开局直接把魔晶放进余额。
- 修改 `src/game/tutorial.js` 和 `tests/realm.html`。Edge 连续两轮各通过 475 项，另验证 20 张随机地图的魔晶可达与自动拾取。Worker 已核对教程脚本，Sites 源码提交为 `6423ab707224dbc2d915f68137da7f24481210d2`。


## 下一次接手时

- 下一轮发布带上农舍取消改动，先对照 Claude Code 的进度页与最新提交。
