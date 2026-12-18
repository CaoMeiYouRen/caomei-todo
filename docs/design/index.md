# 设计参考

> 版本：v1.3 │ 日期：2026-12-19
> 本目录存放立项、需求、架构、决策、迁移与 UI 设计文档，作为后续规划与实现的参考。
> **当前阶段与执行顺序以 [docs/plan](../plan/roadmap.md) 为准**；本目录不承载进度与待办。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [立项文件](./00-charter.md) | 定位、目标与非目标、平台边界、成功判据、退出条件、风险 |
| [需求与验收](./01-requirements.md) | 需求编号、优先级、验收要点、To Do 字段映射 |
| [技术架构](./02-architecture.md) | 选型、数据模型、同步、提醒、MCP、日历、备份、部署 |
| [决策记录](./03-decisions.md) | ADR、事实修正、置信度与待验证清单 |
| [里程碑](./04-roadmap.md) | M0–M7 的范围、依赖、验收与停止点 |
| [迁移调研](./05-migration-microsoft-todo.md) | Graph API 可行性、字段映射、限制与支持建议 |
| [caomei-ui 评估](./06-caomei-ui-reevaluation.md) | 1.6.0 能力、升级注意、剩余缺口 |
| [To Do 对标](./07-microsoft-todo-parity.md) | 核心功能盘点、最小替代集 P0、视觉基线 |
| [UI 设计审计](./08-ui-design-audit.md) | 设计阶段 blocker / warning、证据与修复闭环 |
| [壳层评估](./09-shell-evaluation.md) | Tauri / Capacitor 的能力、成本、风险与触发条件 |
| [性能基线](./10-performance-baseline.md) | 1000 条任务基准、VirtualList 结论与复测方式 |
| [品牌资产](./11-brand-assets.md) | 图标源文件、颜色 token、生成命令与平台约束 |
| [列表背景图](./12-list-backgrounds.md) | 预设 / 自定义背景、素材来源、校验、渲染与清理 |
| [备份与恢复](./13-backup-restore.md) | 备份集结构、本机恢复四步、校验与覆盖保护 |
| [E1 复评结论](./14-e1-review.md) | 2026-12-19 用户决定继续自研；使用反馈背景与后续边界 |
| [Postgres 演练方案](./15-postgres-rehearsal.md) | M7.4.2 CI service、迁移 / 核心 e2e 草案与未验证项 |

## 使用规则

1. 设计文档只写“为什么、做什么、怎么做”，不写当前进度。
2. 新需求先改 `01-requirements.md`；架构变更先写 ADR（`03-decisions.md`），再改 `02-architecture.md`。
3. 事实变化时更新 `03-decisions.md` 的“事实修正”表，不把过时说法留在正文。
4. 当前阶段、待办、候选与归档只写在 [docs/plan](../plan/roadmap.md)。
5. 文档之间用相对链接；不要复制大段内容造成多份事实源。
