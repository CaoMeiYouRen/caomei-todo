# 任务详情窄容器排版 UI 摘要

> 日期：2026-12-19 │ 范围：`components/task-detail-view.vue` 的到期快捷动作与快捷操作区（我的一天 / 重复 / 跳过本次）
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**（本轮 3 条 finding 均已修复并 verified；无 blocker / warning；未修改 `caomei-ui`）。
- audit-depth：`deep`。涉及排版、间距、容器响应式、i18n 长度、亮暗主题与桌面侧栏 / 独立详情两条入口；覆盖矩阵见 §2。
- 根因均在 **caomei-todo 页面表单布局**，不在 `caomei-ui`：
  - `components/task-detail-view.vue` 原 `.task-detail__due` / `.task-detail__start` 使用固定三列 `64px 240px minmax(0, 1fr)`，而响应式只按**视口** `@media (width <= 480px)` 切换；桌面 1024/1440 的任务详情侧栏约 380px（内容盒 338px），固定列 + 间距占 328px，把右侧 `.task-detail__due-side` 挤到 **10px**，导致「今天 / 明天」按钮变成 **29×50.25px、2 行竖排**。
  - 原 `.task-detail__quick` 把「我的一天」按钮、「重复」标签 / 下拉与「跳过本次」放在同一横向 flex 行；窄容器下缺少行分组，用户感知拥挤；未发现 `caomei-ui` 日期选择器 / 选择器的组件契约缺陷（其自身宽度与下拉行为正常）。
- 修复：`.task-detail` 建立命名容器查询（`container-name: task-detail` + `container-type: inline-size`），容器窄于 520px 时到期 / 开始时间 / 重复字段改为单列，动作区移到日期输入框下方；快捷区拆为「动作行（我的一天 / 跳过本次）」+「重复字段行（独立网格，宽容器 64px 标签 + 240px 下拉，窄容器上下排列）」；按钮不收缩、不换行，移动端目标提升到 44px；删除原重复的视口 `@media ≤480px` 规则，保留容器查询作为唯一布局切换入口。
- 组件库结论：无上游候选；未修改 `caomei-ui`，无需在 `caomei-ui 1.8.0` 跟进。

## 2. audit-depth 与覆盖矩阵

- 矩阵：`sidebar`（1024 / 1440，容器 380px）× `standalone`（320 / 360 / 390 / 430 / 768 / 1280）× light / dark × zh-CN / en-US；共 32 格。
- 另测含到期值 + 重复规则（出现「清除」「跳过本次」）状态：1024 侧栏 + 320 / 390 / 1280 独立页 × light / dark × zh-CN / en-US（16 格）。
- 交互与可访问性：a11y 快照（侧栏 1024 zh 亮、独立页 390 zh 暗、独立页 1280 en 亮）；`tests/e2e/tasks.spec.ts` 点击「今天」；`tests/e2e/a11y.spec.ts` 键盘主路径与 200% 缩放；新 e2e 覆盖 320 / 390 / 430 / 768 / 1024 / 1280 几何断言与 en-US 长文案。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 桌面侧栏（380px 容器） | 1024 / 1440 × light / dark × zh-CN / en-US | `artifacts/ui-review/2026-12-19/after/after-sidebar-*.png`；`after-metrics.json` |
| 移动独立详情页 | 320 / 360 / 390 / 430 × light / dark × zh-CN / en-US | `artifacts/ui-review/2026-12-19/after/after-standalone-*.png` |
| 宽容器独立详情页 | 768 / 1280 × light / dark × zh-CN / en-US | `after-standalone-{768,1280}-*.png`；宽 1280 实测：日期动作在输入框右侧，重复标签 64px + 下拉 240px |
| 带到期 + 重复规则 | 1024 侧栏、320 / 390 / 1280 独立页 × light / dark × zh-CN / en-US | `artifacts/ui-review/2026-12-19/screenshots/rrule-*.png` |
| 窄容器修复前后 | 按钮宽度 / 行数 / 位置；快捷区纵向分组；溢出 / 重叠 | `before-metrics.json`、`after-metrics.json`、`before/` 与 `after/` 截图 |
| 控制台 / 重叠 / 溢出 | 32 格 `overflow=0`、`overlap=false`、console error `0` | `after-metrics.json`、`after-console-errors.json` |
| 可访问性 | 按钮名称 / 顺序、`group 快捷操作`、`combobox 重复` 可见于 a11y 树 | `after-aria-snapshots.json` |
| 既有视觉基线 | `pnpm test:visual` 5/5 通过；更新 4 张 reminder-card 基线 | `tests/visual/__screenshots__/reminder-card-{320x700,390x844}-{light,dark}.png` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `components/task-detail-view.vue:148-185,1277-1309`（`.task-detail__due` / `.task-detail__start` / `.link-action`） | 窄容器下快捷按钮保持水平、可读、可点，不遮挡日历图标；宽容器可回到输入框右侧 | 修复前侧栏 380px 容器中 `.task-detail__due-side` 仅 10px，「今天 / 明天」为 29×50.25px、2 行竖排；`.task-detail__due` 固定列造成挤压 | 修复前：`before/before-sidebar-light-1024-zh-CN.png`、`before-metrics.json`（dueSideWidth 10、today/tomorrow width 29 / height 50.25 / lines 2）；修复后：`after/after-sidebar-light-1024-zh-CN.png`、`after-metrics.json`（dueSideWidth 338、buttons 42×36 / lines 1，top 218 > picker bottom；320/390/430 移动端 44×44 / lines 1；宽 1280 按钮 left ≥ picker right）；无溢出 / 无重叠 | 增加命名容器查询 `@container task-detail (max-width: 520px)` 将到期 / 开始时间切为单列；`.link-action` 增加 `inline-flex`、`flex: 0 0 auto`、`white-space: nowrap`；移动端 ≤767px 提升到 44px 目标 | fixed / verified |
| F2 | `components/task-detail-view.vue:212-246,1219-1233,1340-1380`（`.task-detail__quick` / `.quick-repeat`） | 「重复」字段独立成行，与「我的一天」按钮不拥挤、不压窄标签；宽窄容器节奏一致 | 修复前快捷区为单一横向 flex 行，按钮、重复标签、下拉与跳过本次共处一行；窄容器缺少独立字段行 | 修复前：`before/before-sidebar-light-1024-zh-CN.png`、`before-metrics.json`（快捷按钮与重复标签/下拉同一 y=341–342，标签仅 26px 紧贴按钮）；修复后：`after/after-sidebar-light-1024-zh-CN.png`（动作行 y=367，重复标签 y=411，下拉 y=436；宽 1280 标签 64px + 下拉 240px）；`quickButtons` / `repeatRow` 垂直间距 ≥44px，`overlap=false` | `.task-detail__quick` 改纵向 flex + gap 8px；新增 `.task-detail__quick-actions` 动作行；`.quick-repeat` 改网格（宽容器 64px + 240px，窄容器 `minmax(0,1fr)` 单列）；以公开 token `--caomei-select-max-width: none` 放宽选择器，不直接覆盖组件内部类名 | fixed / verified |
| F3 | `components/task-detail-view.vue:1365-1374`（`@media ≤767px` 触控目标） | 移动端快捷按钮触控目标 ≥44px，文字不挤压 | 修复前移动端到期快捷动作仅 36px 高（宽 42px）；新布局下若不加约束，我的一天按钮也会回落到 36px | `after-metrics.json` 移动端 `44×44 / lines 1`（英文 Today 53.6×44、Tomorrow 79.1×44）、`quickButtons` 44px；桌面侧栏保持 36px 紧凑密度 | `@media (width <= 767px)` 下 `.task-detail__due-actions .link-action` 设 `min-width/min-height: 44px`，`.quick-action` 设 `min-height: 44px` | fixed / verified |

> 说明：4 张 `reminder-card` 基线更新仅因详情页总高度增加，使 Playwright 元素截图 `scrollIntoView({block:'center'})` 的亚像素抗锯齿发生约 2%–5% 的像素统计差；修复前后提醒卡片结构与样式未变（已人工核对截图，`tests/visual/visual.spec.ts` 5/5 通过）。不属于提醒组件回归。

## 4. 关键实测值

- 侧栏 1024/1440（380px 面板，内容 338px）：到期动作区 10px → 338px；「今天 / 明天」29×50.25px / 2 行 → 42×36px / 1 行；按钮位于日期选择器下方（top 218 vs picker bottom < 218）。
- 移动端 320/360/390/430：中文按钮 44×44px（英文 Today 53.6×44、Tomorrow 79.1×44），单行；重复下拉宽度 264 / 304 / 334 / 374px；无横向溢出。
- 宽容器 768/1280：日期动作回到输入框右侧（按钮 `left >= picker.right`），单行 42×36px；重复字段标签 64px + 下拉 240px 与日期列对齐。
- 所有 32 格矩阵：`max(overflow) = 0`、`overlap = false`、console error `0`；带到期与重复规则的 16 格同样通过。
- a11y 快照：`group "快捷操作"` 顺序为「移出我的一天」→ `text 重复` → `combobox 重复`；按钮名称中英文均完整。

## 5. 未覆盖边界与残余风险

- 新布局 e2e 已在 Chromium / mobile-chromium / Firefox / WebKit 通过；其余关联 e2e（tasks / recurrence / a11y / task-preferences）在 Chromium / mobile-chromium 复跑；未覆盖 iOS / Android 真机软键盘与 RTL 语言（项目当前仅 zh-CN / en-US）。
- 1920 视口未单独截图：独立详情页 `max-width: 760px`、侧栏固定 380px，与 1440 布局等价（按 1440 外推）。
- 200% 缩放由既有 `tests/e2e/a11y.spec.ts` 通过覆盖，未单独保存本轮 200% 截图；容器 320px 最窄场景已覆盖。
- `caomei-ui` 侧无改动、无上游候选；后续若组件库改变 `CaomeiDatePicker` / `CaomeiSelect` 的默认最大宽度，需复跑本摘要的矩阵。
- 宽容器下 `.quick-repeat` 为全宽 `<label>`，点击下拉右侧空白区域可能经 label 扩大激活区；本轮未做该交互专项验证，如后续收到误触反馈可改 `aria-labelledby` 结构。
- 4 张 reminder-card 基线存在亚像素截图差异风险，后续视觉变更需按真实组件差异复核。

## 6. 证据路径

- 修复前后矩阵与指标：`artifacts/ui-review/2026-12-19/{before,after,after-metrics.json,after-console-errors.json,after-aria-snapshots.json}`；修复前数据：`before-metrics.json`
- 扩展状态截图：`artifacts/ui-review/2026-12-19/screenshots/rrule-*.png`
- 定向 e2e：`tests/e2e/task-detail-layout.spec.ts`（Chromium / mobile-chromium / Firefox / WebKit 均通过）；`tests/e2e/{tasks,recurrence,a11y,task-preferences}.spec.ts` 在 Chromium / mobile-chromium 同批通过
- 视觉基线：`tests/visual/__screenshots__/reminder-card-{320x700,390x844}-{light,dark}.png`；`pnpm test:visual` 5/5 通过
- 静态检查：`pnpm check` 通过（lint / css / md / typecheck / 单测 515 / 构建 / 冒烟 / 集成 9）；`pnpm plan:check`、`pnpm audit:docs:check`、`pnpm docs:links:check` 通过
