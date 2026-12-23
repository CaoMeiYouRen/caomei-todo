# 侧边栏列表高度、导航分组与移动抽屉 UI 审计摘要

> 日期：2026-12-24 │ 范围：`layouts/default.vue`、`components/sidebar-lists.vue`、`components/sidebar-main-nav.vue` 的桌面侧栏、移动抽屉、我的列表与导航分组
> 审计依据：[审计规范 §2](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**（无 blocker；1 条既有组件库观察项登记为 `deferred`；未修改 `caomei-ui`）。
- audit-depth：`standard`。本轮覆盖侧栏高度分配、列表滚动、导航分组顺序、20+ 列表与长名称、三位数计数徽标、亮 / 暗主题、桌面 1440×900 / 1366×768 / 1280×720、移动 390×844 抽屉、zh-CN / en-US 文案、键盘焦点与触控高度。
- 根因：旧侧栏把品牌、6 项智能清单、5 项工具导航（含分割线）和底部页脚全部作为固定高度占位，`.app-sidebar-lists` 只能分到视口剩余高度。900px 高度下列表区约 150px，768px 下仅约 20px，导致 20+ 列表时只露出 2–3 行并出现内部滚动条；同时「日历 / AI 验收 / 列表管理 / 搜索 / 回收站」位于「我的列表」之前，进一步挤占了列表空间。
- 修复：侧栏变为「品牌 → 智能清单（primary）→ 可滚动中段（我的列表 → 更多工具）→ 固定页脚」；中段整体滚动、页脚不挤压不覆盖；桌面导航与列表行高压缩到 36px / 分组 34px，抽屉保持 44px 触控高度；「新建列表」改为「我的列表」底部带文字入口；移动抽屉页脚粘在底部；计数徽标在默认 / hover / active 状态保持可见对比度。
- 行为与回归证据：新增 `tests/e2e/sidebar-layout.spec.ts`（桌面三视口 × 亮暗、移动抽屉 × 亮暗）与既有 E2E 子集 22 passed；`tests/visual/__screenshots__` 仅更新侧栏可见页面的 22 张基线；`pnpm check` 全绿。

## 2. audit-depth 与覆盖矩阵

- 矩阵：桌面 1440×900 / 1366×768 / 1280×720 × light/dark × zh-CN（6 格）；桌面 1440×900 / 1366×768 × light/dark × en-US（4 格）；移动 390×844 抽屉 × light/dark × zh-CN/en-US（4 格）；共 14 格。
- 测试数据：独立临时 SQLite，24 个列表（2 个分组 + 22 个未分组）、长中文 / 长英文名称、105 / 12 / 7 / 4 条任务计数；不读取真实 To Do 数据。
- 每格采集：侧栏 / 抽屉几何、首屏完整可见列表数、滚动高度、页脚位置、导航顺序、行高、长名称截断、计数徽标在行内、横向溢出、console / page / HTTP 错误、计算样式、键盘焦点轮廓。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 桌面 1440×900 | light / dark × zh-CN / en-US；首屏完整可见 10 条列表；滚动中段 481px；页脚固定可见 | `desktop-desktop-1440x900-*.png`、`sidebar-desktop-1440x900-*.png`、`metrics.json` |
| 桌面 1366×768 | light / dark × zh-CN / en-US；首屏完整可见 7 条列表；滚动中段 349px | `desktop-desktop-1366x768-*.png`、`sidebar-desktop-1366x768-*.png`、`metrics.json` |
| 桌面 1280×720 | light / dark × zh-CN；首屏完整可见 6 条列表；滚动中段 301px | `desktop-desktop-1280x720-*.png`、`sidebar-desktop-1280x720-*.png`、`metrics.json` |
| 移动 390×844 抽屉 | light / dark × zh-CN / en-US；初始可见 8 条列表；页脚粘底可见；列表 / 新建入口 44px 高 | `mobile-390x844-*.png`、`drawer-390x844-*.png`、`drawer-bottom-390x844-*.png` |
| 导航分组与顺序 | 智能清单 6 项 → 我的列表 → 更多 5 项 → 个人中心 / 设置 2 项；全部入口保留 | `metrics.json` `order` / `primaryLabels` / `secondaryLabels` / `footer.links` |
| 长名称与计数 | 长名称 `ellipsis` 截断且保留完整 `title`；计数徽标位于行内且不换行 | `long-list-row-*.png`、`mobile-long-row-*.png`、`metrics.json` |
| 状态与焦点 | default / hover / active；键盘 Tab 后 2px 主色 outline；亮 / 暗 count 徽标背景对比 | `sidebar-active-*.png`、`metrics.json` `focus` / `hoverStyle` / `activeState` |
| 溢出与错误 | 14/14 页面 / 侧栏 / 抽屉横向溢出 0；console error / pageerror / HTTP error 0 | `metrics.json` |
| 既有回归 | 关键 E2E 子集 22 passed（布局、列表、登录、移动壳、智能清单、快捷键、浮层、a11y、日历、批量回收站、任务创建返回、任务详情输入） | 定向 Chromium 1.4m；`sidebar-layout.spec.ts` 2 passed |
| 视觉基线 | 侧栏可见页面 22 张快照更新（含长页 `/settings` 1440×900 亮 / 暗），视觉套件 5 passed | `tests/visual/__screenshots__/` |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `layouts/default.vue` `.app-sidebar` / `components/sidebar-lists.vue` `.sidebar-lists` | 「我的列表」优先占用侧栏剩余高度，20+ 列表可完整看到明显更多行，滚动不挤压页脚 | 旧布局固定导航与页脚占位，列表区仅剩约 150px（900 高）/ 约 20px（768 高），只显示 2–3 行且有内部小滚动条 | 旧代码计算；修复后 `metrics.json`：1440×900 可见 10 行、1366×768 可见 7 行、1280×720 可见 6 行，滚动区 481 / 349 / 301px | 抽出 `.sidebar-scroll` 承载列表与工具导航，页脚移出滚动区；列表自然高度、整段滚动；桌面行高 36px / 分组 34px | fixed / verified |
| `components/sidebar-main-nav.vue` / `layouts/default.vue` | 智能清单、我的列表、工具导航、页脚层级清晰；全部入口保留 | 旧顺序：智能清单 + 工具导航 + 我的列表 + 页脚，工具项挤在列表之前 | `metrics.json` `order`、`primaryLabels`、`secondaryLabels` | 拆分 `section="primary"/"secondary"`；顺序改为智能清单 → 我的列表 → 更多（日历 / AI 验收 / 列表管理 / 搜索 / 回收站）→ 页脚 | fixed / verified |
| `components/sidebar-lists.vue` | 长名称截断、计数徽标不挤压不截断、新建列表入口明显、hover / active / 键盘焦点可见 | 长名称虽有 ellipsis 但无全文提示；计数徽标默认与侧栏同底导致默认对比弱；分组行 hover 时计数徽标与行背景同色导致药丸轮廓消失；新建列表只有顶部小图标 | `metrics.json` `longName` / `countStyles` / `focus` / `hoverStyle`；`long-list-row-*.png`；`sidebar-layout.spec.ts` 分组 hover 背景差异断言与焦点 / `aria-current` 断言 | `title` 全文提示、`aria-current`；计数默认 `bg` + hover/active `bg-elevated`（含分组行）；底部「新建列表」文字入口；补 `:focus-visible` 2px 主色轮廓 | fixed / verified |
| `layouts/default.vue` `.drawer-footer` | 移动抽屉列表项 44px、长名称不溢出、个人中心 / 设置可见 | 旧抽屉页脚在长列表末尾，需滚动到底才能看到 | 修复后 `drawer-390x844-*.png`、`metrics.json`：初始可见 8 行，footer `visible=true`，滚动到底 create / lastLink 均在 footer 上方 | 抽屉页脚 `position: sticky; bottom: 0` + 背景与安全区；列表行保持 44px | fixed / verified |
| `caomei-ui` Drawer 关闭按钮 | 关闭按钮触控热区 ≥24px | 视觉盒 21.3×21.3px（组件库自带 `caomei-hit-target` 扩展类；本轮未改组件库） | `metrics.json` `close` | 组件库 hit-target 已有扩展；如后续严格审计视觉盒，按上游候选评估 | deferred（非本轮引入；载体：后续升级 caomei-ui 或登记上游候选时复核；复查条件：调整移动抽屉或升级组件库时核对关闭按钮热区） |

## 4. 关键实测值

- 桌面首屏完整可见列表：1440×900 = **10** 条，1366×768 = **7** 条，1280×720 = **6** 条（旧为 2–3 条）；滚动中段高度 481 / 349 / 301px，滚动内容高度 1321px；页脚始终位于视口内（900 高：top 791 / bottom 884）。
- 行高：桌面导航 / 列表 36px、分组 34px、页脚链接 40px、新建列表按钮 36px；移动抽屉列表 / 新建列表 44px、分组 40px、菜单按钮 44×44；移动初始可见列表 8 条。
- 分组顺序（14/14 一致）：`main-nav--primary` → `sidebar-lists` → `main-nav--secondary` → `sidebar-footer`（抽屉为 `drawer-footer`）；入口数量：主 6 + 次 5 + 页脚 2，全部保留。
- 长名称：`clientWidth < scrollWidth` 触发 ellipsis，`title` 保留全文；计数徽标（4 / 123 / 146）在行内，高 18px；长行无横向溢出。
- 颜色与对比度：light 侧栏底 `rgb(247,247,248)`、muted 文字 `rgb(104,111,120)`（4.75:1）、hover/active 底 `rgb(255,255,255)` + 文字 `rgb(26,26,26)`（17.4:1）、count 徽标底 `rgb(255,255,255)`（5.08:1）、hover 徽标底 `rgb(247,247,248)`；dark 侧栏底 `rgb(23,23,26)`、muted `rgb(161,161,170)`（6.98:1）、hover/active 底 `rgb(11,11,13)` + 文字 `rgb(245,245,245)`（18.04:1）、count 徽标底 `rgb(11,11,13)`（7.67:1）、hover 徽标底 `rgb(23,23,26)`。
- 焦点：桌面 primary / list / create / secondary / footer 与移动 close / list / create 全部 `:focus-visible=true`，`outline: 2px solid` 主色（light `rgb(193,18,31)`，dark `rgb(239,122,122)`）。
- 溢出与错误：14/14 页面横向溢出 0、侧栏 / 抽屉滚动区 overflowX 0、列表行 overflow 0；console error / pageerror / HTTP error 全为 0。

## 5. 未覆盖边界与残余风险

- 未覆盖边界：仅 Chromium；未在 Firefox / Safari、iOS / Android 真机、软键盘与触屏手势下验证；320 / 768 / 1024 / 1920 与 200% 缩放本轮未单独截图，但相关视觉基线已更新并纳入既有 `layout.spec.ts` / `a11y.spec.ts` 回归；未读取真实 To Do 数据；测试数据生成器本轮不实现，已登记为 [backlog B44](../plan/backlog.md)。
- 残余风险：`caomei-ui` Drawer 关闭按钮视觉盒 21.3px（带 `caomei-hit-target`，非本轮引入）；抽屉页脚粘底在极短视口下占用 113px，极端小屏仍可滚动；20+ 列表时「新建列表」与工具导航位于列表末尾，需要滚动一次到达（已由测试覆盖可达性）；长页 `/settings` 全页基线差异占比低于 `maxDiffPixelRatio 0.003`，已删除后强制重生成并纳入 22 张基线，后续可考虑长页改元素级截图或收紧阈值（非本轮范围，登记为后续审计改进）。
- 记录方式：`artifacts/ui-audit/` 为 gitignored 原始证据；本摘要纳入版本控制。

## 6. 证据路径

- 原始证据：`artifacts/ui-audit/2026-12-24-sidebar-layout/`（`metrics.json` 与 66 张 PNG：14 格桌面 / 移动 / 抽屉 / 长行 / 底部 / 选中态截图；`/settings` 视觉基线另见 `tests/visual/__screenshots__/page-settings-1440x900-{light,dark}.png`）。
- 代码与测试：`layouts/default.vue`、`components/sidebar-lists.vue`、`components/sidebar-main-nav.vue`、`i18n/locales/{zh-CN,en-US}.json`、`tests/e2e/sidebar-layout.spec.ts`、`tests/visual/__screenshots__/`。
- 审计与复现：本文；隔离 SQLite 与独立 preview 端口 3110（临时，不纳入版本控制）。
