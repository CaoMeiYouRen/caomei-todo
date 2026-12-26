# caomei-ui 1.9.1 升级视觉回归

> 日期：2026-12-26 │ 范围：`caomei-ui` `^1.8.0 → ^1.9.1` 后的消费方可见变化、适用适配项与视觉基线
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**。
- `pnpm add -w caomei-ui@^1.9.1` 成功，`caomei-ui@1.9.1` 已安装；`package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml` 同步。锁文件同步 `caomei-ui` 自带的 `@tanstack/vue-table` / `@tanstack/table-core` `9.3.1 → 9.3.4`，无其它依赖变化。
- 1.9.0 与 1.9.1 无破坏性 API；逐项复核后无应用层代码适配项：无 `CaomeiMultiSelect` / `CaomeiFormItem` / `CaomeiAutoComplete` / `CaomeiDataTable` / `CaomeiRating` / 全屏 Dialog 用法；`components/task-detail-view.vue` 的 `--caomei-select-max-width: none` 是单个 `Select` 的宽度覆盖，不是 1.8.0 双变量临时写法，保留有效。
- 1.9.1 将 `engines.node` 收紧为 `^22.13.0 || >=24`；项目 `package.json`、README（徽章与正文）、CONTRIBUTING 与部署文档同步该要求，当前 `.nvmrc` / 运行环境为 Node `v26.13.1`，满足约束。
- `pnpm check` 通过（含 lint / CSS / Markdown / 类型检查 / 单测 / 构建 / 冒烟 / 集成）；`pnpm test:visual` 5 passed，完整视觉基线无需重采；定向 Chromium E2E 15 passed（含 setup）。
- 同步架构、决策事实修正 #39、路线图、caomei-ui 评估、README、CONTRIBUTING、部署文档与 Backlog B10 口径；`AGENTS.md` 未改动。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`。升级涉及全局组件库与全局视觉基线，但上游无破坏性 API、无应用层代码改动；按 1.9.0 升级指南与 1.9.1 发布说明逐项核对影响面，并跑完整视觉基线与关键交互回归。
- 主题：light / dark；语言：zh-CN / en-US（依赖既有 E2E）；视口：320 / 390 / 768 / 1024 / 1440 / 1920（视觉基线）+ 定向 E2E 桌面 / 移动。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 依赖与供应链 | `caomei-ui@1.9.1` 安装、锁文件差异、Node engines、npmjs registry 安全审计 | `artifacts/ui-review/2026-12-26-caomei-ui-1.9.1/verification.txt`、`git diff package.json pnpm-workspace.yaml pnpm-lock.yaml` |
| 完整质量门 | lint / CSS / Markdown / 类型检查 / 单测 / 构建 / 冒烟 / 集成 / 文档与规划门禁 | `pnpm check` 通过（`verification.txt`） |
| 完整视觉基线 | 320 / 390 / 768 / 1024 / 1440 / 1920，亮/暗，全量截图对比 | `pnpm test:visual` 5 passed，`tests/visual/__screenshots__/` 无变更 |
| Dialog / 浮层堆栈 | 智能清单抽屉内删除弹窗、移动导航抽屉内新建列表弹窗 | `tests/e2e/overlay-stack.spec.ts` Chromium 2 passed |
| 任务详情快捷区 / Select 宽度 | 窄 / 宽容器布局、重复下拉宽度 | `tests/e2e/task-detail-layout.spec.ts` Chromium passed |
| 键盘主路径与减少动效 / 200% 缩放 | Button reduced-motion 加载指示、焦点与缩放 | `tests/e2e/a11y.spec.ts` Chromium 2 passed |
| 关键 CRUD / 复用组件 | 列表、任务、重复任务、提醒、设置主题、移动壳、en-US 长文案 | `lists` / `tasks` / `recurrence` / `reminders` / `settings` / `mobile-shell` / `en-us-long-copy` Chromium 8 passed |
| 未使用 API 静态核对 | `MultiSelect` / `FormItem` / `AutoComplete` / `DataTable` / `Rating` / `registerLocale` / `--caomei-z-global` / 全屏 Dialog | 源码检索无应用内调用；依赖默认行为不变 |
| 文档同步 | 架构、决策、路线图、caomei-ui 评估、README、CONTRIBUTING、部署文档、Backlog | 本审计与相关文档 diff |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml` | 仅升级 `caomei-ui` 到 `1.9.1`，保留 `^` 范围风格；不升级无关依赖 | `caomei-ui` `^1.8.0 → ^1.9.1`；`minimumReleaseAgeExclude` 窗口改为 `caomei-ui@1.9.1`；锁文件仅 `caomei-ui 1.8.0 → 1.9.1` 与其传递依赖 `@tanstack/vue-table` / `table-core` `9.3.1 → 9.3.4` | `git diff package.json pnpm-workspace.yaml pnpm-lock.yaml`、`verification.txt` | 已按最小改动升级；无需回退 | fixed / verified |
| F2 | `components/task-detail-view.vue` `.quick-repeat { --caomei-select-max-width: none; }` | 复核 1.9.0「MultiSelect 宽度上限修复」后决定保留或移除 workaround | 本仓无 `CaomeiMultiSelect` 与 `--caomei-multi-select-max-width` 覆盖；该 token 作用于内部单个 `Select`（`.caomei-select__field { max-width: var(--caomei-select-max-width) }`），1.9.1 下仍生效；`task-detail-layout` E2E 断言宽 / 窄容器几何通过 | 源码检索、`tests/e2e/task-detail-layout.spec.ts`、`verification.txt` | 保留该覆盖并记录依据，不做无关清理 | verified |
| F3 | `CaomeiDialog` 头部 DOM 变化（`.caomei-dialog__actions`）与其它 1.9.x 新增能力 | 不出现直接子选择器失效或默认外观变化 | 本仓无 `.caomei-dialog__header > ...` 样式；测试仅依赖 `.caomei-dialog__content` / `.caomei-dialog__overlay` / `role="dialog"`；`overlay-stack`、`a11y`、`lists`、`settings` 等 Dialogue 交互通过；无非默认 `maximizable` / `required` 传参 | 源码检索、Chromium E2E 结果、`verification.txt` | 无需代码适配 | verified |
| F4 | `tests/visual/__screenshots__/` 完整视觉基线 | 1.9.x 视觉基线不漂移 | `pnpm test:visual` 5 passed（4.0m），无截图文件变更 | `verification.txt`、`git status` 确认 `tests/visual/__screenshots__/` 无修改 | 不重采基线 | verified |
| F5 | `package.json` `engines.node`、`README.md`（徽章与环境要求）、`CONTRIBUTING.md`、`docs/guides/deployment.md` | 与 `caomei-ui@1.9.1` 的 `^22.13.0 \|\| >=24` 要求对齐，避免 Node 22.0–22.12 / 23 不受支持却未声明 | 原 `engines.node` 为 `>=22`，README 徽章 / 正文、CONTRIBUTING / 部署文档写 `>=22`；已全部更新为 `^22.13.0 \|\| >=24`（推荐 24 LTS），当前环境 `v26.13.1` 满足 | `git diff package.json README.md CONTRIBUTING.md docs/guides/deployment.md`、`node -v` | 同步声明与文档；不改运行时代码 | fixed / verified |
| F6 | `docs/plan/backlog.md` B10 与设计文档全屏 Dialog 口径 | 1.9.0 起全屏 Dialog 已可由 `Dialog maximizable` 提供，不再是"使用方职责" | 已更新 B10 触发依据与架构 / 评估文档；当前应用无全屏场景，仍保留 Backlog 不主动实现 | `git diff docs/plan/backlog.md docs/design/02-architecture.md docs/design/06-caomei-ui-reevaluation.md` | 文档事实同步，功能保持未授权状态 | fixed / verified |

## 4. 关键实测值

- 安装结果：`caomei-ui@1.9.1`，`engines.node = ^22.13.0 || >=24`，`peerDependencies` 不变（`@nuxt/kit` / `echarts` / `md-editor-v3` / `vue` / `vue-echarts`）。
- 锁文件：`pnpm-lock.yaml` 仅 `caomei-ui` 与其传递依赖 `@tanstack/vue-table@9.3.4` / `@tanstack/table-core@9.3.4` 更新。
- 质量门：`pnpm check` 通过；定向 Chromium E2E 15 passed（3.2m，含 auth setup）；`pnpm test:visual` 5 passed（4.0m）。
- 运行环境：Node.js `v26.13.1`，满足 `^22.13.0 || >=24`。

## 5. 未覆盖边界与残余风险

- 未重跑 Firefox / WebKit / mobile-chromium 全量 E2E 与全量单测矩阵之外的长时任务（soak / 真机 / 外部通道）；本轮升级无应用层代码改动、上游无破坏性 API，关键回归以 Chromium 定向用例与完整视觉基线覆盖。
- 1.9.x 新增但本仓未使用的能力（Dialog `maximizable`、Select / AutoComplete `required`、DataTable `tableStyle`、Rating 半星、MultiSelect、`--caomei-z-global`、`registerLocale` 运行期响应）仅做升级指南与源码级核对，未做应用内渲染审计；后续接入时补对应 UI 证据。
- 项目 `engines.node` 已与 `caomei-ui@1.9.1` 对齐，但 Docker 基础镜像仍沿用 `caomeiyouren/alpine-nodejs:latest`；镜像实际 Node 版本取决于上游 tag（既有部署口径，不属本次升级范围），CI 使用 `lts/*`、`.nvmrc` 为 `26.13.1`。
- `components/task-detail-view.vue` 的 `--caomei-select-max-width: none` 为单个 `Select` 的宽度覆盖，已在 F2 复核保留；1.9.1 下无移除依据。
- B10 全屏 Dialog 仅同步了上游能力事实，未实现功能，仍待用户决策。

## 6. 证据路径

- 升级验证记录：`artifacts/ui-review/2026-12-26-caomei-ui-1.9.1/verification.txt`（gitignored）
- 完整视觉基线：`tests/visual/__screenshots__/`（无变更）与 `pnpm test:visual` 结果
- 定向 Chromium E2E：`tests/e2e/overlay-stack.spec.ts`、`tests/e2e/task-detail-layout.spec.ts`、`tests/e2e/a11y.spec.ts`、`tests/e2e/lists.spec.ts`、`tests/e2e/tasks.spec.ts`、`tests/e2e/recurrence.spec.ts`、`tests/e2e/settings.spec.ts`、`tests/e2e/mobile-shell.spec.ts`、`tests/e2e/en-us-long-copy.spec.ts`、`tests/e2e/reminders.spec.ts`
- Review Gate：`artifacts/review-gate/2026-12-26-caomei-ui-1.9.1-deps.md`、`artifacts/review-gate/2026-12-26-caomei-ui-1.9.1-docs.md`（gitignored）
