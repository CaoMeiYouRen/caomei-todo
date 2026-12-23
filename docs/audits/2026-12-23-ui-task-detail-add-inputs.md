# 任务详情步骤与标签新增输入框 UI 摘要

> 日期：2026-12-23 │ 范围：`components/task-detail-view.vue` 的步骤「添加步骤」与标签「添加标签」输入框（mobile 360/390、desktop 1440 × light/dark）
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**（仅 1 条 finding，已修复并 verified；无 blocker / warning；未修改 `caomei-ui`）。
- audit-depth：`standard`。范围包含两个新增输入框的默认 / hover / focus / 输入 / 禁用 / 键盘焦点可见状态、light/dark、360/390/1440 视口、回车与按钮新增、空值校验、横向溢出与控制台错误；覆盖矩阵见 §2。
- 根因：`.step-add__input` 与 `.tag-add__input` 原先使用 `border: 1px solid transparent; background: transparent;` 且未定义 placeholder 颜色，默认无边框、无背景，与相邻的 `.task-detail__notes` / `CaomeiInput` / `CaomeiSelect` 的控件边界不一致；用户第一眼看不出可输入位置。
- 修复：两处输入框共用同一组表单样式——默认 `1px solid var(--caomei-color-control-border)` 边框 + `var(--caomei-color-bg)` 背景 + `--caomei-radius-md` 圆角 + 12px 横向内边距 + muted placeholder；hover/focus 边框转主色，focus 追加 `2px solid var(--caomei-color-primary)` 外轮廓；disabled 使用 elevated 背景、muted 文字、0.7 透明与 `not-allowed`；移动端（≤767px）高度提升到 44px，桌面保持 40px；新增 `:disabled="addingStep"` / `:disabled="tagSaving"` 与提交中状态一致。原有回车保存、右侧「添加」按钮、空值禁用校验保持不变。
- 同类输入核对：任务详情内只有步骤 / 标签这两处「新增」输入；任务标题与已有步骤标题是既有内容的 inline 编辑（不属新增入口，保持原设计），备注为已带边框的 textarea。列表页 `add-task-row` 属另一页面组件，本轮不改动。

## 2. audit-depth 与覆盖矩阵

- 矩阵：360×800 / 390×844 / 1440×900 × light / dark = 6 格；每格覆盖步骤与标签两个输入框的 default / hover / focus / input / disabled / keyboard 状态。
- 行为：390 light 下空值 Enter 不提交、填入后 Enter 新增步骤与标签、按钮空值禁用与填写后启用。
- 可访问性与布局：键盘 Tab 到达输入框时 `:focus-visible = true` 且外轮廓 `2px solid`；页面与 `.task-detail` 横向溢出均为 0；控制台与网络错误 0。
- 证据：修复前后截图、逐格计算样式与行为记录见 `artifacts/ui-audit/2026-12-23-task-detail-add-inputs/`（`metrics.json`、before 6 张 + after 42 张 PNG）。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 移动 360 / 390 | light / dark × default / focus / input；默认 44px 高、边框 visible | `step-{360,390}-*.png`、`tag-{360,390}-*.png`、`full-{360,390}-*-default.png`、`metrics.json` |
| 桌面 1440 | light / dark × default / focus / input；默认 40px 高、边框 visible | `step-1440-*.png`、`tag-1440-*.png`、`full-1440-*-default.png`、`metrics.json` |
| 状态 | default / hover / focus / input / disabled / keyboard | `metrics.json`（`states`、`keyboard`） |
| 键盘与焦点 | Tab 到达两输入框 `focus-visible=true`，outline 2px solid | `metrics.json` |
| 交互行为 | 空值 Enter 0 条；回车新增步骤 1 条、标签 1 个；按钮禁用/启用 | `metrics.json` `behavior`；`tests/e2e/task-detail-add-inputs.spec.ts` |
| 溢出 / 控制台 | 6 格 pageOverflow=0、detailOverflow=0；console/http error=0 | `metrics.json` |
| 既有回归 | `tests/e2e/tasks.spec.ts`、`tests/e2e/tags.spec.ts` 与新增 e2e 同批通过 | 定向 Playwright（Chromium，隔离库 3110）4 passed |
| 修复前对照 | 旧样式（border/background transparent）截图 | `before-full-{360,390,1440}-{light,dark}.png` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `components/task-detail-view.vue` `.step-add__input` / `.tag-add__input` | 新增输入框默认即有明显输入框外观，与项目其他表单控件一致；聚焦更明显；亮暗、移动/桌面均清晰 | 修复前 `border: 1px solid transparent`、`background: transparent`、无 placeholder 颜色，默认与纯文字无区别；仅聚焦才出现边框 | before 截图（`before-full-*.png`）与旧样式；修复后默认 border light `rgb(138,139,141)` / dark `rgb(103,103,106)`，背景 `rgb(255,255,255)` / `rgb(11,11,13)`，focus 主色边框 + `2px solid` outline（light `rgb(193,18,31)` / dark `rgb(239,122,122)`），移动 44px / 桌面 40px；6 格无溢出、无控制台错误 | 统一默认边框/背景/圆角/内边距/placeholder；hover/focus 主色 + focus outline；补充 disabled 样式与绑定；移动端 44px | fixed / verified |

## 4. 关键实测值

- 默认态：light 边框 `rgb(138, 139, 141)` / 背景 `rgb(255, 255, 255)`；dark 边框 `rgb(103, 103, 106)` / 背景 `rgb(11, 11, 13)`；输入框圆角 8px、左右内边距 12px、placeholder 为 `--caomei-color-text-muted`。
- 聚焦态：边框与 `2px solid` 外轮廓均为主色（light `rgb(193, 18, 31)`、dark `rgb(239, 122, 122)`）；键盘 Tab 到达时 `:focus-visible=true`。
- 禁用态：opacity 0.7、背景 elevated（light `rgb(247, 247, 248)`、dark `rgb(23, 23, 26)`）、`cursor: not-allowed`。
- 尺寸：360 / 390 输入框高度 44px；1440 高度 40px；6 格 `pageOverflow=0`、`detailOverflow=0`、`errors=[]`。
- 行为：空值 Enter `stepCountEmpty=0`；回车新增后 `stepCountAfter=1`、`tagChipCount=1`；空值按钮禁用、填值后启用（e2e 断言）。
- 定向测试：`tests/e2e/task-detail-add-inputs.spec.ts` + `tests/e2e/tasks.spec.ts` + `tests/e2e/tags.spec.ts` 在隔离 SQLite 的预览服务（127.0.0.1:3110）Chromium 4 passed；质量门另见提交前记录。

## 5. 未覆盖边界与残余风险

- 本轮目标视口为 360 / 390 / 1440；320 / 768 / 1024 / 1920 未单独截图（容器响应式与既有 `task-detail-layout.spec.ts` 覆盖，本轮未改布局）。
- 仅覆盖 zh-CN；en-US 文案（`Add a step` / `Add a tag, press Enter`）未另截图，但样式为固定 token 且输入框 `min-width: 0; flex: 1`，未改文案。
- 未在 iOS / Android 真机与软键盘上验证；仅 Chromium 移动视口与触屏尺寸高度。
- hover 状态仅在桌面鼠标路径采集；触屏无 hover。
- `artifacts/ui-audit/` 为 gitignored 原始证据；审计摘要（本文件）纳入版本控制。

## 6. 证据路径

- 原始证据：`artifacts/ui-audit/2026-12-23-task-detail-add-inputs/`（`metrics.json`、`before-full-*.png`、`full-*.png`、`step-*.png`、`tag-*.png`）。
- 组件与测试：`components/task-detail-view.vue`、`tests/e2e/task-detail-add-inputs.spec.ts`。
- 审计与复现：本文；隔离服务日志 `/tmp/opencode/ui-audit-add-inputs/`（临时，不纳入版本控制）。
