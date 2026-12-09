# 列表背景图 UI 专项审计

> 日期：2026-12-09 │ 范围：列表头背景展示、背景选择弹窗、移动端与共享状态
> 审计依据：[审计规范 §2](../standards/audit.md)；证据为真实浏览器渲染、计算样式与截图。

## 1. 结论

- 结论：**Pass**（无 blocker；桌面、平板与移动端无溢出 / 截断；背景态文字均达到 4.5:1）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（列表头 + 弹窗；覆盖亮暗、六档视口、1023/1024 断点、en-US 与 200% 等效宽度）。

| 视口 | 亮色 | 暗色 | en-US 320/390 | 结论 |
| --- | --- | --- | --- | --- |
| 320 × 700 | 截图 + 溢出 | 截图 + 溢出 | 截图 | 无横向滚动；导航栏承担标题 |
| 390 × 844 | 截图 | 截图 | 截图 | 同上 |
| 768 × 1024 | 截图 | 截图 | — | 导航栏显示标题，列表头不重复 h1 |
| 1024 × 768 | 截图 | 截图 | — | 桌面列表头标题换行不截断 |
| 1440 × 900 | 截图 | 截图 | — | 正常 |
| 1920 × 1080 | 截图 | 截图 | — | 正常 |
| 720 宽（200% 等效） | 截图 | 截图 | — | 无横向滚动 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `task-list-header.vue` 背景态副标题 | 白色、对比度 ≥4.5:1 | 初版继承 muted，亮色最亮背景约 1.05:1 | 计算样式 `getComputedStyle(p).color` = `rgb(255,255,255)`；e2e 断言 | 提高选择器特异性到 `--with-bg .task-list-header__text p` | fixed（verified） |
| F2 | `task-list-header__count` | 白字有独立深底 | 初版白字落在 elevated 底，约 1.08:1 | 规则设置 55% 深底；共享列表状态同规则 | 按钮与徽标统一 `rgb(0 0 0 / 55%)` | fixed（代码路径；共享列表未单独截图） |
| F3 | 768–1023px | 导航栏与列表头不重复标题 | 初版仅 ≤767px 隐藏，768 重复 | e2e 在 768 断言 `.task-list-header h1` 数量为 0 | 断点改为 ≤1023px，与导航栏一致 | fixed（verified） |
| F4 | 图片缺失 | 回退纯色头部 | 初版仍显示黑色遮罩 | e2e 路由中断背景请求后 `.task-list-header--with-bg` 数量为 0 | 组件 `Image` 探针失败即回退 | fixed（verified） |
| F5 | 320/390 移动端 | 无横向溢出、无标题截断 | 背景态改为计数 + 操作单行 | 六档视口实测 `scrollWidth - innerWidth = 0` | — | fixed（实测） |
| F6 | en-US 长文案 | 320/390 无溢出 | `Background` 按钮与提示词 | `artifacts/ui-check/backgrounds/en-320.png` / `en-390.png` | — | fixed（verified） |

## 4. 关键实测值

- 背景态标题白字：0.58 / 0.68 黑叠层上最亮背景 ≥5.3:1；副标题、成员数、共享角色均为白色。
- 六档视口与 720 宽：`documentElement.scrollWidth - innerWidth = 0`，列表头 `scrollWidth ≤ clientWidth + 1`。
- 768 宽：列表头 `h1` 数量 0；1024 宽恢复显示。

## 5. 未覆盖边界与残余风险

- 真机 Safari 动态视口与安全区未复核。
- `memberCount > 1` 的共享列表仅验证规则与计算样式，未单独截图。
- 背景图加载失败的探针存在竞态（旧 URL 回调可能覆盖新状态），已在审查记录登记；离线恢复后需刷新才重试。

## 6. 证据路径

- 截图：`artifacts/ui-check/backgrounds/`（gitignored）
- e2e：`tests/e2e/backgrounds.spec.ts`、`tests/e2e-sharing/backgrounds.spec.ts`
- 设计说明：[12-list-backgrounds.md](../design/12-list-backgrounds.md)
- 审查记录：`artifacts/review-gate/2026-12-09-list-backgrounds.md`（gitignored）
