# 侧栏激活态 / 图标统一 / 完整创建入口 / 完成提示音 UI 审计摘要

> 日期：2026-12-31 │ 审计对象：侧栏激活态唯一性、侧栏线性图标与对齐、桌面完整新建任务入口（含智能清单）、移动 FAB 保留、完成提示音与首次手势解锁 AudioContext
> 审计依据：[审计规范 §2](../standards/audit.md)、[.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)、全局 `ui-validator`（静态 + 视觉矩阵）
> 证据：`artifacts/ui/2026-12-31-ui-fixes/`（gitignored；真实 Chromium 审计产物，最终复跑于 2026-12-30T19:00Z 前后，29 张 after 截图 + 4 张 before 对照 + `metrics-sidebar.json` / `metrics-create.json` / `audio-logs.json` / `audio-verification.log` / `console-*.txt` / `ui-audit.spec.ts` / `playwright.audit.config.ts`）
> 实现范围（只读审查，未修改实现代码）：`shared/utils/navigation.ts`、`shared/types/sidebar.ts`、`components/sidebar-icon.vue`、`components/sidebar-main-nav.vue`、`components/sidebar-lists.vue`、`layouts/default.vue`、`assets/styles/main.scss`、`pages/lists/[id].vue`、`components/smart-task-list-page.vue`、`shared/audio/completion.ts`、`composables/use-completion-sound.ts`、`plugins/audio-unlock.client.ts` 及对应单测 / E2E。

## 1. 结论

- 结论：**Pass**（0 个 open blocker；4 项本轮问题已 `verified`；UI-W01 随桌面行高回调 36px 复核为 `verified`；剩余 UI-W02 warning 与 UI-S01 suggest 登记 `deferred`，不影响本轮四项修复的可用性与视觉验收）。
- audit-depth：`deep`。改动跨侧栏布局、图标系统、间距 / 行高 token、路由激活逻辑、桌面与移动创建入口、音频交互与 reduced-motion 行为，按 `ui-validator` 档位守卫执行深矩阵（桌面 1280 + 移动 390 light/dark、320/768/1024/1440 断点、zh-CN/en-US、完整创建流程、提示音 ON/OFF/减少动效）。
- 审查范围：`/lists/:id` 任务列表页、`/lists` 列表管理页、`/smart/all` 全部任务页、`/settings` 设置页底部与提示音开关、桌面侧栏（`.app-sidebar`）、移动抽屉（`[role="dialog"]`）、桌面完整新建任务入口（`/tasks/new` 表单与创建成功）、移动 FAB 与 Enter 快速添加、完成提示音播放链路。
- 覆盖矩阵：见第 2 节；核心断言均来自真实 Chromium 计算样式、DOM 查询、API 回读与真实 `AudioContext` 振荡器计数。
- 关键实测：桌面侧栏 19 行统一 `36px`、移动抽屉 19 行统一 `44px`；全部图标为 `20×20` SVG、`stroke-width: 2px`、`fill: none`、图标与文本垂直中心偏差 `0px`；文本左对齐基准桌面 `52px` / 移动 `58px`（分组项缩进 `72px` / `78px`）；页面与侧栏横向溢出均 `0`；任务列表页唯一 active 为审计列表、列表管理页唯一 active 为列表管理（`/lists`）、全部任务页唯一 active 为全部任务（`/smart/all`）、设置页唯一 active 为设置（`/settings`）；桌面完整创建入口可见（1280）并可提交标题 / 备注 / 重要 / 到期 / 标签 / 提醒，成功落库且出现在目标列表；智能清单入口带 `from=/smart/all`；768 显示桌面入口并隐藏 FAB，320/390 隐藏桌面入口且 FAB 可见（`56×56`、`aria-label="新建任务"`）；提示音 ON 振荡器 `2`、OFF `0`、减少动效 ON `2`，首次手势 `construct` / `resume-call` 均 `activation=true`、`state=running`；`pageErrors` 为空。
- 证据清点：目录实际为 `after-*.png` 29 张、`before-*.png` 4 张，按 `ui-audit.spec.ts` 全部截图调用逐项核对，无缺失截图项。

## 2. 覆盖矩阵

| 页面 / 组件 / 流程 | 主题 | 视口 | 语言 | 状态 | 结果 | 证据（`artifacts/ui/2026-12-31-ui-fixes/`） |
| --- | --- | --- | --- | --- | --- | --- |
| 侧栏 · 任务列表页 | light / dark | 1280 桌面 | zh-CN | 唯一 active=审计列表；36px 行高；SVG 图标；对齐；无溢出 | 通过（19 行，active 1） | `after-desktop-1280-task-list-{light,dark}.png`、`after-desktop-1280-sidebar-task-list-{light,dark}.png`、`metrics-sidebar.json` |
| 侧栏 · 列表管理页 | light / dark | 1280 桌面 | zh-CN | 唯一 active=列表管理（`/lists`）且在首屏完整可见 | 通过（active 1；`activeVisibility.visible=true`） | `after-desktop-1280-lists-{light,dark}.png`、`metrics-sidebar.json` |
| 侧栏 · 全部任务页 | light / dark | 1280 桌面 | zh-CN | 唯一 active=全部任务（`/smart/all`） | 通过 | `after-desktop-1280-all-tasks-{light,dark}.png`、`metrics-sidebar.json` |
| 侧栏 · 设置页与页脚 | light / dark | 1280 桌面 | zh-CN | 唯一 active=设置；页脚个人中心 / 设置可见且对齐 | 通过（footer 755–884 完整可见） | `after-desktop-1280-settings-{light,dark}.png`、`after-desktop-1280-settings-footer-{light,dark}.png`、`metrics-sidebar.json` |
| 侧栏 · 断点 | light | 320 / 768 / 1024 / 1440 | zh-CN | 行高 36；页脚可见；无横向溢出 | 通过（1024/1440 行高 36，footer 可见） | `metrics-sidebar.json#collected.breakpoints` |
| 侧栏 · 长文案 | light | 1280 桌面 | en-US | 导航 / 页脚不截断、尾部对齐；超长列表名按设计省略号 | 通过（仅超长列表名 `truncated=true`） | `metrics-sidebar.json#collected.enUS` |
| 移动 · 任务列表页 | light / dark | 390 | zh-CN | 桌面入口隐藏；FAB 56×56 可见；无横向溢出 | 通过 | `after-mobile-390-task-list-{light,dark}.png`、`after-mobile-390-task-list-fab.png`、`metrics-create.json` |
| 移动抽屉 · 任务列表 / 列表管理 / 全部任务 | light / dark（任务列表），light（列表管理 / 全部任务） | 390 | zh-CN | 44px 行高；唯一 active 正确；页脚固定；无溢出 | 通过（DOM active 正确） | `after-mobile-390-drawer-task-list-{light,dark}.png`、`after-mobile-390-drawer-lists-light.png`、`metrics-sidebar.json` |
| 侧栏 · 交互与可访问性（静态） | — | — | — | 链接 / 按钮原生语义；`:focus-visible` 2px outline；图标 `aria-hidden`；active `aria-current=page` | 通过 | `components/sidebar-*.vue`、`layouts/default.vue`、`metrics-sidebar.json` |
| 桌面完整创建入口（任务列表页） | light | 1280 | zh-CN | 入口可见（`66×28`）；点击进入 `/tasks/new?list=&from=` | 通过 | `after-desktop-1280-create-entry.png`、`metrics-create.json#evidence.entry` |
| 任务创建表单与提交 | light | 1280 | zh-CN | 标题 / 备注 / 列表 / 到期 / 重要 / 标签 / 提醒全部可填并成功创建 | 通过（API 回读字段一致、提醒 1 条 anchor=due） | `after-desktop-1280-task-create-filled.png`、`after-desktop-1280-task-detail-created.png`、`after-desktop-1280-task-list-created.png`、`metrics-create.json#evidence.created` |
| 智能清单桌面创建入口 | light | 1280 | zh-CN | `/smart/all` 入口可见；带 `from=/smart/all` | 通过 | `after-desktop-1280-smart-all-create-entry.png`、`metrics-create.json#evidence.smart` |
| 快速添加（Enter） | light | 1280 | zh-CN | 添加任务行仍可用 | 通过（任务出现在列表） | `metrics-create.json#evidence.quickAdd` |
| 创建入口响应式断点 | light | 320 / 768 | zh-CN | 320 隐藏入口显示 FAB；768 显示桌面入口（`66×28`）隐藏 FAB；无溢出 | 通过（768 触摸目标见 UI-S01） | `after-tablet-768-task-list-light.png`、`metrics-sidebar.json#collected.breakpoints` |
| 设置页提示音开关 | light | 1280 | zh-CN | 开关 `aria-checked` 与持久化同步；ON / OFF 文案与状态 | 通过 | `after-desktop-1280-settings-sound-{off,on,off-again}.png`、`audio-logs.json` |
| 完成提示音播放 | light | 1280 | zh-CN | ON 播放 2 振荡器；OFF 静默 0；减少动效 ON 仍播放 2；首次手势解锁 | 通过（construct/resume `activation=true`，state `running`） | `after-desktop-1280-sound-on-completed.png`、`after-desktop-1280-sound-reduced-motion-completed.png`、`audio-logs.json`、`audio-verification.log` |
| 200% 缩放等效 640 CSS 像素视口 | light / dark | 640×450 | zh-CN | `/lists/:id`、`/lists`、`/smart/all`、`/settings` 与移动抽屉无横向溢出、唯一 active、创建入口/FAB 切换正确 | 通过（`tests/e2e/sidebar-navigation.spec.ts`「200% 缩放等效窄视口（640 CSS 像素）各页面无横向溢出且激活与创建入口正确」） | `tests/e2e/sidebar-navigation.spec.ts`、`artifacts/review-gate/2026-12-31-ui-fixes-e2e.log` |
| 控制台与运行时错误 | — | 全部 | 全部 | 无 error / pageerror | 通过（仅历史 `CaomeiSelect` warning 2 条，见 UI-W02） | `console-sidebar.txt`、`console-create.txt`、`console-sound.txt`、`metrics-sidebar.json#errors`、`metrics-create.json#errors`、`audio-logs.json#errors` |

静态审查候选扫描结论（10 域 T/S/R/D/I/M/C/A/E/V）：本轮 diff 未新增 `transition: all`、无替代的 `outline: none`、`user-scalable=no`、固定宽度导致溢出、`<div @click>` 导航或纯图标无名称按钮；侧栏图标统一由 `components/sidebar-icon.vue` 渲染并 `aria-hidden`；`layouts/default.vue:679-721` 与 `assets/styles/main.scss:1-18` 使用 `--app-sidebar-*` 变量统一桌面 / 移动密度（桌面 `36px` 行高、`14px` 字号；移动 `44px`、`15px`），无硬编码魔法值与主题色直写。列表名 / 页脚标签均具备 `min-width: 0` + `overflow: hidden` + `text-overflow: ellipsis`，实测超长列表名按设计截断且所有导航 / 页脚标签不截断。
- 候选处置：`pages/lists/[id].vue:791-800`、`components/smart-task-list-page.vue:546-558`（768 入口高 28px）登记为 UI-S01；`layouts/default.vue:543`（桌面行高回调 36px 后 `/lists` 激活行首屏完整可见）登记为 UI-W01（verified）；`components/task-detail-view.vue:633`（历史空值 option 告警）登记为 UI-W02（deferred）。排除项：`layouts/default.vue:743` `.app-main:focus` 有 `:focus-visible` 替代；`components/sidebar-lists.vue:197` 分组标题 13px 属层级标题非正文；`plugins/audio-unlock.client.ts:18-24` 首次手势无条件创建共享 AudioContext，但无音频输出且单例复用，属于后续用户开启即可播放的设计取舍；`components/sidebar-icon.vue` 无宽高属性但由 20px 容器约束，实测全部 SVG 为 20×20。

## 3. Findings

> 状态：`open` / `fixed` / `verified` / `deferred`。`verified` 附修复前后证据或全矩阵证据；blocker 不得 `deferred`。

| ID | 级别 | 域 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UI-F01 | blocker（已闭环） | C / A | `shared/utils/navigation.ts`、`components/sidebar-main-nav.vue`、`components/sidebar-lists.vue`、`layouts/default.vue` | 任务列表页仅激活自定义列表；列表管理页仅激活“列表管理”；全部任务页仅激活“全部任务”；设置页 / 个人中心仅激活对应入口 | 修复前任务列表页激活“列表管理”且 `/lists/:id` 被 `/lists` 前缀误匹配；修复后 `isMainNavActive` 精确匹配 `/lists`，`isListNavActive` 仅匹配 `/lists/:id`（含子路径）；页脚个人中心 / 设置复用 `isMainNavActive` 并补 `aria-current=page`；DOM 唯一 active 且 `aria-current=page` | before：`before-task-list.png`、`before-lists.png`；after：`after-desktop-1280-{task-list,lists,all-tasks,settings}-{light,dark}.png`；`metrics-sidebar.json#collected.desktop.*.active`（任务列表 `/lists/01a2c846-…`、列表管理 `/lists`、全部任务 `/smart/all`、设置 `/settings`） | 保持当前纯函数与单测覆盖（`tests/unit/navigation/sidebar-active.spec.ts`、`tests/e2e/sidebar-navigation.spec.ts`） | verified |
| UI-F02 | warning（已闭环） | T / S / D | `components/sidebar-icon.vue`、`components/sidebar-main-nav.vue`、`components/sidebar-lists.vue`、`layouts/default.vue`、`assets/styles/main.scss` | 侧栏图标统一线性 SVG（20×20、stroke 2px、fill none），与文本垂直居中且左对齐基准一致；行高桌面 36 / 移动 44；计数徽标 20px 高且 tabular-nums；暗色可读 | 修复前各入口混用 emoji / 字符图标（☀ ★ ◷ 👤 ≡ 等），行高与图标尺寸断点不一致；修复后 19 行全为 SVG、`centerDelta=0`、桌面行高单值 `36`、移动 `44`、对齐基准 52/58、`countsOk=true`、无横向溢出；对比度 muted 4.75 / 6.98、active 17.40 / 18.04、count 5.08 / 7.67 | before：`before-task-list.png`、`before-lists.png`、`before-settings-footer.png`；after：`after-desktop-1280-sidebar-task-list-{light,dark}.png`、`after-mobile-390-drawer-task-list-{light,dark}.png`、`after-desktop-1280-settings-footer-{light,dark}.png`、`metrics-sidebar.json` | 保持当前 token 与组件；后续新增入口复用 `SidebarIcon` | verified |
| UI-F03 | warning（已闭环） | C / R / I | `pages/lists/[id].vue`、`components/smart-task-list-page.vue` | 桌面任务列表页与智能清单页提供可见的“新建任务”完整创建入口，点击进入 `/tasks/new` 并携带 list/from；移动端保留 FAB 且隐藏桌面入口；768 显示桌面入口隐藏 FAB | 修复前桌面任务列表页与智能清单页无完整创建入口；修复后 1280 入口可见（`66×28`，文本“新建任务”），成功提交标题 / 备注 / 重要 / 到期 / 标签 / 提醒并落库，智能清单 `from=/smart/all`，Enter 快速添加仍可用；320/390 入口隐藏且 FAB `56×56` 可见、`aria-label=新建任务`；768 入口显示（`66×28`）且 FAB 隐藏 | before：`before-task-list.png`；after：`after-desktop-1280-create-entry.png`、`after-desktop-1280-task-create-filled.png`、`after-desktop-1280-task-detail-created.png`、`after-desktop-1280-task-list-created.png`、`after-desktop-1280-smart-all-create-entry.png`、`after-mobile-390-task-list-fab.png`、`after-tablet-768-task-list-light.png`、`metrics-create.json` | 保持现有入口与 FAB 分工；触摸高度建议见 UI-S01 | verified |
| UI-F04 | warning（已闭环） | M / C | `shared/audio/completion.ts`、`composables/use-completion-sound.ts`、`plugins/audio-unlock.client.ts` | 完成提示音仅在用户显式开启时播放；首次用户手势解锁共享 `AudioContext`，使后续异步完成可真实播放；关闭时静默；减少动效开启偏好时仍播放 | 修复前 reduced-motion 会静音完成音且首次手势未解锁，异步完成后可能因自动播放策略被挂起；修复后 ON 振荡器 2、OFF 0、减少动效 ON 2；首次手势 `construct` / `resume-call` / `resume-resolved` 均 `activation=true`、`state=running`；OFF 阶段无新振荡器；无 pageerror | `audio-logs.json#audioEvidence`（`on.count=2`、`off.count=0`、`reducedMotion.count=2`、`afterSwitchOn` 无振荡器）、`audio-verification.log`、`after-desktop-1280-settings-sound-{off,on,off-again}.png`、`after-desktop-1280-sound-on-completed.png`、`after-desktop-1280-sound-reduced-motion-completed.png`、`tests/e2e/completion-sound.spec.ts` | 保持当前手势解锁与门控；如后续增加音效选项，继续沿用同一共享上下文 | verified |
| UI-W01 | warning（已闭环） | S / R | `layouts/default.vue:543`（`.sidebar-scroll`）、`assets/styles/main.scss:1-18`（`--app-sidebar-item-min-height`） | 直接进入 `/lists` 或打开列表管理页移动抽屉时，当前激活的“列表管理”行应在首屏完整可见 | 桌面行高统一为 36px（与移动 44px 分离）后，`/lists` 1280×900 下 active“列表管理”行完整位于滚动区首屏内（`activeVisibility.visible=true`，top 677 / bottom 713 / scroll bottom 755）；移动抽屉可滚动到达且 DOM active 正确 | `after-desktop-1280-lists-{light,dark}.png`、`after-mobile-390-drawer-lists-light.png`、`metrics-sidebar.json#collected.desktop.*.lists.activeVisibility`、`tests/e2e/sidebar-navigation.spec.ts` | 保持桌面 36px / 移动 44px 行高 token；后续若调整密度需复核 `/lists` 首屏 active 可见性 | verified |
| UI-W02 | warning | C / A | `components/task-detail-view.vue:633`（历史代码，非本轮 diff） | 详情页“未指派”选项应真实渲染且可重新选择；控制台不应出现组件告警 | 创建流程进入任务详情时 `console-create.txt` 记录 2 次 `[CaomeiSelect] 第 1 个选项的 value 为空字符串，该选项不会渲染`；根因 `{ label: t('tasks.unassigned'), value: '' }`，创建页已使用 `__unassigned__` 哨兵而详情页未对齐 | `console-create.txt`（2 条 warning、0 error）、`components/task-detail-view.vue:633`、`components/task-create-view.vue:440`、`metrics-create.json#console` | 详情页改用非空哨兵（如 `__unassigned__`）并在提交时映射回 `null`，与创建页一致；复查创建→详情流程 console 无告警且指派后可改回未指派 | deferred（原因：历史问题、不在本轮 diff 范围，未影响本轮创建成功与数据正确性；载体：backlog 修复项；复查条件：详情页下拉含“未指派”且无 `CaomeiSelect` 告警） |
| UI-S01 | suggest | R / C | `pages/lists/[id].vue`（`.task-create-entry` 内 `CaomeiButton size="sm"`）、`components/smart-task-list-page.vue`（`.smart-pane__create`） | 768 触摸语境下主操作建议达到 44×44 触摸目标 | 768 宽度显示桌面入口但高度 `28px`（66×28）；≥24 最低目标，且 `<768` 使用 56×56 FAB；与既有审计 UI-S04（CaomeiButton md 36px 触摸密度）同源 | `metrics-sidebar.json#collected.breakpoints.768.entryRect`（height=28）、`after-tablet-768-task-list-light.png`、`metrics-create.json#evidence.mobile.fabBox`（56×56） | 若后续将 768 平板纳入触摸主操作标准，统一在 `caomei-ui` 触摸密度或项目覆盖层放大按钮命中区 | deferred（原因：组件库既有 `sm` 尺寸基线且 ≥24 最低目标；载体：`caomei-ui` 触摸密度议题 / 后续回归；复查条件：确认 768 触摸密度策略） |

## 4. 闭环记录

| Finding | 修复位置 | 复查矩阵 | before | after | 结论 |
| --- | --- | --- | --- | --- | --- |
| UI-F01 | 提交 `2dcc6bf`（侧栏激活 / 图标 / 对齐）、`e8bc0a1`（桌面完整创建入口）、`b652f60`（完成提示音）；共 17 个实现/测试文件，另有本审计摘要 | 1280×900 light/dark × 任务列表 / 列表管理 / 全部任务 / 设置；390 抽屉 | `before-task-list.png`、`before-lists.png` | `after-desktop-1280-*-{light,dark}.png`、`after-mobile-390-drawer-*.png` | verified |
| UI-F02 | 同上：`components/sidebar-icon.vue`、`assets/styles/main.scss`、侧栏组件与布局 | 1280 light/dark、390 抽屉、320/768/1024/1440、en-US | `before-task-list.png`、`before-lists.png`、`before-settings-footer.png` | `metrics-sidebar.json` 全矩阵 + 截图 | verified |
| UI-F03 | 同上：`pages/lists/[id].vue`、`components/smart-task-list-page.vue`、`layouts/default.vue` | 1280 完整创建 / 智能清单 / 快速添加；390 FAB；320/768 断点 | `before-task-list.png`（无桌面入口） | `after-desktop-1280-create-entry.png` 等 + `metrics-create.json` | verified |
| UI-F04 | 同上：`shared/audio/completion.ts`、`composables/use-completion-sound.ts`、`plugins/audio-unlock.client.ts` | 1280 设置页开关 × ON/OFF/减少动效 | 旧行为：reduced-motion 静音、未手势解锁（`shared/audio/completion.ts` diff） | `audio-logs.json`、`audio-verification.log` | verified |

## 5. 未覆盖边界与残余风险

- 未覆盖边界：仅 Chromium headless（Playwright），未覆盖 Firefox / WebKit；未做 1920 宽屏与原生浏览器缩放菜单；已用 640×450 CSS 像素视口等效 200% 缩放复测 `/lists/:id`、`/lists`、`/smart/all`、`/settings` 与移动抽屉（无横向溢出、唯一 active、创建入口/FAB 切换通过）；未做真机 iOS / Android 安全区与触屏手势；移动抽屉仅对任务列表做了 light/dark 双主题，列表管理 / 全部任务抽屉仅 light；列表管理页与全部任务页桌面侧栏度量来自任务列表 / 设置页同构采集（`desktop.lists` 仅记录 active 链接，未单独采集 metrics）；`en-US` 仅覆盖设置页侧栏，未覆盖创建表单与移动抽屉；未做屏幕阅读器实际朗读与键盘 Tab 全链路录制（仅静态核对原生语义、`:focus-visible`、`aria-hidden`、`aria-current`）。
- 残余风险：`ui-audit.spec.ts` 中 `assertSidebarQuality` 对行高、图标、对齐、计数与溢出采用 `expect.soft`，若断言失败不会立即中断用例；本次已用独立 Node 脚本复核 `metrics-sidebar.json` 中全部软断言字段（行高 `[36]` / `[44]`、`strokeWidth=2px`、`fill=none`、`centerDelta=0`、`countsOk=true`、`overflowX=0`）均为期望值，且 `errors=[]`。
- 历史问题（非本轮引入，登记 follow-up）：`components/task-detail-view.vue:633` 的空字符串 option 触发 `CaomeiSelect` 告警（UI-W02）；768 桌面入口 28px 触摸高度与既有 UI-S04 同类（UI-S01）。
- 证据数量：目录实际 29 张 `after-*.png` + 4 张 `before-*.png`；已按 `ui-audit.spec.ts` 全部 `page.screenshot` 调用逐项核对，无流程缺图。
- 未新增组件库候选：本轮为应用层 token / 组件替换与入口补齐，未出现需上游处理的组件契约缺口；`CaomeiSelect` 空值告警已由创建页哨兵写法规避，按 UI-W02 在应用侧修复即可。

## 6. 证据路径

- 审计摘要（本文件）：`docs/audits/2026-12-31-ui-sidebar-create-sound.md`
- 原始产物目录：`artifacts/ui/2026-12-31-ui-fixes/`
- 截图 after（29 张）：`artifacts/ui/2026-12-31-ui-fixes/after-*.png`（桌面 1280 light/dark：任务列表、侧栏、列表管理、全部任务、设置、设置页脚、声音开关 ON/OFF/off-again、创建入口、填写表单、详情、创建后列表、智能清单入口、完成音播放 / 减少动效；移动 390：任务列表 light/dark、FAB、抽屉任务列表 light/dark、抽屉列表管理 light；平板 768：任务列表 light）
- 截图 before（4 张，来自 `artifacts/ui/2026-12-31-sidebar-active/`）：`artifacts/ui/2026-12-31-ui-fixes/before-{task-list,lists,all-tasks,settings-footer}.png`
- 计算样式与 DOM 度量：`artifacts/ui/2026-12-31-ui-fixes/metrics-sidebar.json`（`collected.desktop` / `collected.mobile` / `collected.breakpoints` / `collected.enUS`）、`artifacts/ui/2026-12-31-ui-fixes/metrics-create.json`
- 音频证据：`artifacts/ui/2026-12-31-ui-fixes/audio-logs.json`、`artifacts/ui/2026-12-31-ui-fixes/audio-verification.log`
- 控制台：`artifacts/ui/2026-12-31-ui-fixes/console-sidebar.txt`、`console-create.txt`、`console-sound.txt`
- 审计脚本与配置：`artifacts/ui/2026-12-31-ui-fixes/ui-audit.spec.ts`、`artifacts/ui/2026-12-31-ui-fixes/playwright.audit.config.ts`
- 质量门与 E2E：`artifacts/review-gate/2026-12-31-ui-fixes-check.log`（`pnpm check` exit 0）、`artifacts/review-gate/2026-12-31-ui-fixes-e2e.log`（定向 Chromium E2E 7 passed：sidebar-navigation 3 + task-create-desktop 1 + completion-sound 2 + setup）、`artifacts/review-gate/2026-12-31-ui-fixes-regression-e2e.log`（sidebar-layout / quick-add / task-create-return / preferences 13 passed）、`artifacts/review-gate/2026-12-31-ui-audit-run.log`（ui-audit 4 passed）
- 单测 / E2E 源码：`tests/unit/navigation/sidebar-active.spec.ts`、`tests/unit/audio/completion.spec.ts`、`tests/e2e/sidebar-navigation.spec.ts`、`tests/e2e/task-create-desktop.spec.ts`、`tests/e2e/completion-sound.spec.ts`
