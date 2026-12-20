---
name: ui-validator
upstream: CaoMeiYouRen/cmyr-skills-agents@b03a473173364a6fe8e6617df9b0318e48d4a210
scope: project
---

# ui-validator 项目覆盖

> 全局 `ui-validator` 的三层方法、十域判据、反模式与交付检查照常执行；本文件只写项目入口、参数、证据路径与项目判据，冲突时以本文件为准。

铁律：实现阶段的 UI 结论必须以真实浏览器渲染为准；没有截图、计算样式、a11y 或交互证据，不得判 `Pass`。设计阶段可以只做文档审计，但必须明确标注“设计阶段 / 未渲染”。

## 1. 项目入口

| 场景 | 命令 |
| --- | --- |
| 开发 | `pnpm dev`（Nuxt，默认 3000） |
| 生产预览 | `pnpm build` + `pnpm preview` |
| 类型 | `pnpm typecheck` |
| 单元 / 组件 | `pnpm test` |
| E2E / 视觉 | M0 后接入 Playwright，脚本待定 |

端口先清场：Linux / WSL2 用 `ss -ltnp` 取 PID 精确 kill，不用 `pkill -f`。

## 2. 项目判据

- 组件库：`caomei-ui 1.x`；禁止 PrimeVue / Vant / Element Plus；禁止 Tailwind / UnoCSS。
- 视口：320 / 390 / 768 / 1024 / 1440；关键页面另查 1920 与 200% 缩放。
- 主题：light / dark；另查 `data-density="touch"` 与安全区。
- 语言：zh-CN / en-US；英文长文案下 Tabbar、侧栏、列表名、详情标题不得截断。
- 触摸：主操作 ≥44×44；任何目标 ≥24×24；相邻目标中心距 ≥24。
- 移动壳：只渲染一个页头（列表头并入 `NavBar`）；`Tabbar` 上方固定操作条不重复叠加底部安全区。
- 任务行：移动端右侧只保留完成 / 标题 / 到期 / 星标；其余元信息进第二行；标题最多 2 行且有全文入口。
- 控件边界用 `--caomei-color-control-border`；装饰分隔线才用 `--caomei-color-border`。
- 主题头文字按对比度算法选色；背景图遮罩 35%–60% 按实测，不以固定值代替验证。

## 3. 证据与交接

- 设计阶段：按 [UI 设计审计](../../../docs/design/08-ui-design-audit.md) 的 finding 台账执行；设计变更后复查对应项。
- 实现阶段：摘要写 `docs/audits/YYYY-MM-DD-ui-<scope>.md`；截图 / JSON / trace 写 `artifacts/ui/`（gitignored）。
- 每条 finding 必须有：位置、期望、实际、证据、修复方向、状态（open / fixed / verified / deferred）。
- blocker 不得 deferred；`verified` 必须有 before / after 证据。

## 4. 项目反模式

- 用“代码看起来对齐”代替真实渲染。
- 只测 1440 / 390，漏掉 320、768、1024、200% 缩放。
- 只测亮色或只测中文。
- 把完成按钮的 24px 下限当成移动端主操作的 44px 要求。
- 用列表头 + NavBar 双层页头吃掉移动端首屏。
- 把页面级排版 / 间距问题当组件库缺口提给上游。

## 5. 当前边界

项目目前只有设计文档与模板壳层，尚无业务页面。当前可审计对象是模板首页 / 服务器健康接口与后续 M0 壳层；业务 UI 审计从 M0 开始。
