# caomei-ui 1.7.0 升级视觉回归

> 日期：2026-12-12 │ 范围：`caomei-ui` `^1.6.0 → ^1.7.0` 后的弹窗层级、图片预览、输入 / 表单与按钮
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**。
- 定向浏览器回归 5/5 通过；完整视觉基线 5/5 通过，基线文件未改动。
- 修复 1 个 warning：任务详情抽屉 / 移动端导航抽屉内再开弹窗时，弹窗遮罩落在抽屉内容层之下，父级抽屉不会被压暗。
- `pnpm typecheck`、`pnpm lint:check`、`pnpm test` 通过。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`。升级涉及全局组件库，但本轮只回归四个重点面，不做全站排版 / i18n `deep` 审计。
- 主题：light / dark；语言：zh-CN；视口：320 / 390 / 1440；完整视觉基线另含 768 / 1024 / 1920。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 登录表单、输入焦点、主按钮 | 1440 light | `form-login-focus-1440-light.png`、`button-login-focus-1440-light.png` |
| 列表页按钮、新建列表弹窗、弹窗内 Select | 1440 light | `buttons-lists-1440-light.png`、`dialog-list-form-1440-light.png`、`dialog-select-dropdown-1440-light.png` |
| 附件图片预览 | 1440 / 320 light | `preview-desktop-1440-light.png`、`preview-mobile-320-light.png` |
| 任务抽屉内附件预览（嵌套弹窗） | 1440 light / dark | `nested-drawer-preview-1440-before-light.png`、`nested-drawer-preview-1440-after-light.png`、`nested-drawer-preview-1440-after-dark.png` |
| 移动端导航抽屉内新建列表（嵌套弹窗） | 390 light | `nested-nav-drawer-list-form-390-after.png` |
| 设置页行内 Select | 390 light | `settings-inline-select-390-light.png` |
| 完整视觉基线 | 320 / 390 / 768 / 1024 / 1440 / 1920，light / dark | `tests/visual/__screenshots__/`（未改动） |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `components/task-attachments.vue`、`components/task-detail-view.vue`、`components/list-form-dialog.vue` | 抽屉内再开弹窗时，遮罩覆盖父级 Drawer | 修复前 Drawer 内容 1001 / 弹窗 1001 / 遮罩 1000；父级抽屉未变暗 | `nested-stack-before.json`、`nested-drawer-preview-1440-before-light.png` | 弹窗显式 `:z-index="1003"`（遮罩 1002） | fixed / verified |
| F2 | 弹窗内 `CaomeiSelect` 下拉 | 下拉层级高于弹窗内容 | 下拉 1050 > 弹窗 1003，未越出视口 | `dialog-select-dropdown-1440-light.png` | 无需修复 | verified |
| F3 | 附件图片预览 | 图片加载成功、弹窗不越界 | 1440 / 320 均加载成功，弹窗在视口内 | `preview-desktop-metrics.json`、`preview-desktop-1440-light.png`、`preview-mobile-320-light.png` | 无需修复 | verified |
| F4 | 输入 / 表单 / 按钮 | 输入可聚焦、焦点样式正常、主 / 次按钮样式与焦点环正常 | 输入高度 ≥34，焦点阴影存在；按钮焦点环 2px；列表弹窗可校验并保存 | 见覆盖矩阵截图 | 无需修复 | verified |
| F5 | 设置页行内 Select | class 落点变更后仍按行内宽度显示 | 宽度 140–390 之间，与按钮同行 | `settings-inline-select-390-light.png` | 无需修复；1.7.0 落点变更反而使宽度类生效 | verified |

## 4. 关键实测值

- 嵌套弹窗（修复后）：`drawerZ=1001`、`dialogZ=1003`、`overlayZ=1002`；移动端导航抽屉同值。
- 图片预览：1440 视口下 overlay 覆盖 1440×900；320 视口下弹窗 `right ≤ 320`、`bottom ≤ 700`；图片 `naturalWidth > 0`。
- 按钮：primary 背景 `rgb(193, 18, 31)`；焦点环 `2px solid`。
- 完整视觉基线：5 个 spec 全部通过，未更新任何基线文件。

## 5. 未覆盖边界与残余风险

- 未覆盖 en-US 长文案、200% 缩放、Firefox / WebKit 与真机；本轮只做 Chromium。
- 应用内图片预览仍是 `CaomeiDialog + <img>`，未采用 1.7.0 `CaomeiImage` 的缩放 / 旋转工具条；如需要该能力另立需求。
- `AGENTS.md` 仍写 `caomei-ui ^1.6.0`，改动需单独授权；本次已同步架构 / 路线图 / 决策事实条目，历史评估文档保留 1.6.0。
- 嵌套弹窗的回归目前由 `.tmp/ui-check/regression.e2e.ts` 临时脚本覆盖，未纳入 `tests/e2e`；建议后续补一条持久化用例。

## 6. 证据路径

- 原始截图与 JSON：`artifacts/ui/caomei-ui-1.7/`
- 完整视觉基线：`tests/visual/__screenshots__/`
- 定向脚本：`.tmp/ui-check/regression.e2e.ts`（临时，未提交）
