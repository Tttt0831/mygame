# Codex 进度

## 当前 · 2026-12-16 11:24（北京时间）

- 正在同步 GitHub main 与原公开试玩站，含夜间沿墙布防、国王法杖弹穿墙、牧师分支施法及农舍重绘。发布前 Edge 641 项回归通过，游戏与图鉴加载无报错。线上尚为第 21 版。发布后更新 README 和本页。

## 最近交接 · 2026-12-16 11:11

- 仅本地完成 2×2 农舍重绘。右上一格高屋、三格作物与木栅栏，地面和房屋分层，选址、升级、夜间与图鉴同步。更新 `art/sprites/structures.js`、`art/library.js`、`src/ui/world-view.js`、`GAME_DESIGN.md`，保留 Claude 的牧师改动。经济、通行与存档不变。
- Edge 严格回归两轮各 641 项通过。检查三级造型、密集布置、夜景、施工与升级预览及图鉴，截图在 `playtest-report/farm-20261216/`。尚未推送或发布，公开试玩仍为第 21 版。下一步可在本地试玩确认密集农舍的遮挡程度。

## 最近交接 · 2026-12-15 16:09

- 已在 [Steam 发行计划](../GAME_DESIGN.md#steam-发行计划) 记录 PC 单机版以 Steam 发行为目标，保留网页试玩。README 已加入口。阶段、工期、Demo 范围、客户端技术和四项玩法提案均为建议。下一步建议先收集首夜、首章和续玩反馈。
- 仅本地更新 `GAME_DESIGN.md`、`README.md` 和本页。章节引用与 `git diff --check` 通过。未改游戏、未推送，公开试玩站仍为第 21 版。

- [公开试玩站第 21 版](https://the-long-night-home.tanghaiqian0831.chatgpt.site/) 已发布成功，保留原网址、公开访问与 DB 留言库。Sites 源码 `738fbd3e881c4abb407d140907c6301fdf737b27`，部署 `appgdep_6b1fc80f34ac819197e1d03544c74f52` 返回 succeeded。更新 README 和本页。
- 核对 GitHub main 的 `7df9e96`，游戏提交 `34e2bbe`，51 个托管文件与工作区一致。重打发布包中的 46 个公开资源与 GitHub 快照逐一匹配。已包含完整金币弹跳、逐枚拾取、钱袋发光和音效。无待补发的游戏改动，下一步收集玩家反馈。

- GitHub `b35f8f0`、`34e2bbe` 的改动均已上线，包含第一章引导、事件、倍速、配乐、两点式建墙、防区、工程金、营门强化、巢主亲征和金币效果。自动试玩工具仅在 GitHub。涉及 `index.html`、`src/`、`tests/realm.html`、`tools/playtest/` 和设计文档。
- 本版 Edge 严格模式连续三轮各 630 项通过，实测十章启动、建墙留门及撤销、国王拾取与弓手交付。此前的 Sites 连接故障已恢复。
