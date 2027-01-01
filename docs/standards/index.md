# 项目规范索引

> 版本：v2.14 │ 日期：2027-01-02
> 本文是 AI 与人类协作的规范入口；`AGENTS.md` 是唯一权威事实源，本文只展开其引用的项目级规则。

## 1. 权威顺序

1. `AGENTS.md` 及其显式引用的 `docs/standards/*`、`docs/design/0*-*.md`。
2. 平台适配文件：`CLAUDE.md`、`.github/copilot-instructions.md`、`opencode.json`。
3. 入口说明：`README.md`、`docs/design/04-roadmap.md` 的导览部分。

平台适配文件只补工具差异、加载顺序与回退路径，不并列定义核心规则。

## 2. 文档地图

| 文档 | 内容 |
| --- | --- |
| [设计参考索引](../design/index.md) | 立项、需求、架构、决策、迁移、To Do 对标与 UI 审计 |
| [立项文件](../design/00-charter.md) | 定位、目标、非目标、成功判据、退出条件 |
| [需求与验收](../design/01-requirements.md) | 需求编号、优先级、验收要点 |
| [技术架构](../design/02-architecture.md) | 选型、数据模型、同步、提醒、MCP、部署 |
| [决策记录](../design/03-decisions.md) | ADR、事实修正、待验证清单 |
| [里程碑](../design/04-roadmap.md) | M0–M11 范围、依赖、验收、停止点 |
| [迁移调研](../design/05-migration-microsoft-todo.md) | Graph 可行性、字段映射、限制 |
| [caomei-ui 评估](../design/06-caomei-ui-reevaluation.md) | 组件库能力、升级注意、剩余缺口 |
| [To Do 对标](../design/07-microsoft-todo-parity.md) | 功能与视觉基线、P0 清单 |
| [UI 设计审计](../design/08-ui-design-audit.md) | 设计阶段 blocker / warning 与修复闭环 |
| [E1 复评结论](../design/14-e1-review.md) | 2026-12-19 用户决定继续自研；使用反馈背景与后续边界 |
| [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md) | M7.4.1 方言清单、阻断与工作量估算 |
| [Postgres 演练方案](../design/15-postgres-rehearsal.md) | M7.4.2 CI service、迁移 / 核心 e2e 草案与未验证项 |
| [阶段索引](../plan/roadmap.md) | 阶段状态索引 |
| [当前阶段待办](../plan/todo.md) | 当前无进行中阶段；M11 已归档（4 / 4）、M10 已归档（6 / 6）与未授权候选入口 |
| [M9 规划依据草案](../plan/drafts/2026-12-24-next-stage-planning.md) | 候选方案、切片、隐私边界与用户裁定记录（M9 已归档 10 / 10；C4–C7 未授权） |
| [下一阶段规划草案（2026-12-25）](../plan/drafts/2026-12-25-next-stage-planning.md) | 候选评估、组合、放弃条件与用户决策记录（M10 已验收归档 6 / 6；K3–K7 仍为未授权候选） |
| [下一阶段规划草案（2026-12-30）](../plan/drafts/2026-12-30-next-stage-planning.md) | 候选评估与用户 A + B26 决策记录（M11 已于 2026-12-30 验收归档 4 / 4；K3–K7 仍未授权） |
| [下一阶段规划评估与用户裁定（2026-12-31）](../plan/drafts/2026-12-31-next-stage-planning.md) | 2026-12-31 用户裁定与全轨道规划：K3 取消、K4 延后、K5 双轨独立设计、K6 PostgreSQL+MySQL 兼容路径、K7 管理后台/SMTP/开放注册关系评估，含 §8 全轨道统一排期（均未登记阶段、未授权实现） |
| [离线优先、Windows / Android 客户端与账号模型评估（2026-12-31）](../plan/drafts/2026-12-31-offline-windows-android-evaluation.md) | 只读评估与设计讨论：现状盘点、目标边界、本地存储 / 备份 / 加密、身份 / 账号绑定、离线提醒 / 同步冲突、壳层 / 迁移回滚、收束摘要 §19、方案 D 两形态 / 独立产品评估 §20、D 选定后的 P0-D 架构与平台可行性 §21 及 Q35–Q40 确认记录 §21.8；当前继续方案 C，P0-D 未授权（仅设计），B48–B51 未排期未授权（B51 已选方向待 P0 授权） |
| [维护者 CLI 指南](../guides/user-maintenance.md) | 只读盘点 / 禁用启用 / 撤销会话 / 重置密码 / 软删除边界命令、输出字段、退出码、确认契约与安全边界 |
| [Backlog](../plan/backlog.md) | 未授权候选、长期主线与冻结项 |
| [待办归档](../plan/todo-archive.md) | 已收口阶段的索引 |
| [真实环境 runbook](../guides/real-environment-runbook.md) | B03 / B18 / B19 / B25 / B27（K4 延后）与 B15 / B17 历史步骤（2026-12-31 已取消）的可复跑步骤与判定 |
| [验收证据模板](../guides/acceptance-evidence-template.md) | 截图 / 日志 / 计数的命名与归档结构 |
| [边界测试数据生成器](../guides/boundary-fixture.md) | B44 / U1.1 固定 seed 合成 fixture、场景元信息与安全边界 |

## 3. 规范文件

| 文件 | 管什么 |
| --- | --- |
| [ai-collaboration.md](./ai-collaboration.md) | 任务开局、PDTFC、角色矩阵、交接与 Review Gate |
| [ai-governance.md](./ai-governance.md) | 全局技能 / 代理、覆盖层、校验与兜底、审计节奏、上游反馈 |
| [development.md](./development.md) | TypeScript、Nuxt、Vue、样式、数据与校验约定 |
| [testing.md](./testing.md) | Vitest / Playwright、核心用例与质量门 |
| [git.md](./git.md) | 分支、提交、推送与破坏性变更 |
| [security.md](./security.md) | 密钥、鉴权、MCP、提醒、备份与日志 |
| [documentation.md](./documentation.md) | 文档事实源、ADR、变更记录与链接 |
| [planning.md](./planning.md) | 规划载体、准入、双轴优先级、阶段粒度与归档 |
| [audit.md](./audit.md) | 安全 / UI 审计等级、周期、证据与门禁 |

## 4. 常用命令

```bash
pnpm dev            # 开发服务器
pnpm build          # 生产构建
pnpm lint           # ESLint（自动修复）
pnpm lint:check     # ESLint（只检查）
pnpm lint:css       # Stylelint（自动修复）
pnpm lint:css:check # Stylelint（只检查）
pnpm lint:md        # lint-md（自动修复）
pnpm lint:md:check  # lint-md（只检查）
pnpm typecheck      # vue-tsc 类型检查
pnpm test           # Vitest
pnpm check          # 上述质量门的串联
```

## 5. 当前阶段

项目当前**无进行中阶段**。M11 本地数据生命周期与备份恢复补强已于 2026-12-30 验收归档（4 / 4；用户选择 A + B26：K8.1 / K8.2 / K8.3 / B26），见 [M11 验收](../audits/2026-12-30-m11-acceptance.md)、[M11 归档](../plan/archive/todo-archive-phases-m11.md)、[当前阶段待办](../plan/todo.md) 与 [2026-12-30 规划草案](../plan/drafts/2026-12-30-next-stage-planning.md)。2026-12-31 用户裁定与 K5 / K6 / K7 评估见 [2026-12-31 规划评估与裁定](../plan/drafts/2026-12-31-next-stage-planning.md)（K3 取消、K4 延后；按用户后续指示含 §8 全轨道统一排期；K5 / K6 / K7 均未创建阶段、未授权实现）。M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收归档（6 / 6），摘要见 [M10 验收](../audits/2026-12-26-m10-acceptance.md)；M9 导入落地与多端体验收尾已于 2026-12-25 验收归档（10 / 10；M9.1.5 / C1-R.4 依据用户本机确认，仓库未独立复核真实计数 / 备份回滚 / 幂等重跑细节），见 [M9 验收](../audits/2026-12-25-m9-acceptance.md)。M0–M11 均已归档，入口见 [阶段索引](../plan/roadmap.md)；K5 / K6 / K7 等未授权候选见 [Backlog](../plan/backlog.md)。任何实现工作先按 [规划规范](./planning.md) 登记与授权。