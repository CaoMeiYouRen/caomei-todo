# caomei-ui 1.8.0 升级视觉回归

> 日期：2026-12-19 │ 范围：`caomei-ui` `^1.7.0 → ^1.8.0` 后的浮层堆叠、焦点表达、InputNumber 步进按钮与视觉基线
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**。
- 依赖升级后 `pnpm install` 成功，`caomei-ui@1.8.0` 已安装；`package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml` 同步。
- 修复 2 个升级适配项：移除 5 处手动弹窗 `z-index` 补丁，改由 1.8.0 默认浮层堆栈按打开顺序分层；移除字段焦点 token 覆盖，采用 1.8.0 默认中性焦点，解决与旧覆盖重复及版本漂移问题。
- 核对 1.8.0 `InputNumber` 步进按钮宽度动态变化：10 张 `reminder-card` 视觉基线按预期重采；`pnpm test:visual` 5/5 通过。
- 定向 Chromium E2E 11 passed（任务、列表、提醒、设置、移动壳、a11y、任务详情布局）；个人中心头像上传用例单独复跑 2 passed；`pnpm check` 通过（含单测、构建、冒烟与集成测试）。
- `AGENTS.md` 的组件库约束仍为 `caomei-ui 1.x`，不绑定具体小版本；当前架构 / 路线图 / 品牌文档记录 1.8.0。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`。升级涉及全局组件库与全局视觉基线，但只对升级影响面做定向回归，不做全站排版 / i18n `deep` 审计。
- 主题：light / dark；语言：zh-CN；视口：320 / 390 / 768 / 1024 / 1440 / 1920（定向场景 390 / 1440）。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 登录表单焦点（中性边框 + 中性微光） | 1440，light / dark | `focus-login-light-metrics.json`、`focus-login-dark-metrics.json`、`focus-login-light-1440.png`、`focus-login-dark-1440.png` |
| 智能清单抽屉内删除任务弹窗（嵌套浮层） | 1440，light | `nested-overlay-metrics.json`、`nested-smart-drawer-dialog-1440.png` |
| 移动导航抽屉内新建列表弹窗（嵌套浮层） | 390，light | `nested-nav-overlay-metrics.json`、`nested-nav-drawer-dialog-390.png` |
| 持久嵌套浮层回归 | `tests/e2e/overlay-stack.spec.ts` 桌面智能清单抽屉 + 移动导航抽屉 | Chromium + mobile-chromium 5 passed（含 setup） |
| 提醒卡片 `InputNumber` 步进宽度与数值区 | 1440，light | `input-number-metrics.json`、`reminder-card-input-number-1440.png` |
| 完整视觉基线 | 320 / 390 / 768 / 1024 / 1440 / 1920，light / dark，共 92 张 | `tests/visual/__screenshots__/`、`visual-baseline-diff.json` |
| 其余 1.8.0 变更组件 | `Collapsible` / `Picker` / `ActionSheet` / `VirtualList` / `Cascader` / `Descriptions` / `Tree` / `TreeVirtualizer` / `Rating` / `TimePicker` 模板未使用；`DatePicker` 由既有提醒 E2E 覆盖 | 源码检索、`pnpm exec playwright test tests/e2e/reminders.spec.ts --config playwright.e2e.config.ts --project=chromium` |
| 既有质量门 | lint / css / md / typecheck / 单测 / build / smoke / integration | `pnpm check` 通过 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `components/smart-task-list-page.vue` 抽屉内 `TaskDetailView`、`components/list-form-dialog.vue`、`components/task-attachments.vue`、`components/task-detail-view.vue` | 1.8.0 默认堆栈下，后打开的弹窗内容与遮罩高于先打开的 Drawer，且覆盖整个视口；不再需要手写 `zIndex` | 修复前 5 处硬编码 `:z-index="1003"`；移除后实测智能清单 Drawer `1001` / 遮罩 `1000`、弹窗 `1101` / 遮罩 `1100`，遮罩覆盖 `1440×900`；移动导航 Drawer 同值，遮罩 `390×844`，弹窗位于视口内 | before：HEAD 源码 `:z-index="1003"` 与 [1.7 审计](2026-12-12-ui-caomei-ui-1.7.md) 的 `artifacts/ui/caomei-ui-1.7/nested-stack-before.json`、`nested-drawer-preview-1440-before-light.png`；after：`nested-overlay-metrics.json`、`nested-nav-overlay-metrics.json`、`nested-smart-drawer-dialog-1440.png`、`nested-nav-drawer-dialog-390.png`、持久 E2E `tests/e2e/overlay-stack.spec.ts` | 移除手动 `zIndex` 补丁，由默认浮层堆栈接管 | fixed / verified |
| F2 | `assets/styles/main.scss` 原 `.caomei-field, .caomei-select` 焦点 token 覆盖 | 焦点边框使用文本色而非品牌红，焦点微光为中性色；不再保留与 1.8.0 重复的覆盖 | 移除覆盖后实测亮色边框 `rgb(26, 26, 26)`、微光 `12%` 中性色；暗色边框 `rgb(245, 245, 245)`、微光 `12%`；输入框高度 `36px`，原生 input 无额外 outline | before：HEAD `assets/styles/main.scss` 的 18% 覆盖与 [品牌审计](2026-12-08-brand-ui.md) 的 `artifacts/ui-review/2026-12-08/login-focus2-*.png`；after：`focus-login-light-metrics.json`、`focus-login-dark-metrics.json`、`focus-login-light-1440.png`、`focus-login-dark-1440.png` | 删除应用层字段焦点 token 覆盖，采用 1.8.0 默认中性焦点；同步更新品牌文档 | fixed / verified |
| F3 | `components/reminder-card.vue` 的 `CaomeiInputNumber` 与 `tests/visual/__screenshots__/reminder-card-*.png` | 步进按钮宽度按 1.8.0 动态 `clamp(24px, 14%, min(控件高度, 44px))` 收缩，数值区保留可用宽度，视觉基线反映预期变化 | 实测容器 `192×36`，左右步进按钮各 `26.59×34`，数值区 `136.81×34`；10 张 `reminder-card` 基线差异集中在步进按钮位移，无布局溢出 | `input-number-metrics.json`、`reminder-card-input-number-1440.png`、`visual-baseline-diff.json`、`tests/visual/__screenshots__/reminder-card-*.png` | 无需改业务代码；重采 10 张受影响基线 | verified |

## 4. 关键实测值

- 嵌套弹窗（智能清单抽屉）：`drawerZ=1001`、`drawerOverlayZ=1000`、`dialogZ=1101`、`dialogOverlayZ=1100`；弹窗关闭按钮伪元素命中区 `24×24px`。
- 嵌套弹窗（移动导航抽屉）：`drawerZ=1001`、`dialogZ=1101`、`dialogOverlayZ=1100`；弹窗矩形 `left=16 / right=374 / top=230.25 / bottom=613.75`（视口 390×844）。
- 登录焦点：亮色 `borderColor=rgb(26, 26, 26)`、`boxShadow=color(srgb 0.101961 0.101961 0.101961 / 0.12) 0 0 0 2px`；暗色 `rgb(245, 245, 245)` / 12%；`fieldHeight=36`。
- `InputNumber`：根 `192×36`、两个步进按钮 `26.59×34`、数值区 `136.81×34`、`--caomei-input-number-button-width=clamp(24px, 14%, min(36px, 44px))`。
- 视觉基线逐像素扫描：92 张均有对应基线；10 张 `reminder-card` 差异为 1.8.0 步进按钮位移并已重采；其余差异为 `list-header` / `task-detail` 的文字亚像素渲染、`task-row` 圆形勾选控件边线抗锯齿（`task-row-1920x1080-{light,dark}` 仅 9–11 像素差异）、视觉 spec 随机后缀列表名或既有 768 移动壳基线旧主色漂移，无布局回归。
- 质量门：`pnpm check` 通过；`pnpm test:visual` 5 passed（2.8m）；定向 E2E Chromium 11 passed，个人中心 E2E 2 passed，新增持久嵌套浮层 E2E（`tests/e2e/overlay-stack.spec.ts`）Chromium + mobile-chromium 5 passed（含 setup）。

## 5. 未覆盖边界与残余风险

- 未覆盖 en-US 长文案、RTL、Firefox / WebKit / mobile-chromium 的 1.8.0 复跑；本轮定向与视觉基线只跑 Chromium（200% 缩放由既有 `a11y.spec.ts` 在 Chromium 覆盖）。
- 1.8.0 新增但应用未使用的组件（`Collapsible` / `Picker` / `ActionSheet` / `VirtualList` / `Cascader` / `Descriptions` / `Tree` / `TreeVirtualizer` / `Rating` / `TimePicker`、`Calendar` 悬停色）仅按 release notes 与升级指南核对，未做应用内渲染审计；后续接入时需补对应 UI 证据。
- `shell-768x1024-{light,dark}.png` 基线仍是旧蓝色主色（当前应用为品牌红 `#c1121f` / 暗色 `#ef7a7a`），属既有基线漂移，不是 1.8.0 引入；在现有 `0.003` 容差内视觉测试通过，本轮不改动以避免把无关基线并入升级提交，后续壳层基线维护时一并重采。
- `list-header` / `task-detail` 存在少量文字亚像素渲染差异（并排检查无布局或文案变化），`task-row` 为圆形勾选控件边线抗锯齿细微差异，均未重采；`page-calendar` / `page-ai-review` 差异来自视觉 spec 的 `Date.now()` 随机列表名后缀。

## 6. 证据路径

- 原始截图、JSON 与基线差异扫描：`artifacts/ui-review/2026-12-19-caomei-ui-1.8/`（gitignored）
- 重采后的 10 张提醒卡片基线：`tests/visual/__screenshots__/reminder-card-{320x700,390x844,768x1024,1024x768,1440x900}-{light,dark}.png`
- 完整视觉基线：`tests/visual/__screenshots__/`
- 持久嵌套浮层 E2E：`tests/e2e/overlay-stack.spec.ts`
- 临时定向脚本：`.tmp/ui-check/caomei-ui-1.8.e2e.ts`（本地临时，未提交）
- Review Gate：`artifacts/review-gate/2026-12-19-caomei-ui-1.8.md`（gitignored）
