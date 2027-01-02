# 当前阶段待办

> 版本：v19.5 │ 日期：2026-12-31
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../standards/planning.md)。

## 当前状态

**当前无进行中阶段。** M11 本地数据生命周期与备份恢复补强已于 2026-12-30 验收通过并归档（4 / 4；M11.1 1 / 1 + M11.2 1 / 1 + M11.3 2 / 2）；验收见 [M11 验收](../audits/2026-12-30-m11-acceptance.md)，正文见 [M11 归档](./archive/todo-archive-phases-m11.md)。M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收通过并归档（6 / 6；M10.1 3 / 3 + M10.2 3 / 3）；验收见 [M10 验收](../audits/2026-12-26-m10-acceptance.md)，正文见 [M10 归档](./archive/todo-archive-phases-m10.md)。

- 2026-12-31 用户裁定（规划评估，不创建阶段）：**K3 取消**（不提供跨机备份 / 72h soak 产品能力，B15 / B17 移入冻结 / 不做）；**K4 延后**（无 iPhone，外部设备 / HTTPS / VAPID / 第三方资源不齐，仅保留未来 Android / Windows 有限范围评估，不启动）；**K5 必须做但拆分为 K5-A 应用内内置 AI / K5-B 外部 AI MCP/API 两条独立设计**（未授权实现）；**K6 多实例延后**，若做多实例需先完成 PostgreSQL + MySQL 兼容路径评估 / 规划（B47，未授权实现）；**K7 管理后台 / SMTP / 开放注册关系待评估**（未授权）。详见 [2026-12-31 下一阶段规划草案](./drafts/2026-12-31-next-stage-planning.md)。
- 2026-12-31 后续指示「全部进行规划，然后排期」：已完成 K5-A / K5-B / K6-DB / K7 全轨道规划与统一波次排期（2026-12-31 草案 §8；核心主线 20.5–38 人日，含 PostgreSQL+MySQL 与 K7 条件分支见草案 §8.4），K4 保持条件延后、K3 取消不排期；仍未授权实现、未创建阶段，当前仍无进行中阶段。
- 遗留与未授权候选：K5-A / K5-B、K6-DB（B47）、K7（B39 / B40 关系评估）、K4 延后项（B03 / B18 / B19 / B25 / B27）与 B08–B10 / B16 / B23 等继续留 [Backlog](./backlog.md) 或后续评估，未授权不启动；K1.3 残余（`target` 旧邮箱输出、同 owner 重复背景 key 计数偏差）与 UI 审计 deferred 项（UI-W01 / UI-S02 / UI-S04、测试投递标题本地化）留后续评估。
- 2026-12-29 用户明确授权追加的两项临时待办已完成（不占阶段编号），记录见 [K1.3 清理安全摘要](../audits/2026-12-29-security-user-maintenance-cleanup.md) 与 [E2E hydration 清单](../standards/e2e-known-skips.md#5-ssr-hydration-与交互时机)。
- 2026-12-31 用户授权追加四项界面 / 体验修补（不占阶段编号、不重开已归档阶段；侧栏双高亮、图标与对齐统一、桌面完整新建任务入口、完成任务提示音）已完成，提交 `2dcc6bf` / `e8bc0a1` / `b652f60` / `53faa29`，UI 审计见 [UI 审计摘要](../audits/2026-12-31-ui-sidebar-create-sound.md)。
- 2027-01-03 用户授权追加新建任务入口 UI 优化已完成（不占阶段编号、不重开已归档阶段；移除列表 / 智能清单顶部红色「新建任务」文字按钮，桌面端改为添加入口行内圆形加号、移动端保留 FAB 进入完整创建页，快捷添加输入与完整表单明确区分），UI 审计见 [UI 审计摘要](../audits/2027-01-03-ui-task-create-entry.md)。
- B13 / B36 / B37 / B38 随 M10 闭环，B26 随 M11 闭环，不再留 Backlog；M9 及之前阶段已归档，见 [待办归档](./todo-archive.md)。
- 阶段索引见 [阶段路线图索引](./roadmap.md)。

## 1. 下阶段候选（未授权）

- 2026-12-31 用户裁定与后续候选评估见 [2026-12-31 下一阶段规划评估与用户裁定](./drafts/2026-12-31-next-stage-planning.md)（K3 取消、K4 延后、K5 双轨独立设计、K6 PostgreSQL+MySQL 兼容路径、K7 三者关系评估；含 §8 全轨道统一排期；均未登记阶段、不自动启动）。
- 上一版评估见 [2026-12-30 下一阶段规划草案](./drafts/2026-12-30-next-stage-planning.md)（M11 已验收归档 4 / 4；历史快照）。
- 规划规范见 [规划规范](../standards/planning.md)；Backlog 见 [Backlog](./backlog.md)。

## 2. 相关文档

- [阶段路线图索引](./roadmap.md)
- [Backlog](./backlog.md)
- [待办归档](./todo-archive.md)
- [M11 验收](../audits/2026-12-30-m11-acceptance.md) · [M11 归档](./archive/todo-archive-phases-m11.md)
- [M10 验收](../audits/2026-12-26-m10-acceptance.md) · [M10 归档](./archive/todo-archive-phases-m10.md)
- [安全摘要](../audits/2026-12-30-security-m11-lifecycle.md) · [UI 审计摘要](../audits/2026-12-30-ui-m11-deliveries-pagination.md) · [K1.3 清理安全摘要](../audits/2026-12-29-security-user-maintenance-cleanup.md) · [2026-12-31 界面修补 UI 审计](../audits/2026-12-31-ui-sidebar-create-sound.md)
- [规划规范](../standards/planning.md) · [2026-12-31 下一阶段规划评估与裁定](./drafts/2026-12-31-next-stage-planning.md) · [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md)
- [M11 路线图](../design/04-roadmap.md#15-m11-本地数据生命周期与备份恢复补强)
