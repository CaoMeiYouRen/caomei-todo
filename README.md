# caomei-todo

> 自己拥有的个人任务管理器：Microsoft To Do 的精神续作 + AI 原生。
> 当前阶段：**M0 脚手架就绪**（模板与 AI 基建已初始化，2026-12-06）；业务代码按[里程碑](docs/04-roadmap.md)推进。

## 为什么做

- Microsoft To Do 应用将于 **2027-06-30** 全平台退役（含个人账号）；个人账号没有官方替代品，现有任务不会自动迁移。
- 这是 Wunderlist → To Do 之后的**第三次平台迁移**。本次的目标不是"做一个更好的待办"，而是消除再次被平台锁定的可能。
- 现有开源替代（Vikunja、Todoist、Super Productivity、Tasks.org + CalDAV）已能覆盖大部分需求。本项目只在两点上做差异化：**复刻 To Do 的具体交互**，以及**把 AI 当作可被指派的执行者**。

如果这两点最终不成立，应当停止自研，改用 Vikunja + CalDAV。退出条件写在[立项文件](docs/00-charter.md)第 3 节。

## 文档

| 文档 | 内容 |
| --- | --- |
| [立项文件](docs/00-charter.md) | 定位、目标与非目标、平台边界、成功判据、退出条件、风险 |
| [需求与验收](docs/01-requirements.md) | 需求编号、验收要点、To Do 字段映射、待定项 |
| [技术架构](docs/02-architecture.md) | 选型、数据模型、同步、提醒、MCP、日历、备份、部署、测试 |
| [决策记录](docs/03-decisions.md) | ADR、事实修正、置信度与待验证清单 |
| [里程碑](docs/04-roadmap.md) | M0–M5 的范围、依赖、验收与停止点 |
| [Microsoft To Do 迁移调研](docs/05-migration-microsoft-todo.md) | Graph API 可行性、字段映射、限制与支持建议 |
| [caomei-ui 重新评估](docs/06-caomei-ui-reevaluation.md) | 1.6.0 的移动组件、手势与列表、虚拟列表、主题与剩余缺口 |
| [Microsoft To Do 功能与视觉对标](docs/07-microsoft-todo-parity.md) | 核心功能盘点、最小替代集 P0、样式基线与差距 |
| [UI 设计审计](docs/08-ui-design-audit.md) | 设计阶段的 blocker / warning、证据与修复闭环 |
| [规范索引](docs/standards/index.md) | AI 协作、开发、测试、Git、安全、审计等项目规范 |
| [AGENTS.md](AGENTS.md) | 本项目的 AI 行为准则与开发约定 |

## 开发

```bash
pnpm i              # 安装依赖
pnpm dev            # 开发服务器
pnpm build          # 生产构建
pnpm lint:check     # ESLint
pnpm lint:css:check # Stylelint
pnpm lint:md:check  # lint-md
pnpm typecheck      # 类型检查
pnpm test           # Vitest
pnpm check          # 全量质量门
```

- 开发基线：Node.js `>=22`（`.nvmrc` 为 26.13.1）、pnpm 11。
- 容器：`docker compose up -d --build`；SQLite 数据卷挂到 `/data`。
- 未经用户明确要求不推送；CI 全绿后再考虑 Release。

## AI 协作

- 唯一权威是 [AGENTS.md](AGENTS.md)；平台文件 `CLAUDE.md`、`.github/copilot-instructions.md` 只做适配。
- 技能 / 代理快照在 `.github/skills`、`.github/agents`，由 `CaoMeiYouRen/cmyr-skills-agents` 生成；项目差异在 `.ai/overrides/skills`。
- 更新快照：`npx cmyr-template-cli ai-update -p .`。
- 规范与审计：见[规范索引](docs/standards/index.md)与[审计规范](docs/standards/audit.md)。

## 已确认的六项基础决策

| 事项 | 结论 |
| --- | --- |
| 数据库 | 一期仅 SQLite；Postgres / MySQL 二期作为可选 |
| 账号 | 先做本地账号，二期接 caomei-auth OIDC |
| 平台 | Windows / Android / Web 为硬性验收；iOS 尽力而为，不承诺推送到达率 |
| 移动 UI | 应用层实现移动壳；移动端组件优先用 caomei-ui 1.6.0 现成能力，剩余组合缺口再提上游 |
| 许可 | MIT |
| 旧数据 | 尚未导出；先按字段映射设计，导出后再核对 |

## 技术栈（规划）

| 层 | 选型 |
| --- | --- |
| 前端 | Nuxt 4 + Vue 3 + TypeScript + caomei-ui `^1.6.0`（不再引入 PrimeVue） |
| PWA / 离线 | `@vite-pwa/nuxt`、IndexedDB（Dexie）、操作队列 |
| 后端 | Nitro（Docker 自托管），Zod 校验 |
| 数据 | TypeORM；一期仅 SQLite（better-sqlite3，WAL）；二期 Postgres / MySQL |
| 提醒 | 服务端计算 + 外部 cron 触发 + 幂等 claim + Web Push / push-all-in-one 降级 |
| AI | `@modelcontextprotocol/server` 2.x 自建 MCP（stdio + HTTP），薄客户端访问 REST API |
| 互操作 | ICS 导出先行，CalDAV VTODO 分级推进（见架构文档） |
| 部署 | 单镜像 Docker + 反向代理（HTTPS 必需），卷 `/data` |
| 质量 | ESLint / stylelint / lint-md / `tsc --noEmit` / Vitest / Playwright / 构建 |

## 下一步

1. 跑一次 Microsoft Graph 迁移 spike（个人账号 + 只读应用），确认字段映射；官方导出工具发布后补差异。
2. 按[里程碑](docs/04-roadmap.md)完成 M0 剩余骨架（本地账号、SQLite / TypeORM、PWA、Docker、基础布局）；M1 以 [To Do P0 清单](docs/07-microsoft-todo-parity.md)为对齐基线。
3. 任何架构改动先写 ADR，再改[技术架构](docs/02-architecture.md)。
