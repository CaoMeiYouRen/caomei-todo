# 待办归档

> 版本：v1.11 │ 日期：2026-12-30
> 只保留已收口阶段的索引；阶段正文在需要时迁入 `archive/todo-archive-phases-*.md`。归档规则见 [规划规范](../standards/planning.md) §8。

## 归档索引

| 阶段 | 主题 | 结果 | 归档文件 | 日期 |
| --- | --- | --- | --- | --- |
| M0 | 脚手架：依赖、数据层、认证、壳层、PWA / Docker | 已归档；真机与远端 CI 遗留 | [todo-archive-phases-m0](./archive/todo-archive-phases-m0.md) | 2026-12-06 |
| M1 | 核心 CRUD + 智能清单 + 搜索 + 同步 / 离线 + 导出 | 已归档；Graph / Thunderbird / 真机遗留 | [todo-archive-phases-m1](./archive/todo-archive-phases-m1.md) | 2026-12-06 |
| M2 | 提醒：规则、tick / claim、Web Push、多通道、UI 与验收 | 已归档；72 小时 soak / 真实推送 / 外部通道实发遗留 | [todo-archive-phases-m2](./archive/todo-archive-phases-m2.md) | 2026-12-07 |
| M3 | AI + MCP：agent、指派 / 验收、成本预算、7 工具、审计 | 已归档；真实 MCP 宿主 / LLM / 多实例限流遗留 | [todo-archive-phases-m3](./archive/todo-archive-phases-m3.md) | 2026-12-07 |
| M4 | 互操作与打磨：日历、ICS、建议、高亮、移动壳、性能 / 视觉基线 | 已归档（有边界）；第三方 ICS 验收 / 列表背景图遗留 | [todo-archive-phases-m4](./archive/todo-archive-phases-m4.md) | 2026-12-07 |
| M5 | 共享与打磨：权限、成员、指派、通知、审计、附件、i18n、清理、性能 | 已归档（有边界）；真机 / 多实例 / 外部通道 / 跨机器恢复遗留 | [todo-archive-phases-m5](./archive/todo-archive-phases-m5.md) | 2026-12-09 |
| M6 | 对齐补完与本机收口：偏好、背景、复制、只读、离线拒绝、恢复、文案、F6/缩放 | 已闭环（12 / 12）；环境类验收留 Backlog | [todo-archive-phases-m6](./archive/todo-archive-phases-m6.md) | 2026-12-10 |
| M7 | 质量、发布与回归收口：CI / Docker 发布、审计 follow-up、E1、多库预研、环境验收准备 | 已归档（16 / 16；附 2 项遗留：发布运行阻塞、CodeQL 复扫）；环境类验收留 Backlog | [todo-archive-phases-m7](./archive/todo-archive-phases-m7.md) | 2026-12-19 |
| M8 | 数据迁入与边界收口：M7 遗留收尾 + Microsoft To Do 一次性只读迁入 | 已归档（12 / 12；M8.2.7 真实设备码登录与人工样本核对 2026-12-24 验收通过） | [todo-archive-phases-m8](./archive/todo-archive-phases-m8.md) · [验收](../audits/2026-12-24-m8-acceptance.md) | 2026-12-24 |
| M9 | 导入落地与多端体验收尾：C1-R 导入落地 + C2 多端同步与体验 + U1 边界生成器 / UI 小包 | 已归档（10 / 10；M9.1.5 / C1-R.4 由用户 2026-12-25 确认本机真实导入可用，仓库未独立复核真实计数 / 备份回滚 / 幂等重跑细节） | [todo-archive-phases-m9](./archive/todo-archive-phases-m9.md) · [验收](../audits/2026-12-25-m9-acceptance.md) | 2026-12-25 |
| M10 | 实例维护者 CLI 与测试基建：K1 维护者 CLI + K2 测试基建与文案回归（B36 / B37 / B13） | 已归档（6 / 6；K1.3 匿名化 / 物理清理未授权，`--purge` / `--anonymize` 明确拒绝；B26 后置留 Backlog） | [todo-archive-phases-m10](./archive/todo-archive-phases-m10.md) · [验收](../audits/2026-12-26-m10-acceptance.md) | 2026-12-26 |
| M11 | 本地数据生命周期与备份恢复补强：K8.1 备份恢复补完 + K8.2 `change_log` 保留清理 + K8.3 / B26 投递记录分页（A + B26） | 已归档（4 / 4；安全专项与 UI 专项 Pass；UI-W01 / UI-S02 / UI-S04 deferred 留后续） | [todo-archive-phases-m11](./archive/todo-archive-phases-m11.md) · [验收](../audits/2026-12-30-m11-acceptance.md) | 2026-12-30 |

## 说明

- 已闭环内容不得在 [todo](./todo.md) 或 [backlog](./backlog.md) 保留交付摘要。
- 归档时同步 `docs/plan/roadmap.md` 状态、`docs/design/04-roadmap.md` 对应小节与 `docs/plan/todo.md`。
