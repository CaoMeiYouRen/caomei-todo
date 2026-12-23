# 任务完整创建页与来源感知返回 UI 审计摘要

> 日期：2026-12-23 │ 范围：列表 / 智能清单 FAB 完整创建入口、`/tasks/new` 创建页、`/tasks/[id]` 返回控件（320 / 360 / 390 / 768 / 1024 / 1440 / 1920 与 1440@200% 等效视口 × light/dark × zh-CN/en-US）
> 审计依据：[审计规范 §2](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**（无 blocker；1 条既有 warning `deferred`，已登记原因、载体与复查条件；未修改 `caomei-ui`）。
- audit-depth：`standard`。本轮覆盖新增完整创建页、列表页 FAB、详情返回按钮、亮暗主题、中文 / 英文长文案、8 档视口（含 200% 缩放等效视口）、填写态长文本、键盘焦点、空值校验与来源返回；矩阵与证据见 §2 / §6。
- 实现要点：FAB 由聚焦顶部快捷输入改为进入 `/tasks/new?from=...`；返回控件按 `from` 与 `window.history.state.back` 判断 `back()` 或 `replace()`，深链 / 刷新回退 `/lists`；列表 `tag`、搜索 `q` / `includeCompleted`、日历 `date` / `view` 均保留在 URL；来源路径规范化拒绝外链、协议相对、点段归一化后的 `//...`、任务内部与认证 / 离线页。
- 实现阶段自检修正：补全 `tasks.newTask` / `tasks.back` 等 i18n 键与失败分支中英文文案；创建页「指派给」选项改用非空哨兵 `__unassigned__`，避免 `CaomeiSelect` 丢弃空值选项；移动端返回按钮、主操作按钮 44px、自定义输入框与日期快捷按钮 44px、`CaomeiInput` 内层 ≥44px；创建成功后的刷新 / 导航失败不误回滚已创建任务。
- 行为与回归证据：`tests/e2e/task-create-return.spec.ts` 3 个场景 + auth setup 全通过（列表 FAB 完整创建并保存全部字段、快捷添加保持原行为与取消不保存、搜索含 `includeCompleted` / 我的一天 / 重要 / 日历 / 深链及恶意 `from` 返回来源或回退列表）；`tests/unit/navigation/return.spec.ts` 与全量单测通过。

## 2. audit-depth 与覆盖矩阵

- 矩阵：8 档视口（320×700、360×800、390×844、768×1024、1024×768、1440×900、1920×1080、720×450=1440×900@200% 等效 CSS 视口）× 2 主题（light / dark）× 2 语言（zh-CN / en-US）= 32 格。
- 每格覆盖：来源列表页（`?tag=` 保留与 FAB 显示）、完整创建页默认态与填写长标题 / 备注 / 步骤 / 新标签 / 重要度后的状态、返回按钮键盘焦点与轮廓、返回列表来源一致性、任务详情路由页（带 `from`）布局与返回来源一致性。
- 交互补充：FAB 进入创建页、取消 / 返回、字段保存（步骤 / 标签 / 提醒 / 指派 / 重复 / 我的一天 / 重要度）、搜索 `q` 与 `includeCompleted`、浏览器 back、日历 `date` / `view` 保留、深链无 `from` 与恶意 `from` 回退 `/lists`，由 `tests/e2e/task-create-return.spec.ts` 在隔离 SQLite + Chromium 中覆盖。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 移动 320 / 360 / 390 / 720（200% 等效） | light / dark × zh-CN / en-US：FAB 56×56、长文案换行、按钮 ≥44px、无横向溢出 | `list-{320,360,390,720}-*.png`、`create-*-{320,360,390,720}.png`、`create-filled-*-{320,360,390,720}.png`、`detail-*-{320,360,390,720}.png`、`metrics.json` |
| 平板 / 桌面 768 / 1024 / 1440 / 1920 | light / dark × zh-CN / en-US：创建页与详情路由、FAB 按既有断点隐藏、返回按钮 44px | `list-*-{768,1024,1440,1920}-*.png`、`create-*-{768,1024,1440,1920}.png`、`create-filled-*-{768,1024,1440,1920}.png`、`detail-*-{768,1024,1440,1920}.png`、`metrics.json` |
| 主题 | `data-theme` 32/32 与配置一致；卡片 / 按钮 / 边框取语义 token | `metrics.json` `cells[].create.metrics.styles` |
| 键盘焦点 | 32/32 键盘 Tab 到达返回按钮，`:focus-visible=true`，`outline: 2px solid` 主色 | `create-focus-${label}.png`、`metrics.json` `create.focus` |
| 返回来源 | 32/32 创建页与详情页返回后路径 / `tag` 与来源一致（共 64 次断言） | `metrics.json` `cells[].create.returned` / `cells[].detail.returned` |
| 控制台与网络 | 32/32 console error 0、pageerror 0、HTTP ≥400 0、请求失败 0 | `metrics.json` `cells[].console` |
| 溢出 | 32/32 列表 / 创建页 / 表单 / 头部 / 详情页横向溢出均为 0 | `metrics.json` |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `components/task-detail-view.vue` `assigneeOptions` 首个选项 `value: ''` | `CaomeiSelect` 无控制台契约告警，且「未指派」可选项可见、可选择以清除指派 | 详情页渲染时输出 `[CaomeiSelect] 第 1 个选项的 value 为空字符串，该选项不会渲染` 警告；「未指派」选项被组件过滤（既有行为，本次未改该文件） | `metrics.json` 各格 `console.warnings`（无 error）；`components/task-detail-view.vue:632` | 详情页改用与创建页相同的非空哨兵值，并在 `changeAssignee` 映射回 `null`；补对应交互断言 | deferred（非本次改动引入；载体：后续单独修复或跟进任务；复查条件：修改详情指派控件时验证警告归零与可清除指派） |

说明：创建页自身的空值选项问题已在实现阶段改用 `__unassigned__` 修复，最终 32 格创建页无 `CaomeiSelect` 警告；上表仅记录详情页既有告警。

## 4. 关键实测值

- 布局：32 格 `pageOverflow=0`、`formOverflow=0`、`headerOverflow=0`、`detailOverflow=0`；覆盖最窄 320 与最宽 1920，以及 1440×900@200% 等效 720×450 CSS 视口；英文长文案 390 暗色创建页高度 1808.7px、中文 390 暗色 1688.4px，320 与 720 均无横向滚动。
- FAB：宽度 ≤767（320 / 360 / 390 / 720）为 56×56，`display: flex`，`aria-label` 中文「新建任务」/ 英文「New task」；768 / 1024 / 1440 / 1920 按既有 `@media (width <= 767px)` 隐藏。
- 返回按钮：320 / 360 / 390 / 720 中文 61.7×44、英文 67.7×44，`aria-label`「返回 / Back」，颜色 light `rgb(104, 111, 120)` / dark `rgb(161, 161, 170)`；桌面最小高度同为 44px。
- 主操作：移动端「保存任务 / Save task」90×44 / 104×44，light 主色背景 `rgb(193, 18, 31)` + 白字，dark `rgb(239, 122, 122)` + `rgb(24, 24, 27)`；卡片 light 背景 `rgb(255, 255, 255)` / dark `rgb(11, 11, 13)`，卡片边框移动 light `rgb(26, 26, 26)` / dark `rgb(245, 245, 245)`，桌面 ≥768 light `rgb(229, 231, 235)` / dark `rgb(42, 42, 46)`。
- 焦点：32 格键盘 Tab 到返回按钮时 `:focus-visible=true`，`outline: 2px solid`，light `rgb(193, 18, 31)`、dark `rgb(239, 122, 122)`。
- 输入与触摸：移动端自定义输入框、内联步骤 / 标签输入、星标 44×44；`CaomeiInput` 内层提升至 44px；`link-action` 44×44。组件库内部仍有 switch / checkbox 18–22px（带 `caomei-hit-target` 扩展类）与 `CaomeiInputNumber` 步进按钮 44×42（≥24 下限，不阻断）。
- 主题：32/32 `document.documentElement.dataset.theme` 与各格期望一致，列表 / 创建 / 详情三个页面均一致。

## 5. 未覆盖边界与残余风险

- 未覆盖边界：仅 Chromium；未在 Firefox / Safari、iOS / Android 真机、软键盘与真实手势下验证；200% 缩放以等效 CSS 视口 720×450 模拟，未使用浏览器 UI 缩放菜单或 CDP 页面缩放因子；其余站点页面未逐页截图（本轮仅覆盖改动影响面）。
- 残余风险：详情页既有 `CaomeiSelect` 空值选项 warning 仍存在（见 W1），但无控制台 error；`CaomeiInputNumber` 步进按钮移动端实测高度 42px 属组件库默认值，如后续要求所有表单控件严格 44px，需上游 `caomei-ui` 或项目覆盖层统一处理；未做真机触屏与软键盘弹出后的可视区域验证。
- 记录方式：`artifacts/ui-audit/` 为 gitignored 原始证据；本摘要纳入版本控制。

## 6. 证据路径

- 原始证据：`artifacts/ui-audit/2026-12-23-task-create-return/`（`metrics.json`；`list-*.png`、`create-*.png`、`create-filled-*.png`、`create-focus-*.png`、`detail-*.png` 共 160 张截图，覆盖 32 格）。
- 代码与测试：`shared/navigation/return.ts`、`composables/use-task-navigation.ts`、`components/task-create-view.vue`、`pages/tasks/new.vue`、`pages/lists/[id].vue`、`components/smart-task-list-page.vue`、`pages/search.vue`、`components/calendar-view.vue`、`pages/tasks/[id].vue`、`tests/unit/navigation/return.spec.ts`、`tests/e2e/task-create-return.spec.ts`。
- 审计与复现：本文；隔离预览服务使用临时 SQLite 与独立 `artifacts/ui-audit/2026-12-23-task-create-return/` 输出，不纳入版本控制。
