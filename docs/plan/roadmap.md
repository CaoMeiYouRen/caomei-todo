# 阶段路线图索引

> 版本：v1.27 │ 日期：2026-12-31
> **范围与验收的唯一事实源是 [docs/design/04-roadmap.md](../design/04-roadmap.md)**；本文件只维护阶段状态索引，不复制正文。

## 阶段状态

> 当前无进行中阶段。M11 本地数据生命周期与备份恢复补强已于 2026-12-30 验收并归档（4 / 4；M11.1 1 / 1 + M11.2 1 / 1 + M11.3 2 / 2；组合 A + B26，见 [M11 验收](../audits/2026-12-30-m11-acceptance.md) 与 [M11 归档](./archive/todo-archive-phases-m11.md)）。M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收并归档（6 / 6；2026-12-29 用户授权追加完成 K1.3 匿名化 / 物理清理 `54a71ca` / `6628bfa`，两阶段清理见 [安全摘要](../audits/2026-12-29-security-user-maintenance-cleanup.md)）；M9 已于 2026-12-25 验收归档（10 / 10）；M8 已于 2026-12-24 验收归档（12 / 12）；M7 已于 2026-12-19 归档（16 / 16）。2026-12-29 用户授权 gotoHydrated 迁移以 `6f97874` / `555a2fb` / `d99fab1` 完成（Review Pass，见 [E2E 清单](../standards/e2e-known-skips.md#5-ssr-hydration-与交互时机)）。
> 规划依据：[2026-12-31 下一阶段规划评估与用户裁定](./drafts/2026-12-31-next-stage-planning.md)（K3 取消、K4 延后、K5 拆分为 K5-A / K5-B 独立设计、K6 多实例延后并先评估 PostgreSQL+MySQL 兼容、K7 管理后台 / SMTP / 开放注册关系待评估；按用户后续指示含 §8 全轨道统一排期；均未登记阶段、不自动启动）；上一版 [2026-12-30 草案](./drafts/2026-12-30-next-stage-planning.md) 为 M11 验收归档依据与历史快照。
| 阶段 | 状态 | 主题 | 详情 |
| --- | --- | --- | --- |
| M0 | 已归档（真机 / 远端 CI 遗留） | 脚手架：依赖、数据层、本地账号、基础布局、PWA / Docker | [04 §3](../design/04-roadmap.md#3-m0-脚手架) · [归档](./archive/todo-archive-phases-m0.md) |
| M1 | 已归档（Graph / Thunderbird / 真机遗留） | 核心 CRUD + 智能清单 + 搜索 + 同步 / 离线 + 导出 | [04 §4](../design/04-roadmap.md#4-m1-核心-crud--离线) · [验收](../audits/2026-12-06-m1-acceptance.md) · [归档](./archive/todo-archive-phases-m1.md) |
| M2 | 已归档（soak 取消；真机推送 / 外部通道延后） | 提醒 | [04 §5](../design/04-roadmap.md#5-m2-提醒) · [验收](../audits/2026-12-06-m2-acceptance.md) · [归档](./archive/todo-archive-phases-m2.md) |
| M3 | 已归档（有边界） | AI + MCP | [04 §6](../design/04-roadmap.md#6-m3-ai--mcp) · [归档](./archive/todo-archive-phases-m3.md) |
| M4 | 已归档（有边界） | 互操作 + 打磨 | [04 §7](../design/04-roadmap.md#7-m4-互操作与打磨) · [归档](./archive/todo-archive-phases-m4.md) |
| M5 | 已归档（有边界；真机 / 多实例 / 外部通道遗留；跨机器恢复 2026-12-31 取消） | 共享与打磨 | [04 §8](../design/04-roadmap.md#8-m5-共享与打磨) · [验收](../audits/2026-12-09-m5-acceptance.md) · [归档](./archive/todo-archive-phases-m5.md) |
| M6 | 已闭环（12 / 12） | 对齐补完与本机收口 | [04 §9](../design/04-roadmap.md#9-m6-对齐补完与本机收口) · [验收](../audits/2026-12-10-m6-acceptance.md) · [归档](./archive/todo-archive-phases-m6.md) |
| M7 | 已归档（16 / 16；2 项遗留已由 M8.1.5 闭环） | 质量、发布与回归收口 | [04 §10](../design/04-roadmap.md#10-m7-质量发布与回归收口) · [验收](../audits/2026-12-19-m7-acceptance.md) · [归档](./archive/todo-archive-phases-m7.md) |
| M8 | 已归档（12 / 12） | 数据迁入与边界收口（C3 前置 + C1 Microsoft To Do 迁入；M8.2.7 2026-12-24 验收通过） | [04 §12](../design/04-roadmap.md#12-m8-数据迁入与边界收口) · [验收](../audits/2026-12-24-m8-acceptance.md) · [归档](./archive/todo-archive-phases-m8.md) · [候选草案](./drafts/2026-12-20-m8-candidate-planning.md) |
| M9 | 已归档（10 / 10） | 导入落地与多端体验收尾（C1-R 主方向 + C2 可并入 + U1 按容量；2026-12-24 授权启动） | [04 §13](../design/04-roadmap.md#13-m9-导入落地与多端体验收尾) · [验收](../audits/2026-12-25-m9-acceptance.md) · [归档](./archive/todo-archive-phases-m9.md) · [规划草案](./drafts/2026-12-24-next-stage-planning.md) |
| M10 | 已归档（6 / 6） | 实例维护者 CLI 与测试基建（组合 A：K1 + K2 核心；B26 后置；2026-12-25 授权启动；2026-12-26 验收归档） | [04 §14](../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建) · [验收](../audits/2026-12-26-m10-acceptance.md) · [归档](./archive/todo-archive-phases-m10.md) · [规划草案](./drafts/2026-12-25-next-stage-planning.md) |
| M11 | 已归档（4 / 4） | 本地数据生命周期与备份恢复补强（A + B26：K8.1 + K8.2 + K8.3 / B26；2026-12-30 授权启动并验收归档） | [04 §15](../design/04-roadmap.md#15-m11-本地数据生命周期与备份恢复补强) · [验收](../audits/2026-12-30-m11-acceptance.md) · [归档](./archive/todo-archive-phases-m11.md) · [规划草案](./drafts/2026-12-30-next-stage-planning.md) |
## 状态说明

- `未开始`：尚未获得启动授权。
- `进行中`：已登记到 [todo](./todo.md)，有当前阶段进度表。
- `已闭环`：验收通过并归档到 [todo-archive](./todo-archive.md)。
- `已阻塞`：有明确阻塞点与解除条件。


## 更新规则

1. 阶段启动 / 收口时更新本表状态，同时更新 [04-roadmap](../design/04-roadmap.md) 的对应小节。
2. 本表不写范围、验收、交付摘要；这些只在上表链接的文档与归档中维护。
3. 未授权候选只登记 [backlog](./backlog.md)，不提前占用阶段编号。
