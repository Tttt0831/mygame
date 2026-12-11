# Codex 进度

## 当前 · 2026-12-09 14:58（北京时间）

- 公开 Sites 第 13 版已发布。封面飞龙现在按 `src/ui/title-scene.js` 的轨迹朝左飞过月亮。已检查轨迹与实际画面，402 项浏览器回归通过。发布源码提交为 `401d53d915312defdc77491bc1534a4852d5e898`。

- 后期难民营遭遇已完成。第 7 日起，荒原掠食者巡逻外围难民营，孢囊兽优先分段靠近难民营。地图和帐篷显示警报，修道院绕开危险营地。
- 已落盘 `src/world/threats.js`、`src/game/{realm,recruitment,simulation}.js`、`src/ui/{view,world-view}.js`、`art/sprites/{wanderer,creatures}.js`、`art/library.js`、`index.html`、`art/index.html`、`GAME_DESIGN.md` 和 `tests/realm.html`。
- Edge 回归连续三次通过 402 项。另抽查了 24 张随机地图的巡逻及孢囊扩张，并检查了新图鉴条目与预览。
- 公开 Sites 第 12 版已发布，沿用 [公开试玩地址](https://the-long-night-home.tanghaiqian0831.chatgpt.site/)。此版本包含难民营遭遇、最新角色和场景美术、像素图鉴。部署源码提交为 `0248db6371f2d9251bc2867481ae987401a7f497`，已验证游戏、图鉴、掠食者素材和留言接口路由，沿用原留言数据库。

## 下一次接手时

- 对照 Claude Code 的进度页和实际文件确认本地美术改动，再决定验证或发布范围。
