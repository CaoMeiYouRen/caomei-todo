# B13 en-US 长文案真实 Chromium 回归审计摘要（M10 K2.3）

> 日期：2026-12-26 │ 范围：en-US 关键页面（列表 / 设置 / 任务创建 / 任务详情 / AI 验收）长文案 + 长英文数据、亮 / 暗主题、移动 390×844 / 桌面 1440×900 真实 Chromium 回归
> 审计依据：[审计规范 §2](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。
> 证据：`artifacts/ui/2026-12-26-b13-en-us-long-copy/`（gitignored；`metrics.json` 与 20 张真实 Chromium 截图）。

## 1. 结论

- 结论：**Pass**（真实 Chromium 20 格全部通过：页面横向溢出 0、关键 UI 文案 / 控件截断 0、console / pageerror 0；独立 Review Gate Pass，无 blocker；warning / suggestion 已修复或登记）。
- audit-depth：`standard`。覆盖 5 个关键页面 × 移动 390×844 / 桌面 1440×900 × light / dark；语言固定 en-US + 长英文列表名 / 任务标题 / 备注。
- 实现要点：
  - 新增 `tests/e2e/en-us-long-copy.spec.ts`（仅 Chromium）：通过 API 创建长英文列表与任务，在隔离浏览器上下文设置 `caomei-todo-locale=en-US` 与 `caomei-todo-theme=light|dark`，逐页断言完成加载、`html[lang=en-US]`、`html[data-theme]`、关键英文文案包含、长任务详情值保留、页面横向溢出 `<= 1`、关键选择器（heading / button / label / AI 空态）无 `overflow: hidden/clip` 截断、console / pageerror 为空；每格截图写入 artifacts 并输出 `metrics.json`。
  - 范围边界：列表头长用户标题按设计单行省略（用户内容，非 UI 文案），不纳入关键 UI 文案截断断言；关键控件、按钮、设置标题与 AI 空态全部纳入。未修改生产 UI 样式，未放宽既有视觉 / E2E 断言。
  - B13 仅覆盖 en-US 长文案回归，不扩大为全站 i18n 重写；未引入新依赖。
- 关键结果：
  1. 20 / 20 格 `overflow <= 1`（实测 `maxOverflow = 0`），关键预览 / 设置 / 任务创建 / 任务详情 / AI 验收无横向滚动。
  2. 20 / 20 格 `clipped = []`，关键英文文案与控件无截断；长任务标题 / 备注在详情页完整保留。
  3. 20 / 20 格 `pageErrors = []`、`consoleErrors = []`；截图与 metrics 可供人工复核。

## 2. audit-depth 与覆盖矩阵

| 页面 | 路径 | 覆盖（视口 × 主题） | 关键断言 | 结果 |
| --- | --- | --- | --- | --- |
| 列表 | `/lists/{listId}` | mobile 390×844 / desktop 1440×900 × light / dark（4 格） | 长英文任务可见、`New task title` 输入框可见、`Sort / Share / Copy list / Manual` 文案可见、无溢出 / 无关键截断 | 4 / 4 通过 |
| 设置 | `/settings` | 同 4 格 | `Settings / General / Appearance / Notifications / Theme` 可见；关键标题 / 控件 / 标签无截断、页面无横向溢出（段落由截图人工复核） | 4 / 4 通过 |
| 任务创建 | `/tasks/new?list={listId}` | 同 4 格 | `.task-create` 可见、`New task / Notes / Steps / Save task` 可见、无溢出 / 无关键截断 | 4 / 4 通过 |
| 任务详情 | `/tasks/{taskId}` | 同 4 格 | `.task-detail` 可见、长标题与长备注值完整保留、`Due / Steps / Notes` 可见、无溢出 / 无关键截断 | 4 / 4 通过 |
| AI 验收 | `/ai/review` | 同 4 格 | `.review-page__state` 空态、`AI review` 与 `No tasks awaiting review` 可见、无溢出 / 无关键截断 | 4 / 4 通过 |

**汇总**：20 格；`maxOverflow = 0`；`clipped` 总数 0；`pageErrors + consoleErrors` 总数 0；20 张截图 + `metrics.json`。

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 列表 / 设置 / 任务创建 / 任务详情 / AI 验收 en-US 长文案 | 关键 UI 文案、按钮、标签无截断，页面无横向溢出，长用户内容不破坏布局 | 20 格全部通过；长列表标题按设计单行省略并在测试中明确排除，关键 UI 文案全部可见 | `artifacts/ui/2026-12-26-b13-en-us-long-copy/metrics.json`；20 张截图 | 保持；后续新增页面 / 文案时在 `tests/e2e/en-us-long-copy.spec.ts` 补目标页 | verified |
| 回归覆盖 | 关键页面真实 Chromium 亮 / 暗 × 移动 / 桌面可复跑 | `pnpm exec playwright test tests/e2e/en-us-long-copy.spec.ts --config playwright.e2e.config.ts --project=chromium` → 2 passed（含 auth setup） | 日志 `/tmp/opencode/m10-k23-e2e.log`；`metrics.json` | 保持；不扩展为全站 i18n 重写 | verified |
| 独立审查 | 走独立 code-reviewer Review Gate | 第 1 轮 Pass（0 blocker；RG-W1 测试名编号 / RG-W2 设置段检测面措辞已修复或收紧，suggestions 已处理/登记） | `artifacts/review-gate/2026-12-26-m10-k2-3.md` | 保持；后续新增页面时同步扩展用例 | fixed / verified |

## 4. 关键实测值

- 命令：`pnpm exec playwright test tests/e2e/en-us-long-copy.spec.ts --config playwright.e2e.config.ts --project=chromium` → 2 passed（含 setup，1.3m）。
- `metrics.json`：`cells = 20`；`maxOverflow = 0`；`clippedTotal = 0`；`pageErrors + consoleErrors = 0`；页面集合 `list, settings, task-create, task-detail, ai-review`；视口 `mobile, desktop`；主题 `light, dark`。
- 截图：20 张 `artifacts/ui/2026-12-26-b13-en-us-long-copy/{page}-{viewport}-{theme}.png`（真实 Chromium）。
- 静态门：`eslint tests/e2e/en-us-long-copy.spec.ts`、`pnpm typecheck` 通过；未新增依赖。
- 全量质量门：`pnpm check` 退出码 0（106 文件 / 646 单测、integration 3 文件 / 13 测试、build / smoke / lint / css / md / typecheck / plan / docs / audit / e2e-drift / ai 全绿；eslint 0 error / 2 warnings 为既有测试文件 max-lines；日志 `/tmp/opencode/m10-k23-check.log`）。
- 独立审查：code-reviewer Review Gate 第 1 轮 Pass（0 blocker；RG-W1 / RG-W2 warning 已修复或收紧文档，suggestions 已处理 / 登记）；记录见 `artifacts/review-gate/2026-12-26-m10-k2-3.md`。

## 5. 未覆盖边界与残余风险

- 仅 Chromium；未覆盖 Firefox / WebKit / mobile-chromium、真机 iOS / Android 软键盘 / 安全区（由既有 C2 / 真机 Backlog 覆盖或等待外部环境）。
- 长文案仅覆盖 en-US 与当前 5 个关键页面；未逐页覆盖全部设置分区抽屉展开态、全部 AI 验收卡片状态与 320px 极窄视口（320px 列表 / 日历回归由现有 `layout.spec.ts` / `calendar.spec.ts` 覆盖）。
- 列表头长用户标题采用设计单行省略（`text-overflow: ellipsis`），不属于关键 UI 文案截断；如需完整标题展示需另行产品 / 设计决定。
- 截图与 metrics 保存在 gitignored `artifacts/`，不纳入版本控制，避免大体积二进制；如需长期自动视觉门禁可再迁移到 `tests/visual` 快照。
- 未覆盖真实数据 / token / `.env`；测试仅使用合成英文长文本数据。

## 6. 证据路径

- 原始证据：`artifacts/ui/2026-12-26-b13-en-us-long-copy/`（`metrics.json` + 20 张 PNG 截图，gitignored）。
- 代码 / 测试：`tests/e2e/en-us-long-copy.spec.ts`。
- 文档：`docs/plan/todo.md` M10.2.3、`docs/plan/roadmap.md`、`docs/plan/backlog.md`（B13 上收）。
- 日志：`/tmp/opencode/m10-k23-e2e.log`。
- 审查记录：`artifacts/review-gate/2026-12-26-m10-k2-3.md`（code-reviewer 第 1 轮 Pass）。
