<h1 align="center">
  <img src="public/brand/mark-192.png" width="44" height="44" alt="">
  caomei-todo
</h1>
<p align="center">
  <strong>自己拥有的个人任务管理器 · Microsoft To Do 的精神续作 · AI 原生</strong>
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/github/package-json/v/CaoMeiYouRen/caomei-todo.svg" />
  <a href="https://github.com/CaoMeiYouRen/caomei-todo/actions?query=workflow%3ATest" target="_blank">
    <img alt="GitHub Workflow Status" src="https://img.shields.io/github/actions/workflow/status/CaoMeiYouRen/caomei-todo/test.yml?branch=master" />
  </a>
  <img src="https://img.shields.io/badge/node-%5E22.13.0%20%7C%7C%20%3E%3D24-blue.svg" />
  <img src="https://img.shields.io/badge/status-M11%20archived-blue.svg" />
  <a href="https://github.com/CaoMeiYouRen/caomei-todo/graphs/commit-activity" target="_blank">
    <img alt="Maintenance" src="https://img.shields.io/badge/Maintained%3F-yes-green.svg" />
  </a>
  <a href="https://github.com/CaoMeiYouRen/caomei-todo/blob/master/LICENSE" target="_blank">
    <img alt="License: MIT" src="https://img.shields.io/github/license/CaoMeiYouRen/caomei-todo?color=yellow" />
  </a>
</p>

> 一个自己拥有、可自托管、AI 原生的个人任务管理器。目标不是做一个“更好的待办”，而是在 Microsoft To Do 退役后，把任务数据、提醒与自动化重新握在自己手里。

## ⚠️ 当前状态

项目已完成 **M11 本地数据生命周期与备份恢复补强** 并于 2026-12-30 验收归档（4 / 4；M11.1 备份恢复与清理残余补完 1 / 1 + M11.2 `change_log` 保留清理 1 / 1 + M11.3 提醒投递记录分页 2 / 2；组合 A + B26：K8.1 + K8.2 + K8.3 / B26）。当前无进行中阶段；M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收归档（6 / 6；组合 A：K1 + K2 核心，B26 后置）；M9 导入落地与多端体验收尾已于 2026-12-25 验收归档（10 / 10；C1-R 导入落地 + C2 多端同步与体验 + U1 边界测试生成器 / UI 小包），M9.1.5 / C1-R.4 真实样本本地演练由用户 2026-12-25 确认本机已完成并可用（仓库 / AI 未独立复核真实计数 / 备份回滚 / 幂等重跑细节，未编造脱敏计数）；M8 数据迁入与边界收口已于 2026-12-24 验收并归档（12 / 12）；M0–M11 均已按边界归档。K1.3 匿名化 / 物理清理已于 2026-12-29 单独授权完成；2026-12-31 用户裁定：K3 跨机器备份 / 恢复与 72h soak 取消，K4 真机与互操作验收延后（仅保留未来 Android / Windows 有限评估），K5 必须做并拆分为 K5-A 应用内 AI / K5-B 外部 AI MCP/API 独立设计，K6 多实例延后且需先完成 PostgreSQL + MySQL 兼容评估，K7 管理后台 / SMTP / 开放注册关系待评估；已按用户后续要求完成全轨道规划与 §8 统一排期（未授权实现）；详见 [2026-12-31 规划评估与裁定](docs/plan/drafts/2026-12-31-next-stage-planning.md)。

已经落地：

- Nuxt 4 + Vue 3 + TypeScript strict 项目骨架，`caomei-ui 1.9.1` + Pinia + Zod。
- 本地账号：better-auth 邮箱密码登录 / 注册 / 会话、首用户 CLI、全局路由守卫。
- SQLite / TypeORM：WAL、migration、`/api/health`、`VACUUM INTO` 备份脚本。
- PWA：manifest、图标、Service Worker、断网回退 `/offline`。
- 基础壳层：桌面侧栏、移动 NavBar / Tabbar / Drawer / ActionSheet。
- M1：列表 / 任务 / 步骤 / 标签 / 智能清单 / 搜索 / 排序 / 批量 / 回收站；RRULE + occurrence；增量同步与离线 outbox；JSON / ICS 导出。
- M2：服务端提醒物化、内部 tick + claim、Web Push、外部通道、测试提醒与投递记录、每日 Markdown 镜像。
- M3：agent principal 与 token、指派 / 重派 / 驳回、上下文快照脱敏、`ai_runs` 成本与月度预算、产出物与 `/ai/review` 人工验收、7 个 MCP 工具（stdio + HTTP）与审计。
- M4：日历网格与事件、ICS 导入 / 导出、我的一天的建议、快速添加识别、移动壳与 200% 缩放基线。
- M5：列表成员与邀请、三档权限、共享指派与“分配给我”、共享通知、共享审计、附件、zh-CN / en-US、回收站与附件清理、共享性能基准。
- 个人中心：头像上传 / 移除、显示名称、邮箱验证状态、修改密码。
- Docker：`.output` 运行时、健康检查、`/data` 数据卷、cron 提醒容器。
- 视觉基线：任务行 / 列表头 / 详情 / 应用壳 / 提醒卡片 / AI 验收，亮暗 × 320–1440+。
- AI 协作基建与质量门：`AGENTS.md`、全局技能 / 代理与项目覆盖层、`docs/standards`、ESLint / Stylelint / lint-md / typecheck / test / e2e / visual / build。

阶段进展：

- M8 数据迁入与边界收口（已归档 12 / 12）：C3 前置已闭环（Docker 发布成功、CodeQL / Dependabot open 0、PR #3 已合并、issue #1/#2 已关闭）+ C1 Microsoft To Do 一次性只读迁入（CLI、字段映射、重复规则、幂等 import-map、dry-run、测试与文档；真实账号设备码登录与人工样本核对 2026-12-24 验收通过）。
- M9 导入落地与多端体验收尾（已归档 10 / 10，2026-12-25）：C1-R 本地 apply CLI、备份 / 幂等 / 回滚 / 报告；C2 多端同步与体验；U1 B44 生成器 / UI 小包。M9.1.5 / C1-R.4 依据用户本机确认，仓库未独立复核真实计数 / 备份回滚 / 幂等重跑细节。
- M10 实例维护者 CLI 与测试基建（已归档 6 / 6，2026-12-26）：组合 A（K1 维护者 CLI + K2 测试基建与文案回归核心；B26 后置）；只读盘点 / 禁用启用与撤销会话 / 重置密码与软删除边界、E2E 工作流漂移机检、hydration 等待限额迁移、en-US 长文案真实 Chromium 回归；见 [维护者 CLI 指南](docs/guides/user-maintenance.md)。
- M11 本地数据生命周期与备份恢复补强（已归档 4 / 4，2026-12-30）：组合 A + B26（K8.1 备份恢复补完 + K8.2 `change_log` 保留清理 + K8.3 / B26 投递记录分页）；见 [M11 验收](docs/audits/2026-12-30-m11-acceptance.md)。

> 路线图与验收见 [M0–M11 里程碑](docs/design/04-roadmap.md) 与 [阶段索引](docs/plan/roadmap.md)。未发布版本不保证数据兼容。

## 为什么做

- Microsoft To Do 将于 **2027-06-30** 全平台退役，个人账号没有官方替代品，现有任务不会自动迁移。
- 这是 Wunderlist → To Do 之后的**第三次平台迁移**。本次目标不是“再换一个 SaaS”，而是消除再次被平台锁定的可能。
- 本项目只在两点上做差异化：**复刻 To Do 的具体交互**，以及**把 AI 当作可被指派的执行者**。其余能力尽量用成熟方案。

如果这两点最终不成立，应当停止自研，改用 Vikunja + CalDAV。退出条件见[立项文件](docs/design/00-charter.md)第 3 节。

## ✨ 目标能力

- **To Do 核心替代**：列表 / 分组 / 步骤 / 备注 / 重要 / 到期 / 重复 / 标签 / 搜索 / 排序 / 我的一天 / 智能清单。
- **低摩擦捕获**：列表底部连续添加、基础自然语言日期、应用内快捷键。
- **可靠提醒**：服务端计算、发送前 claim、多通道、失败重试与人工升级。
- **数据主权**：一期 SQLite 单文件、软删除 + 回收站、JSON / ICS 导出、`sqlite3 .backup` 备份。
- **AI 原生但可控**：MCP 薄客户端调用 REST API，agent 不能直接把任务置为完成，必须经过 `awaiting_human`。
- **桌面 + 移动**：桌面三栏、移动单栏；`caomei-ui` 组件库，不复制私有组件。

## 🧱 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Nuxt 4 + Vue 3 + TypeScript strict + caomei-ui `^1.9.1` |
| 状态 | Pinia |
| 样式 | SCSS + BEM + CSS 变量（不使用 Tailwind / UnoCSS） |
| 后端 | Nitro Server Routes |
| 数据 | TypeORM + SQLite（better-sqlite3，WAL）；二期可选 Postgres / MySQL |
| 校验 | Zod（API / 表单 / MCP 共用 schema） |
| 提醒 | 服务端计算 + 外部 cron + 幂等 claim + Web Push 降级 |
| AI | `@modelcontextprotocol/server` 2.x，自建 MCP（stdio + HTTP） |
| 部署 | Docker + 反向代理（HTTPS 必需），数据卷 `/data` |
| 质量 | ESLint / Stylelint / lint-md / vue-tsc / Vitest / GitHub Actions；Playwright 于 M0.4 接入 |

## 🚀 快速开始

### 环境要求

- Node.js **^22.13.0 || >=24**（推荐 24 LTS，版本以 `.nvmrc` 为准；受 caomei-ui 1.9.1 engines 约束）
- pnpm 11（版本以 `package.json` 的 `packageManager` 为准）
- 可选：Docker / Docker Compose

### 安装与开发

```bash
git clone https://github.com/CaoMeiYouRen/caomei-todo.git
cd caomei-todo

pnpm install
cp .env.example .env
# Docker 部署时附件与证据目录由 compose 固定为 /data/attachments 与 /data/artifacts；
# .env 中的相对路径只用于本机 pnpm dev。
# 编辑 .env，至少设置 SESSION_SECRET 与 DATABASE_URL

pnpm user:create --email admin@example.com --password 'change-me-please' --name Admin
pnpm dev
```

访问 <http://localhost:3000>。数据库为空时该命令创建首用户；`ALLOW_REGISTRATION=false` 时后续注册关闭。

### 质量门

```bash
pnpm ai:check       # AI 资产全局 / 覆盖层 / 项目结构校验
pnpm lint:check     # ESLint
pnpm lint:css:check # Stylelint
pnpm lint:md:check  # lint-md
pnpm typecheck      # Nuxt / vue-tsc
pnpm test           # Vitest
pnpm build          # 生产构建
pnpm check          # 以上串联
```

## 🐳 部署

> 完整步骤、环境变量表、反向代理、备份与升级见 [部署指南](docs/guides/deployment.md)。下面只保留最短路径。

每次发布同时推送到三个 registry，tag 为 `latest`、`YYYY-MM-DD` 与 `sha-<短提交>`：

| Registry | 镜像 |
| --- | --- |
| Docker Hub | `caomeiyouren/caomei-todo` |
| GitHub Container Registry | `ghcr.io/caomeiyouren/caomei-todo` |
| 阿里云 ACR | `registry.cn-hangzhou.aliyuncs.com/caomeiyouren/caomei-todo` |

镜像以非 root 用户（UID/GID 1001）运行。首次 `docker run` 前先准备数据目录并授权：

```bash
mkdir -p data
sudo chown -R 1001:1001 data
```

```bash
docker pull caomeiyouren/caomei-todo:latest
docker run -d --name caomei-todo \
  --restart always \
  -p 3000:3000 \
  -v "$PWD/data:/data" \
  -e APP_URL="https://todo.example.com" \
  -e SESSION_SECRET="<至少 32 字符>" \
  -e CRON_SECRET="<至少 16 字符>" \
  -e MCP_TOKEN_PEPPER="<至少 32 字符>" \
  -e MARKDOWN_MIRROR_PATH=/data/tasks.md \
  caomeiyouren/caomei-todo:latest
```

生产环境建议钉具体 tag（`sha-<短提交>` 或日期）而不是 `latest`，便于回滚。

生产使用预构建镜像。Compose 默认拉取 `caomeiyouren/caomei-todo:latest`（可用 `CAOMEI_TODO_IMAGE` 覆盖），挂载 `./data`，并通过 `env_file` 把 `.env` 注入容器：

```bash
cp .env.example .env   # 首次部署；至少设置 APP_URL / SESSION_SECRET / CRON_SECRET
docker compose pull
docker compose up -d
```

本地需要自行构建时，叠加 build 覆盖文件：

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

- 默认监听 `3000`；SQLite 数据落 `/data`，Compose 挂载 `./data`。
- `APP_URL` 必须是对外 HTTPS origin，且与浏览器地址栏一致；Compose `environment` 会覆盖 `.env` 中的同名开发值。
- 生产环境必须设置 `APP_URL`、`SESSION_SECRET` 与 `CRON_SECRET`，并通过反向代理启用 HTTPS。
- 空库首次注册始终允许；打开 `/register` 创建首用户后，`ALLOW_REGISTRATION=false` 会关闭后续注册。镜像内没有 `pnpm user:create`。
- Web Push 需要 `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`；外部通道配置需要 `ENCRYPTION_KEY`。
- MCP / AI 需要 `MCP_TOKEN_PEPPER`（至少 32 字符）；`MCP_HTTP_BASE` 缺省用 `APP_URL`；模型单价可用 `AI_PRICING_JSON` 覆盖。
- 生产环境 MCP HTTP 必须走 HTTPS（localhost 例外）。
- `cron` 服务每分钟调用 `/api/internal/tick`；没有 cron 时提醒、清理、共享通知和 Markdown 镜像都会停。
- 备份使用 `sqlite3 .backup` 或 `VACUUM INTO`，不要裸拷 WAL 数据库文件；运行时镜像内没有 `pnpm db:backup`，请用宿主机 `sqlite3` 或从源码仓库执行。`pnpm db:backup -- <target>` 会同时记录清单（库、附件、列表背景）。
- 需要临时回退到 root 启动（如旧卷权限来不及迁移）：`docker run --user root ...` 或回退上一个镜像 tag；回退后注意尽快迁移卷权限。
- 恢复用 `pnpm db:restore -- <backup> --to <目录> [--force]`：先校验备份完整性、表结构与计数，再全量校验每条附件 / 背景记录的路径边界，最后换入；换入失败会自动把旧目标移回原位。
- 部署细节见[部署指南](docs/guides/deployment.md)与[技术架构 §14](docs/design/02-architecture.md#14-部署)。

## 📚 文档

| 文档 | 内容 |
| --- | --- |
| [设计参考](docs/design/index.md) | 立项、需求、架构、决策、迁移、To Do 对标与 UI 审计 |
| [立项文件](docs/design/00-charter.md) | 定位、目标与非目标、平台边界、成功判据、退出条件 |
| [需求与验收](docs/design/01-requirements.md) | 需求编号、验收要点、To Do 字段映射、待定项 |
| [技术架构](docs/design/02-architecture.md) | 选型、数据模型、同步、提醒、MCP、日历、备份、部署 |
| [决策记录](docs/design/03-decisions.md) | ADR、事实修正、置信度与待验证清单 |
| [里程碑](docs/design/04-roadmap.md) | M0–M11 的范围、依赖、验收与停止点 |
| [迁移调研](docs/design/05-migration-microsoft-todo.md) | Graph API 可行性、字段映射、限制 |
| [caomei-ui 评估](docs/design/06-caomei-ui-reevaluation.md) | 1.6.0 基线 → 1.9.1 复核、升级注意、剩余缺口 |
| [To Do 对标](docs/design/07-microsoft-todo-parity.md) | 功能与视觉基线、P0 清单 |
| [UI 设计审计](docs/design/08-ui-design-audit.md) | 设计阶段 blocker / warning、证据与修复闭环 |
| [部署指南](docs/guides/deployment.md) | Docker Compose、环境变量、反向代理、备份、升级与排障 |
| [边界测试数据生成器](docs/guides/boundary-fixture.md) | B44 / U1.1 固定 seed 合成 fixture、场景元信息与安全边界 |
| [维护者 CLI 指南](docs/guides/user-maintenance.md) | 只读盘点 / 禁用启用 / 撤销会话 / 重置密码 / 软删除边界、输出字段、退出码、确认契约与安全边界 |
| [规范索引](docs/standards/index.md) | 协作、开发、测试、Git、安全、审计、规划规范 |
| [规划索引](docs/plan/roadmap.md) | 阶段状态、当前待办与 Backlog |
| [下一阶段规划草案（2026-12-25）](docs/plan/drafts/2026-12-25-next-stage-planning.md) | M10 规划依据与归档记录（2026-12-26 已验收归档 6 / 6）；K3–K7 仍为未授权候选 |
| [下一阶段规划草案（2026-12-30）](docs/plan/drafts/2026-12-30-next-stage-planning.md) | M11 规划依据与归档记录（2026-12-30 已验收归档 4 / 4）；K3–K7 仍为未授权候选 |
| [下一阶段规划评估与用户裁定（2026-12-31）](docs/plan/drafts/2026-12-31-next-stage-planning.md) | 2026-12-31 用户裁定、K5 / K6 / K7 评估与 §8 全轨道统一排期（K3 取消、K4 延后；K5 / K6 / K7 未登记阶段） |

## 🤖 AI 协作

- **唯一权威**：[AGENTS.md](AGENTS.md)。`CLAUDE.md` 与 `.github/copilot-instructions.md` 只做平台适配。
- **技能 / 代理**：canonical 由 [`CaoMeiYouRen/cmyr-skills-agents`](https://github.com/CaoMeiYouRen/cmyr-skills-agents) 维护并全局安装；项目不保留本地副本，差异只在 `.ai/overrides/skills`。
- **校验**：`pnpm ai:check` 调用上游统一 checker（`check-project-ai-assets --skip-global --strict`）；全局安装与校验约定见 [AI 资产治理](docs/standards/ai-governance.md)。
- **协作流程**：PDTFC + Review Gate，见[协作规范](docs/standards/ai-collaboration.md)；审计节奏见[审计规范](docs/standards/audit.md)。
- **不自动推送**：未经维护者明确要求，不执行 `git push`。

## 📂 项目结构

```text
.
├─ app.vue / pages/          # Nuxt 页面
├─ components/               # 应用层组件（M0 起）
├─ layouts/                  # 页面布局（M0 起）
├─ server/                   # Nitro API、数据库、服务
├─ packages/mcp-server/      # stdio MCP server（thin client）
├─ shared/                   # 前后端共享类型与 Zod schema
├─ docs/                     # 设计、决策、规范、规划与审计
│  ├─ design/                # 立项 / 需求 / 架构 / 决策 / 迁移 / UI 设计
│  ├─ standards/             # 项目规范
│  ├─ plan/                  # roadmap / todo / backlog / archive
│  └─ audits/                # 审计摘要
├─ .github/                  # workflows、skills、agents、模板
├─ .ai/                      # AI 资产清单与项目覆盖层
└─ tests/                    # Vitest / Playwright
```

## 🗺️ 路线图

- 当前阶段：**当前无进行中阶段**，见[当前阶段待办](docs/plan/todo.md) 与[阶段索引](docs/plan/roadmap.md)；M11 已于 2026-12-30 验收归档（4 / 4），见 [M11 验收](docs/audits/2026-12-30-m11-acceptance.md) 与 [M11 归档](docs/plan/archive/todo-archive-phases-m11.md)。
- 已归档：M0 脚手架、M1 核心 CRUD、M2 提醒、M3 AI + MCP、M4 互操作与打磨、M5 共享与打磨（均有边界）、M6 对齐补完与本机收口（12 / 12）、M7 质量、发布与回归收口（16 / 16）、M8 数据迁入与边界收口（12 / 12）、M9 导入落地与多端体验收尾（10 / 10）、M10 实例维护者 CLI 与测试基建（6 / 6）、M11 本地数据生命周期与备份恢复补强（4 / 4），见[待办归档](docs/plan/todo-archive.md)。
- M11：本地数据生命周期与备份恢复补强（已归档 4 / 4，2026-12-30；组合 A + B26：K8.1 + K8.2 + K8.3 / B26），见[路线图 §15](docs/design/04-roadmap.md#15-m11-本地数据生命周期与备份恢复补强)。
- M10：实例维护者 CLI 与测试基建（已归档 6 / 6，2026-12-26；组合 A：K1 + K2 核心），见[路线图 §14](docs/design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)。
- M9：导入落地与多端体验收尾（已归档 10 / 10，2026-12-25），见[路线图 §13](docs/design/04-roadmap.md#13-m9-导入落地与多端体验收尾)。
- 二期候选：Postgres / MySQL、OIDC、S3、壳层与 CalDAV，见[路线图 §11](docs/design/04-roadmap.md#11-二期候选m7-之后)；M8 见 [§12](docs/design/04-roadmap.md#12-m8-数据迁入与边界收口)；M9 见 [§13](docs/design/04-roadmap.md#13-m9-导入落地与多端体验收尾)；M10 见 [§14](docs/design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)；M11 见 [§15](docs/design/04-roadmap.md#15-m11-本地数据生命周期与备份恢复补强)。
- 未授权候选与真机 / 跨机器验证：见[Backlog](docs/plan/backlog.md)。

## 🤝 贡献

欢迎贡献、提问或提出新功能。

- 提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与[开发规范](docs/standards/development.md)。
- Bug / 功能请求请使用 [Issues](https://github.com/CaoMeiYouRen/caomei-todo/issues)。
- 安全漏洞请按 [SECURITY.md](SECURITY.md) 私下报告，不要公开 Issue。

## 💰 支持

如果这个项目对你有用，欢迎点一颗 ⭐️，或把它部署起来试用并反馈问题。

## 🌟 Star History

[![Star History Chart](https://api.star-history.com/svg?repos=CaoMeiYouRen/caomei-todo&type=Date)](https://star-history.com/#CaoMeiYouRen/caomei-todo&Date)

## 📝 License

Copyright © 2026 [CaoMeiYouRen](https://github.com/CaoMeiYouRen)。<br />
本项目基于 [MIT](https://github.com/CaoMeiYouRen/caomei-todo/blob/master/LICENSE) 许可开源。

> 本项目与 Microsoft 无关联，不是 Microsoft To Do 的官方替代品或分支；“Microsoft To Do”仅用于说明兼容与迁移目标。

---

本项目由 [cmyr-template-cli](https://github.com/CaoMeiYouRen/cmyr-template-cli) 初始化项目。
