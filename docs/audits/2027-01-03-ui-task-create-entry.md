# 新建任务入口 UI 审计摘要

> 日期：2027-01-03 │ 范围：列表页与智能清单页顶部「新建任务」按钮移除、桌面端添加入口行内圆形加号、移动端 FAB 保留、快捷添加与完整新建表单区分
> 审计依据：[审计规范 §2](../standards/audit.md)、[.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)、全局 `ui-validator`（静态 + 视觉矩阵）
> 证据：`artifacts/ui/2027-01-03-task-create-entry/`（gitignored；真实 Chromium 审计产物，19 张 after 截图 + 2 张 before 对照 + `metrics.json`）

## 1. 结论

- 结论：**Pass**（0 个 open blocker；本轮 2 项 UI 问题均已 `verified`；历史 `UI-S01`（768 旧文字入口 66×28）随旧入口移除关闭）。
- audit-depth：`deep`。改动集中在 `components/add-task-row.vue`、`components/smart-task-list-page.vue`、`pages/lists/[id].vue` 与列表 / 智能清单 i18n；真实浏览器覆盖 320 / 390 / 768 / 1280、light / dark、zh-CN / en-US、列表 / 我的一天 / 全部任务，补充 1024 / 1440 / 1920 与 200% 等效 640 视口视觉 / E2E 回归，并验证鼠标、键盘（焦点轮廓 + Enter / Space）、完整创建与快捷添加路径。
- 实现要点：
  - 移除 `pages/lists/[id].vue` 的 `.task-create-entry` 与 `components/smart-task-list-page.vue` 的 `.smart-pane__create` 顶部红色 `CaomeiButton` 文字按钮；列表页与智能清单页不再渲染顶部红色「新建任务」。
  - `AddTaskRow` 左侧 `＋` 由装饰字符改为圆形图标按钮（`aria-label` / `title` =「新建任务（完整表单）」/ `New task (full form)`），点击 emit `create`，由父页复用既有 `openCreateTask` 打开 `/tasks/new` 并携带 `list` / `from` / 我的一天 / 重要 / 到期默认值；桌面与 768 平板显示（36 / 44px），≤767 移动端隐藏，完整创建由既有 56px FAB 承担，避免双圆形加号重复。
  - 快捷添加输入框保持回车快捷创建；`aria-label` 改为「快捷添加任务标题」/ `Quick-add task title`，默认与智能清单占位明确写「快捷添加任务，回车保存」或「快捷添加到我的一天，回车保存」，完整表单页仍为「新建任务 / 标题」；FAB 与行内加号图标前景改用 `--caomei-color-primary-foreground` 保证对比度。
- 自动化证据：`tests/e2e/task-create-desktop.spec.ts` 覆盖桌面列表 / 全部任务 / 我的一天完整入口与移动 FAB；`quick-add`、`task-create-return`、`sidebar-navigation`、`shortcuts` 等定向 E2E 11 passed；`tests/visual` 5 passed（12 张 shell 基线更新）；`pnpm check` 全量门禁见 §6。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`deep`。UI 入口结构调整涉及桌面 / 移动响应式、light / dark 主题、zh-CN / en-US 文案、无障碍名称与键盘焦点、视觉基线；覆盖 320 / 390 / 768 / 1280 实测矩阵与 1024 / 1440 / 1920 / 200% 等效视口回归，并核对列表工具栏对齐与历史审计关联项。
- 覆盖矩阵：

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 桌面 1280 · light / dark · zh-CN | 列表页、我的一天、全部任务：无 `.task-create-entry` / `.smart-pane__create` / 顶部红色文字按钮；行内圆形加号 36×36；FAB 隐藏；快捷输入占位 / 可访问名；无横向溢出、无按钮截断 | `after-desktop-1280-{list,my-day,all}-{light,dark}.png`、`metrics.json` |
| 平板 768 · light · zh-CN | 列表页、我的一天：行内圆形加号 44×44（触摸目标达标）；FAB 隐藏；无溢出 | `after-tablet-768-{list,my-day}-light.png`、`metrics.json` |
| 移动 390 · light / dark · zh-CN | 列表页、我的一天：行内加号隐藏、仅保留 56×56 FAB（`aria-label="新建任务"`）；快捷添加行保留；无溢出 | `after-mobile-390-{list,my-day}-{light,dark}.png`、`metrics.json` |
| 窄屏 320 · light · zh-CN | 我的一天：无横向溢出、无截断、FAB 56×56 不越界 | `after-mobile-320-my-day-light.png`、`metrics.json` |
| 1024 / 1440 / 1920 + 200% 等效 640 | 主题基线全量通过（12 张 `shell-*` 更新仅入口区域变化）；200% 等效 640 视口列表页无横向溢出、旧文字入口计数 0、FAB 可见（`sidebar-navigation` 定向 E2E） | `tests/visual/__screenshots__/shell-*.png`、`tests/e2e/sidebar-navigation.spec.ts`、`artifacts/review-gate/2027-01-03-task-create-entry-visual.log` |
| en-US · 1280 desktop / 390 mobile · dark | 我的一天：`Quick-add task title` / `Quick add to My Day, Enter to save` / `New task (full form)`；无溢出、无截断 | `after-desktop-1280-en-US-my-day-dark.png`、`after-mobile-390-en-US-my-day-dark.png`、`metrics.json` |
| 交互完整创建 | 我的一天行内圆形加号键盘聚焦（`:focus-visible`、2px solid 轮廓）后回车进入 `/tasks/new?from=/smart/my-day&myDayOn=…`；全部任务页 Space 激活；完整字段（标题 / 所属列表 / 到期 / 开始 / 重复 / 步骤 / 标签 / 指派 / 提醒）可见；提交完整字段后保存进入详情并落库由定向 E2E 覆盖 | `after-desktop-1280-my-day-plus-focus.png`、`after-desktop-1280-my-day-create-form.png`、`metrics.json`、`tests/e2e/task-create-desktop.spec.ts` |
| 交互快捷添加 | 我的一天快捷输入回车留在 `/smart/my-day` 并直接落库；移动 FAB 打开完整创建页 | `after-desktop-1280-my-day-quick-add.png`、`after-mobile-390-my-day-create-form.png`、`metrics.json` |
| 视觉基线 | `pnpm test:visual:update` 后 `pnpm test:visual` 5 passed；12 张 `shell-*` 基线更新（仅 `/` 我的一天入口变化），其余组件 / 管理页 / 日历基线无变化 | `tests/visual/__screenshots__/shell-*.png`、`artifacts/review-gate/2027-01-03-task-create-entry-visual.log` |
| 键盘与无障碍 | 圆形加号为原生 `button type="button"`，具可访问名与 `title`；输入框 `aria-label` 明确快捷添加；从快捷输入 Shift+Tab 到加号后 `:focus-visible=true`、`outlineWidth=2px`、`outlineStyle=solid`，Enter / Space 均可激活；`Alt+N` 仍聚焦快捷输入（`shortcuts` 定向 E2E 通过） | `after-desktop-1280-my-day-plus-focus.png`、`metrics.json#plusFocus`、`tests/e2e/task-create-desktop.spec.ts`、`tests/e2e/shortcuts.spec.ts` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| UI-F01 | `pages/lists/[id].vue` `.task-create-entry`、`components/smart-task-list-page.vue` `.smart-pane__create` | 列表 / 智能清单顶部不再出现违和的红色「新建任务」文字按钮；桌面端有清晰且与移动端一致的完整创建入口 | 移除两处桌面 `CaomeiButton variant="primary"` 顶部入口及样式；桌面 / 768 由添加入口行内圆形加号进入 `/tasks/new`，移动端保留 56 FAB；1280 / 768 / 390 / 320 均无顶部红色文字按钮 | before：`before-desktop-1280-list-red-button.png`、`before-desktop-1280-smart-all-red-button.png`；after：`after-desktop-1280-{list,my-day,all}-{light,dark}.png`、`after-tablet-768-{list,my-day}-light.png`、`metrics.json`（`taskCreateEntryCount=0`、`smartPaneCreateCount=0`、`redCreateButtonCount=0`） | 已移除顶部红色按钮，完整创建统一由行内圆形加号 / 移动 FAB 承担 | verified |
| UI-F02 | `components/add-task-row.vue`、`i18n/locales/{zh-CN,en-US}.json` | 点击新建入口进入完整字段表单；输入框回车仅作快捷添加，并与完整流程在可访问名、占位与视觉上清晰区分 | 行内 `＋` 改为圆形原生按钮，`aria-label` / `title` 为「新建任务（完整表单）」，emit `create` 调用父页 `openCreateTask` 携带 `from` / `list` / `myDayOn` 等；快捷输入 `aria-label` 为「快捷添加任务标题」、占位「快捷添加任务，回车保存」/「Quick add a task, press Enter to save」；图标前景使用 `--caomei-color-primary-foreground`；移动端隐藏行内加号避免与 FAB 重复；键盘焦点轮廓 2px solid 可见，Enter / Space 可激活 | `after-desktop-1280-my-day-plus-focus.png`、`after-desktop-1280-my-day-create-form.png`、`after-desktop-1280-my-day-quick-add.png`、`after-mobile-390-my-day-create-form.png`、`metrics.json`（`inlineCreate` 36×36 / 44×44 / 移动隐藏，`fab` 56×56、`plusFocus`）、`tests/e2e/task-create-desktop.spec.ts`、`tests/e2e/quick-add.spec.ts` | 已实现并补充 E2E / 视觉基线 | verified |

## 4. 关键实测值

- 桌面 1280：列表页行内圆形加号 `36×36`（x=293, y=140），我的一天 / 全部任务 `36×36`（x=321, y=96）；FAB `display:none`（0×0）；`overflowX=0`、`clipped=[]`。
- 平板 768：行内圆形加号 `44×44`（x=21, y=110 / 66）；FAB 隐藏；`overflowX=0`。
- 移动 390：行内加号隐藏；FAB `56×56`（x=318, y=716）；`overflowX=0`、`clipped=[]`。
- 移动 320：我的一天 FAB `56×56`（x=248, y=572）；`overflowX=0`。
- en-US 1280 dark：`overflowX=0`、`clipped=[]`；可访问名 `Quick-add task title` / `New task (full form)`；移动 390 dark `overflowX=0`、`clipped=[]`。
- 键盘：Shift+Tab 聚焦圆形加号后 `focusVisible=true`、`outlineWidth=2px`、`outlineStyle=solid`、`outlineColor=rgb(239, 122, 122)`；Enter（我的一天）与 Space（全部任务）均打开 `/tasks/new`。
- 列表工具栏：移除旧入口后由 `.list-toolbar__action-start` 在 ≥768 保持「共享 / 复制列表 / 选择」右对齐，桌面截图与旧布局一致。
- 交互：我的一天行内加号跳转 `/tasks/new`，`from=/smart/my-day`、`myDayOn` 为当日 `YYYY-MM-DD`；完整字段可见；快捷添加回车后 URL 保持 `/smart/my-day` 且任务落库。
- 页面错误 / console error：`errors=[]`（`metrics.json`）。

## 5. 未覆盖边界与残余风险

- 未覆盖边界：仅 Chromium headless（Playwright）主验证，未覆盖 Firefox / WebKit / mobile-chromium 全量 E2E、真机 iOS / Android 安全区与屏幕阅读器朗读；`pnpm check` 与 push 后 GitHub Actions 矩阵会继续覆盖其余浏览器与集成路径。
- 1024 / 1440 / 1920 由视觉基线与 200% 等效 640 E2E 覆盖（非逐页截图列表页行内加号位置）；`data-density="touch"` 属性未显式切换复测，触摸目标按 768（44×44）与移动 390 / 320（FAB 56×56）实测。
- 移动端行内加号按设计隐藏，完整创建仅由 FAB 触发；若未来出现 FAB 被遮挡的移动页面（如抽屉内），需复用 `openCreateTask` 另加入口，不在本轮范围。
- 残余风险：低。仅保留 `AddTaskRow` 在无父事件监听时不展示完整创建入口的组件默认行为（当前列表页与智能清单页均已绑定 `@create`）。

## 6. 证据路径

- UI 审计证据（gitignored）：`artifacts/ui/2027-01-03-task-create-entry/`
  - 截图：`before-desktop-1280-{list,smart-all}-red-button.png`、`after-desktop-1280-{list,my-day,all}-{light,dark}.png`、`after-desktop-1280-my-day-plus-focus.png`、`after-desktop-1280-my-day-create-form.png`、`after-desktop-1280-my-day-quick-add.png`、`after-desktop-1280-en-US-my-day-dark.png`、`after-tablet-768-{list,my-day}-light.png`、`after-mobile-390-{list,my-day}-{light,dark}.png`、`after-mobile-320-my-day-light.png`、`after-mobile-390-my-day-create-form.png`、`after-mobile-390-en-US-my-day-dark.png`
  - 度量与日志：`metrics.json`（含各场景 `overflowX` / `clipped` / 入口盒模型 / 占位与可访问名 / `plusFocus` / `errors`）
  - 审计脚本：`playwright.audit.config.ts`、`ui-audit.spec.ts`（运行：`pnpm exec playwright test --config artifacts/ui/2027-01-03-task-create-entry/playwright.audit.config.ts`，2 passed）
- 质量门与回归：
  - `pnpm i18n:check`、`pnpm lint:check`、`pnpm lint:css:check`、`pnpm typecheck` 通过（ESLint 0 error，2 个既有 warning 位于 `tests/unit/scripts/user-maintenance.spec.ts`）
  - 定向 E2E：`task-create-desktop`、`task-create-return`、`quick-add`、`sidebar-navigation`、`shortcuts` 共 11 passed（`artifacts/review-gate/2027-01-03-task-create-entry-e2e.log`）；补充标签 / 长文案 / 快捷键 / 离线 / 偏好 / 同步 / hydration 回归 14 passed（`artifacts/review-gate/2027-01-03-task-create-entry-e2e-extra.log`）
  - 视觉基线：`pnpm test:visual:update` 后 `pnpm test:visual` 5 passed（`artifacts/review-gate/2027-01-03-task-create-entry-visual.log`）；`tests/visual/__screenshots__/shell-*.png` 12 张更新
  - 全量门禁：`pnpm check`（记录于 `artifacts/review-gate/2027-01-03-task-create-entry-check.log`）
- Review Gate：`artifacts/review-gate/2027-01-03-task-create-entry.md`（独立 code-reviewer，Round 1 Reject → 修复后 Round 2 Pass，Pass 后提交）。
