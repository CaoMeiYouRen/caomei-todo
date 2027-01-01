# 下一阶段规划评估与用户裁定（2026-12-31）

> 版本：v0.2 │ 日期：2026-12-31 │ 状态：**用户裁定记录、全轨道规划与统一排期草案；不创建阶段编号、不启动实现、不改变当前无进行中阶段状态**
> 口径：记录用户 2026-12-31 对 K3–K7 候选的裁定；对 K5（拆分为 K5-A / K5-B 两条独立设计）、K6（PostgreSQL + MySQL 兼容路径）、K7（管理后台 / SMTP / 开放注册关系）给出评估与分阶段规划草案，并按用户后续指示「全部进行规划，然后排期」补充 §8 全轨道统一排期（K5-A / K5-B / K6-DB / K7 与 K4 条件轨）。K3 取消、K4 延后；K5 / K6 / K7 均未授权实现。不改 `AGENTS.md`，不读取或写入真实密钥 / `.env` 内容，不 push / 发布。
> 关联：[规划规范](../../standards/planning.md) · [Backlog](../backlog.md) · [当前待办](../todo.md) · [阶段索引](../roadmap.md) · [M11 验收](../../audits/2026-12-30-m11-acceptance.md) · [多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md) · [Postgres 演练方案](../../design/15-postgres-rehearsal.md) · [AI 与 MCP 架构](../../design/02-architecture.md) · [维护者 CLI 指南](../../guides/user-maintenance.md) · [上一版草案](./2026-12-30-next-stage-planning.md)

## 1. 用户裁定记录（2026-12-31）

| 候选 | 原范围（2026-12-30 草案） | 用户裁定 | 当前载体 | 边界 |
| --- | --- | --- | --- | --- |
| K3 | B15 跨机器备份 / 恢复演练 + B17 72 小时 reminder soak 与部署观测 | **取消**（明确不提供该产品能力） | 本草案 §3.1；[Backlog](../backlog.md) 冻结 / 不做 | 不再作为候选或阶段；本地备份 / 恢复（M11.1 / M6.3.1）保留；不删除既有备份文档与历史验收记录 |
| K4 | B03 真机验收 + B18 真实 Web Push / 桌面 Chrome 锁屏 + B25 iOS 主屏 + B27 第三方 ICS + B19 外部通道实发 | **延后**（无 iPhone；外部设备 / HTTPS / VAPID / Thunderbird / Apple 等资源不齐） | 本草案 §3.2；[Backlog](../backlog.md) 各行状态更新 | 不启动；仅保留未来 **Android / Windows 有限范围评估**，不包含 iOS 专项、不伪造设备 / 凭据证据 |
| K5 | B21 真实 MCP 宿主联调 + B22 真实 LLM 运行时与多模型路由（合并为 K5） | **必须做**，但拆分为两条独立设计：**K5-A 应用内内置 AI 功能** 与 **K5-B 外部 AI 通过 MCP/API 调用应用 / 暴露 AI 接口**；时间与设计分开 | 本草案 §4；[Backlog](../backlog.md) B22 → K5-A 方向、B21 → K5-B 方向 | 不启动实现；两条轨道分别走前置条件、设计评审、用户授权和阶段登记；不得合并为一个未拆分的阶段默认上收 |
| K6 | K6 多实例 + Postgres / MySQL + B23 多实例限流与审计分页 | **多实例延后**；但 PostgreSQL 与 MySQL 兼容性目前未完全解决，**若做多实例需先完成数据库兼容**；先评估 / 规划 PostgreSQL + MySQL 兼容路径与所需改造 | 本草案 §5；[Backlog](../backlog.md) B23 延后说明、新增 B47 数据库兼容候选 | 默认仍为 SQLite 单实例（既有 N4）；兼容路径本身不等于启动多实例；不实施、不改依赖 / migration / 配置 |
| K7 | B39 最小管理后台 + B40 邮件服务与账户自助（SMTP）+ 低优先 UI / CalDAV | **待评估**：管理端是否有必要存疑；若开放注册需要邮箱 / SMTP 支撑，可能必须有管理端限制注册——需评估三者关系、方案选项与风险 | 本草案 §6；[Backlog](../backlog.md) B39 / B40 说明更新 | 不启动实现、不引入 SMTP、不开放注册；先由用户选择注册模式与管理端 / 邮件范围 |

- 历史裁定保持不变：N4 默认 SQLite 单实例、不启 Postgres / MySQL / 原生壳层；2026-12-30 选择 A + B26 已完成并归档 M11（4 / 4）；2026-12-29 的 K1.3 匿名化 / 物理清理已完成；2026-12-31 四项界面 / 体验修补已在本地完成（另行记录于 `todo.md`，不影响本草案）。
- 本轮只记录裁定与设计评估：**不创建阶段编号、不改 `todo.md` 当前阶段、不将 K5 / K6 / K7 登记为已授权、不改代码 / 依赖 / 配置 / `AGENTS.md`、不 push / 发布**。
- 2026-12-31 后续指示：用户要求「全部进行规划，然后排期」；K5-A / K5-B / K6-DB / K7 四轨均纳入规划并形成统一排期（§8），K4 保留为条件延后轨，K3 已取消不排期；仍未授权实现、未创建阶段。

## 2. 事实基线（2026-12-31，只读核对）

| 项 | 当前事实 | 来源 / 备注 |
| --- | --- | --- |
| 仓库 / 分支 | `master`；v0.1 评估基线为 `HEAD = origin/master = 9b01cdb`（工作区干净），v0.2 排期更新基于已提交 `a6c82f7` 与本次 8 文件文档改动；最近包含 `40fa64a fix(deps): 修复 ws High 安全告警` 等 | `git fetch` / `git status` / `git log`（只读） |
| 阶段状态 | 当前无进行中阶段；M0–M11 均已验收归档；M11 于 2026-12-30 验收归档（4 / 4；K8.1 + K8.2 + K8.3 / B26） | [M11 验收](../../audits/2026-12-30-m11-acceptance.md) · [阶段索引](../roadmap.md) |
| 2026-12-31 追加修补 | 四项界面 / 体验修补已本地完成并提交（侧栏双高亮、图标对齐、桌面完整创建入口、完成提示音）；不占阶段编号 | [UI 审计摘要](../../audits/2026-12-31-ui-sidebar-create-sound.md) · [待办](../todo.md) |
| AI / MCP 现状 | 已有 `agents` 表与 `/api/agents`、token HMAC / 轮换 / 撤销、scope、月度预算（`null` 不限额 / `0` 禁止）、`ai_runs` 成本、`packages/mcp-server` 的 7 个工具、stdio 与 HTTP `/mcp`、`mcp_requests` 幂等与审计、`/ai/review` 人工验收；**没有真实 LLM 运行时 / provider 调用**（`AI_PRICING_JSON` 仅用于成本单价），MCP 未在 Claude Desktop / Cursor 等真实宿主联调；HTTP `/mcp` 通过 `MCP_HTTP_BASE` / `APP_URL` 回环调用自身 REST，要求服务可达且 HTTPS（localhost 例外） | `server/services/ai/`、`server/services/agents/`、`packages/mcp-server/src/tools.ts`、`server/routes/mcp.ts`、[M3 归档](../archive/todo-archive-phases-m3.md)、[需求 FR-AI](../../design/01-requirements.md) |
| 数据库 / SQLite 依赖 | 25 个 migration；`server/services` / `server/api` / `server/utils` 共 50 个文件、313 处 `.query(`；18 处 `RETURNING`；26 处 `.transaction(`。`server/database/index.ts` 硬编码 `better-sqlite3` 与 SQLite PRAGMA；`shared/validation/env.ts` 只接受 `sqlite://`；better-auth 使用 `node:sqlite` 且启动期 `getMigrations` 注释说明仅内置 Kysely 适配器支持；备份 / 恢复、reset-e2e-db、smoke、Playwright 与集成 boot 固定 SQLite；migration 含 `text PRIMARY KEY`、部分索引、`AUTOINCREMENT`、`CREATE INDEX IF NOT EXISTS`、`integer` 布尔 | [多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md)（2026-12-19 审计为 48 文件 / 291 处；本次只读复算为上述 2026-12-31 数值）· `server/database/` · [Postgres 演练方案](../../design/15-postgres-rehearsal.md) |
| 账号 / 注册 / 邮件现状 | `ALLOW_REGISTRATION` 默认 `false`；空库首用户始终允许注册，之后注册关闭；`/api/setup-status` 与 `/register` 已按此展示；`user:list` / `show` / `disable` / `enable` / `revoke-sessions` / `delete`（软删除）/ `delete --anonymize` / `delete --purge` / `reset-password` 由维护者 CLI 提供；**没有应用内管理后台 / 管理员角色 / impersonation**；没有系统账户 SMTP / 邮箱验证 / 改邮箱 / 找回密码（ADR-037）；提醒通道 `email` 使用 `push-all-in-one CustomEmail` 与每个通道自身 SMTP 配置，仅用于提醒通知，不等同于账号邮件服务；列表邀请码只用于共享列表，不是注册邀请码 | `server/utils/auth.ts`、`server/utils/auth-config.ts`、`server/api/setup-status.get.ts`、`scripts/user-maintenance.ts`、[ADR-037](../../design/03-decisions.md)、[维护者 CLI 指南](../../guides/user-maintenance.md) |
| 外部环境 / 告警 | 无 iPhone、无长期跨机实例 / `CRON_SECRET` 验收环境；未提供 LLM provider / API key / 预算、真实 MCP 宿主、SMTP；2026-12-31 推送时 GitHub 提示默认分支存在 1 个 moderate Dependabot 告警（未在本次规划处理） | 用户裁定（2026-12-31）· `git` / GitHub 推送信息 |

**可复算命令（只读，不读取 `.env` 内容）**：

```bash
git rev-parse HEAD && git status --short && git log --oneline -6
grep -rl '\.query(' server/services server/api server/utils --include='*.ts' | wc -l
grep -rn '\.query(' server/services server/api server/utils --include='*.ts' | wc -l
grep -rn 'RETURNING' server --include='*.ts' | wc -l
grep -rn '\.transaction(' server --include='*.ts' | wc -l
ls server/database/migrations/*.ts | wc -l
cat packages/mcp-server/src/tools.ts | grep "registerTool("
sed -n '1,140p' server/utils/auth-config.ts
```

## 3. K3 取消与 K4 延后

### 3.1 K3 取消（B15 + B17）

- **裁定**：用户 2026-12-31 明确不提供「SQLite 跨机器备份 / 恢复演练」与「72 小时 reminder soak 与部署观测」产品能力；`B15` / `B17` 从短期候选移入 [Backlog](../backlog.md) 的冻结 / 不做区。
- **保留能力**：本地 `db:backup` / `db:restore`、M11.1 的独立 `AVATARS_DIR` / `ARTIFACTS_DIR`、0600/0700 权限、`files.skipped` 告警与 M6.3.1 本机恢复 CLI 继续有效；不删除既有备份与恢复文档、真实环境 runbook 的历史步骤或已完成审计记录。
- **不再承诺**：跨机器恢复演练、长期实例 72h soak、外部观测证据；如未来重启需用户另行明确授权并重新评估，不自动恢复。
- **文档同步**：[真实环境验收 runbook](../../guides/real-environment-runbook.md) 保留历史操作步骤并增加取消说明；[Backlog](../backlog.md) 冻结 / 不做区记录 B15 / B17。

### 3.2 K4 延后（B03 + B18 + B25 + B27 + B19）

- **裁定**：K4 不启动；当前无 iPhone，外部设备 / HTTPS / VAPID / Thunderbird / Apple / 外部通道凭据等资源不齐。原五类验收均保留为 Backlog 延后项，不得以视口模拟、容器或 mock 冒充真机 / 外部验收。
- **未来有限评估范围（不启动）**：仅保留未来 **Android / Windows** 有限范围评估，例如 Android Chrome 的触摸惯性、拖拽、视图缩放、虚拟键盘；Windows 桌面 Chrome / Edge 的桌面 Web Push、锁屏 / 通知可达性（若届时提供 HTTPS + VAPID）与 Thunderbird ICS 导入。iOS 专项（B25、B03 的 iOS 部分）继续延后，无 iPhone 不做。
- **前置条件**：用户提供 Android / Windows 设备与浏览器版本、测试账号 / 目标实例；涉及真实推送需 HTTPS + VAPID 与可接收通知的环境；涉及第三方 ICS 需 Thunderbird / Apple 客户端；涉及外部通道需凭据。任一缺失项在验收中标记 blocked，不编造结果。
- **验收口径（未来启用时）**：每项记录设备 / 系统 / 浏览器版本、复现步骤、Pass / Fail 与脱敏证据；不得读取 / 提交真实 token 或任务正文；发现缺陷另估 1–3 人日修复，不夹带大改。当前不提供可执行验收承诺。

## 4. K5 AI / MCP 双轨独立设计

### 4.1 拆分边界

| 维度 | K5-A 应用内内置 AI 功能 | K5-B 外部 AI 通过 MCP/API 调用应用 / 暴露 AI 接口 |
| --- | --- | --- |
| 谁发起模型调用 | 应用服务端（用户显式操作触发） | 外部 AI 宿主 / 客户端；应用提供 MCP / API 接口与鉴权 |
| 模型 / 密钥归属 | 实例运维者配置的 provider / base URL / API key（环境变量，按用户预算控制） | 外部宿主 / 外部 AI 自带模型与密钥；应用不保存外部模型密钥 |
| 现有基础 | `ai_runs` / 成本 / 预算模型、任务与列表服务、现有 AI 验收页；**没有 provider 调用** | `agents` / token / scope / 7 个 MCP 工具 / stdio + HTTP `/mcp` / `mcp_requests` / 审计；**未做真实宿主联调** |
| 外部前置 | LLM provider / base URL / API key、预算与账单归属、网络与隐私决定 | 真实 MCP 宿主（如 Claude Desktop / Cursor）、HTTPS 可达实例或 stdio 本地运行、agent token、`MCP_TOKEN_PEPPER` |
| 设计 / 时间 | 独立设计文档、ADR、阶段登记与验收；不得与 B 轨道合批 | 独立设计文档、宿主矩阵与阶段登记与验收；不得与 A 轨道合批 |

> 若未来需要把 K5-A 的 AI 能力暴露为外部 API / MCP 工具，属于跨轨道集成，必须另立设计并经用户确认，不在本草案默认纳入。

### 4.2 K5-A 应用内内置 AI 功能

- **目标**：在用户显式操作下，由应用服务端调用可配置的 LLM provider，辅助完成任务（如生成步骤建议、摘要、标签 / 到期建议等）；结果先预览、用户确认后才写入；默认关闭，不自动写任务、不替换既有规则功能（例如快速添加仍保持规则解析，FR-TASK-16 的智能建议仍先规则后 AI）。
- **不做什么**：不做后台无人值守自动改任务；不把模型输出直接当作指令执行；不发送附件正文与疑似密钥；不把 API key 下发前端或写入数据库 / 日志；不承诺多 provider 自动降级（列为条件子项）。
- **分阶段与估算（业余时间口径，未含外部等待）**：

| 阶段 | 内容 | 估算 |
| --- | --- | --- |
| K5-A0 设计与基础契约 | ADR（provider 配置、数据与隐私、成本 / 审计、禁用默认、错误降级）；provider 适配接口（OpenAI-compatible 或其他明确协议，具体协议在 A0 决定）；环境变量白名单（key 仅服务端环境）；明确可发送字段与脱敏复用现有上下文快照规则；量价与预算口径（用户级 / 实例级） | 1–2 人日 |
| K5-A1 单个显式任务助手 | 在任务详情 / 创建页提供 1–2 个显式按钮（如「生成步骤建议」「生成摘要」）：服务端调用 LLM → 返回预览 → 用户确认后写入；取消 / 超时 / 429 / 非法输出不修改数据；请求审计、tokens / 成本记录（不记正文 / key）；不发送附件内容 | 2–4 人日 |
| K5-A2 预算、配额与运维可见性 | 实例 / 用户月度预算硬上限、超限拒绝与提示；调用量与成本可查；配置开关默认关闭；日志脱敏与错误可观测；如保留 `ai_runs` 或新表需 ADR + migration | 1–2 人日 |
| K5-A3（条件）多模型 / 降级 | 仅在 A0–A2 完成且有明确 provider 切换 / 降级需求时评估；无明确需求不启动 | 1–3 人日 |
| 合计 | 核心 A0–A2 约 4–8 人日；含 A3 约 5–11 人日 |  |

- **前置条件 / 外部条件**：
  1. 用户提供或确认 LLM provider（云 API 或本地 OpenAI-compatible 端点）、base URL、模型名、API key 注入方式与预算上限；规划阶段不读取也不测试真实密钥。
  2. 明确隐私边界：同意发送的字段（如任务标题 / 备注 / 步骤，按现有快照脱敏规则裁剪）、不发送附件正文 / 密钥 / 其他用户数据；保留关闭与删除历史调用的策略。
  3. 确认账单归属与月度预算（建议默认关闭、默认低上限、超限拒绝；**禁止**无预算的无限调用）。
  4. 先写 ADR 与安全边界（输入校验、输出仅作为建议、提示注入不触发工具、错误不泄露请求 / 密钥、审计仅摘要）。
- **可证伪验收草案**：
  1. 默认配置关闭时，任意页面操作均不发起外部 LLM 请求（mock fetch 计数为 0）；开启后仅显式操作触发请求。
  2. 使用合成 fixture + mock provider：预览不写库；确认后仅写入用户批准字段；取消 / 超时 / 429 / 非法 JSON / 请求失败均保持原任务数据不变并可重试；请求不包含附件正文、其它用户数据或密钥。
  3. 每次调用记录 actor、模型、tokens、成本与结果摘要；预算超限拒绝新调用且不写业务数据；密钥不出现在响应、日志、客户端 bundle、审计 meta 或测试快照。
  4. 单测覆盖脱敏 / 预算 / 超时 / 错误路径；UI 真实浏览器（亮 / 暗、桌面 / 移动、en-US 长文案）覆盖预览 / 确认 / 失败提示；`pnpm check` 与 `security-guardian` 专项 / 独立 Review Gate Pass。
  5. 真实 provider 冒烟（可选，仅合成数据）：仅在用户提供预算与 key 后执行，记录脱敏请求计数与费用，不纳入 CI 默认门禁；无 key 不得宣称 live 验收通过。
- **风险与停止 / 降级**：费用失控 → 默认关闭 + 月度硬上限 + 每用户速率限制 + 超限拒绝；隐私 / 合规 → 字段白名单 + 脱敏 + 不发附件 + 文档告知；Provider 不可用 / 质量不稳 → 明确错误与重试，不自动写库，严重时保持关闭；提示注入 → 输出仅预览，服务端不把模型输出当作命令；范围膨胀 → 只做显式建议写入，不做后台自治 / 工具调用；无 provider / 预算授权 → 保持未启动，不用 mock 冒充完成。

### 4.3 K5-B 外部 AI 通过 MCP / API 调用应用（外部模型宿主）

- **目标**：让外部 AI 宿主 / 客户端通过稳定的 MCP（stdio / HTTP）与受鉴权的 agent API 调用本应用的任务能力（现有 7 个工具），完成工具发现、鉴权、幂等写、越权拒绝、人工验收与审计；外部 AI 自己承担模型与密钥，本应用不内置模型调用。
- **不做什么**：不在 B 轨道内置 LLM provider；不默认增加 MCP 工具（固定 7 个，新增须另立需求）；不做匿名访问、OAuth 登录或公网无鉴权 API；不把多实例共享限流作前置（单实例限流可验证，跨实例留 K6 / B23）；不做应用内管理后台（管理界面 / CLI 属于单独决策，见 K7）。
- **分阶段与估算**：

| 阶段 | 内容 | 估算 |
| --- | --- | --- |
| K5-B0 契约与宿主兼容性设计 | 固化 MCP/HTTP 契约（7 工具、参数 / 返回、幂等键、agent scope、`/mcp` HTTPS 与回环地址限制、`MCP_HTTP_BASE` / `APP_URL` 部署前提）；确定支持宿主矩阵与 stdio 分发方式；输出安装 / 配置文档与安全说明 | 0.5–1 人日 |
| K5-B1 真实宿主联调 | 在真实 MCP 宿主（Claude Desktop / Cursor 等，按用户可用宿主）验证工具发现、调用、scope 越权拒绝、幂等创建、`tasks_complete` 仅转 `awaiting_human`、token 撤销、审计记录与错误反馈；使用合成任务，留存脱敏证据 | 1–2 人日 |
| K5-B2 外部接口 / agent 运维补强 | 评估并补齐 agent / token 的创建、轮换、撤销与示例文档（可复用现有 `/api/agents`，不默认做管理 UI）；确认限流（进程内）与审计可观测；如仅需文档 / 脚本，保持最小改动；包含外部 API 使用说明与 CORS / CSRF 边界评估（token 认证不作为浏览器 cookie 会话） | 1–2 人日 |
| K5-B3（条件）外部 AI 接口暴露评估 | 仅当用户明确要求外部 AI 调用新增 API / MCP 工具、或将 K5-A 能力暴露为外部接口时单独立项评估（含认证、限流、审计、计费与隐私）；不改变固定 7 工具基线 | 1–2 人日（评估） |
| 合计 | 核心 B0–B2 为 2.5–5 人日；含 B3 评估为 3.5–7 人日 + 外部宿主等待 |  |

- **前置条件 / 外部条件**：
  1. 用户明确可用的真实 MCP 宿主与版本（Claude Desktop / Cursor / 其他，至少 1 个），以及测试账号；本地 stdio 需构建 `packages/mcp-server`，HTTP 需可达 HTTPS 实例（localhost 例外）与 `MCP_TOKEN_PEPPER` 配置。
  2. 合成测试任务 / 列表；不读取真实任务正文、不提交宿主对话或 token 到仓库 / 日志。
  3. 若采用 HTTP MCP，确认 `MCP_HTTP_BASE` / `APP_URL` 能让服务回环访问自身 REST（容器内网络）；若无法回环，需在 B0 设计替代方案（例如同进程 API 适配或明确部署前置），不得临时绕过鉴权。
  4. 外部 API 暴露（B3）需单独产品与安全决策；不能把「已有 7 工具」等同于开放任意 REST 接口。
- **可证伪验收草案**：
  1. 真实宿主（至少 1 个）能发现并列出 7 个工具；调用 `tasks_agenda` / `lists_overview` 返回预期摘要；使用合成任务验证 `tasks_create` 幂等（同一 `clientRequestId` 不重复创建）、`tasks_update` 写 artifacts、`tasks_complete` 只能进入 `awaiting_human`。
  2. 缺失 / 错误 / 已撤销 token 返回 401；scope 不足返回 403；`/mcp` 非 HTTPS 且非 loopback 返回 426；每次调用写入 `mcp_requests` / 审计且不泄露任务正文 / token；越权访问其他 owner 数据被拒绝。
  3. stdio 包构建产物冒烟通过（`pnpm --filter mcp-server build` / 实际产物运行）；HTTP 与 stdio 共用同一工具实现；错误码与恢复提示可操作。
  4. 宿主配置文档、token 生命周期说明、限制（进程内限流、单实例）与审计验证步骤齐全；`pnpm check`、`security-guardian` 专项与独立 Review Gate Pass。
  5. 无真实宿主时仅有 mock / SDK e2e 不等于 B21 / K5-B 验收通过；无外部密钥不得伪造宿主结果。
- **风险与停止 / 降级**：宿主 SDK / transport 变更 → B0 锁定版本与最小契约，真实宿主冒烟；token 泄露 → 只存哈希、可撤销、错误统一 401、日志脱敏；容器回环不可达 → B0 明确部署前置或调整接口边界，不绕过鉴权；scope / 限流不足 → 单实例先验证，多实例依赖 K6 / B23；宿主不可得 → 保持 blocked，不把 mock 当完成；管理 UI 需求 → 转 K7 决策，不在 B 轨道夹带。

### 4.4 双轨独立排期与前置对比

| 轨道 | 前置外部条件 | 无外部条件时可否开始 | 估算 | 建议 |
| --- | --- | --- | --- | --- |
| K5-A 应用内 AI | LLM provider / base URL / API key / 预算 / 隐私决定 | 仅可做 A0 设计与 mock 测试，不能做 live 验收 | 4–8 人日（含 A3 5–11） | 用户提供预算与 provider 后单独设计 / 授权 |
| K5-B 外部 AI MCP / API | 真实 MCP 宿主、HTTPS / stdio 环境、agent token | 仅可做 B0 契约 / 文档与 mock，不能做真实宿主验收 | 2.5–5 人日（含 B3 评估 3.5–7） | 有宿主即可先做；与 A 轨道独立 |

> K5 两条轨道可以先后或并行设计，但必须**各自完成设计 / 登记 / 验收**；不得把「K5 必须做」解释为一个未拆分阶段直接开工。

## 5. K6 数据库兼容路径（PostgreSQL + MySQL，多实例前置）

### 5.1 现状与关键 SQLite 依赖点

基于 [多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md) 与 2026-12-31 只读复算（25 个 migration、50 文件 / 313 处 raw `.query(`、18 处 `RETURNING`、26 处 `.transaction(`）：

| 编号 | 依赖点 / 阻断 | 现状证据 | 兼容要求 |
| --- | --- | --- | --- |
| F1 | 驱动、连接、env、better-auth | `server/database/index.ts` 硬编码 `better-sqlite3` 与 PRAGMA；`shared/validation/env.ts` 只允许 `sqlite://`；`server/utils/auth.ts` 使用 `node:sqlite`；`server/plugins/auth.ts` 启动迁移注释仅内置 Kysely 适配器支持 | 按 URL 选择驱动（`sqlite://` / `postgres://` / `mysql://`）；连接池 / 健康检查；better-auth 对应数据库适配器与 schema 迁移验证；SQLite 默认路径零回归 |
| F2 | 占位符与 raw SQL | 50 文件 313 处 `.query(`，全部 `?` 占位符与动态表名 / 列名 / `IN (...)` 拼接；TypeORM raw query 不自动改写 `$n` | repository / dialect 层统一改写占位符与标识符白名单；禁止业务层拼方言 SQL |
| F3 | `RETURNING` | 18 处写操作依赖返回行（列表邀请 / 成员、偏好、trash 清理等） | 方言能力开关；以影响行数 / 预查 ID / 方言 fallback 替代；MySQL 8 不支持 `RETURNING` |
| F4 | upsert / 唯一冲突 | 多处 UPDATE-then-INSERT + catch；Postgres 事务内唯一冲突会中止事务，后续查询不可继续 | 显式 upsert（SQLite / Postgres `ON CONFLICT`、MySQL `ON DUPLICATE KEY`）或 savepoint / 事务外补偿；统一唯一冲突判别 |
| F5 | DDL / 类型 / 索引 | 25 migrations 使用 `text PRIMARY KEY`、部分索引、`AUTOINCREMENT`、`CREATE INDEX IF NOT EXISTS`、`integer` 布尔、双引号标识符；MySQL 有 TEXT 主键 / 索引长度、CHECK、collation 限制 | 按方言分支新增升级迁移（不改已发布 migration 语义）：ID / 短键 `varchar(n)`、identity / 自增、部分索引改复合索引、布尔与 CHECK、索引预检、字符集 / collation 明确 |
| F6 | 事务与并发 | 26 处 `.transaction(`；默认列表计数、复制列表上限、任务排序、提醒物化、due occurrence、推送订阅、同步先查后写等依赖 SQLite 单写者语义 | 唯一约束 + 原子 upsert；`SELECT ... FOR UPDATE` / advisory lock / 重试策略；明确 READ COMMITTED 下的不变量测试 |
| F7 | 返回形态与查询语义 | `COUNT` / `SUM` 在 Postgres / MySQL 可能返回字符串；布尔 0/1 / true-false 混用；LIKE 大小写（Postgres 区分 / SQLite ASCII 不区分）；排序 collation；`real` 金额精度 | 统一 `Number(...)` / 布尔 / 大小写 / 金额类型与排序规则；repository 输出归一；时间仍按 UTC ISO 文本或明确方言存储策略 |
| F8 | 脚本、测试、部署 | `backup-database.mjs` / `restore-database.mjs`、`reset-e2e-db.mjs`、`smoke-app.mjs`、集成 `boot.ts`、Playwright 配置、migrations 单测固定 SQLite / `PRAGMA` / `sqlite_master` | 测试数据库工厂、备份恢复按方言分支（`pg_dump` / `pg_restore` / `mysqldump`）、CI service / compose 可选 profile；SQLite 默认不变 |
| F9 | 多实例部署边界 | SQLite 单文件 + 本地附件 / 头像 / 背景；SSE 单实例内存总线；限流进程内；定时 tick / 备份假设单写者 | 共享数据库只是第一步；还需共享文件 / 对象存储、SSE 跨实例广播、共享限流 / 审计（B23）、调度互斥；未决前不启动多实例 |
| F10 | 文档 / schema 一致性 | 架构 §5.7 的二期清单与当前迁移存在差异（text 主键 / 部分索引 / AUTOINCREMENT 等） | 兼容实现前先更新 ADR 与架构事实修正；以实际迁移与测试为准 |

### 5.2 兼容路径目标架构（提案，不实施）

- **默认边界**：默认运行时仍是 SQLite 单实例（N4 不变）；兼容路径作为后续可选能力，不因「支持 Postgres / MySQL」默认切换数据库或改变 Docker 默认。Postgres / MySQL 的具体支持级别（运行时多驱动 vs 仅迁移路径）由用户决定。
- **分层**：新增数据库适配层 / repository（`server/database/` + `server/repositories/`）封装：
  - 驱动工厂：按 `DATABASE_URL` 选 `better-sqlite3` / `pg` / `mysql2`，连接池 / 事务 / PRAGMA 差异集中处理；
  - 查询执行器：占位符改写、affected / 计数 / 布尔 / 金额归一、identifier quote、方言能力标志（`supportsReturning` / `supportsPartialIndex` / `upsertSql` 等）；
  - 迁移管理：保留 25 个已发布 SQLite migration 路径；按方言新增升级脚本或统一 schema builder 生成；空库迁移与重复启动幂等；
  - better-auth：独立适配与 schema 迁移验证，不与业务 repository 混写。
- **迁移策略**：不直接修改已发布 SQLite migration 语义；新增方言分支 / 兼容 migration；迁移前备份与回滚方案；SQLite → 新库数据迁入（导出 / 导入或专用迁移脚本）单独立项验收。

### 5.3 分阶段改造路径与估算

> 估算沿用并细化 [多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md) §5.1（原估 Postgres 13–23 人日、MySQL 追加 4–7 人日，未单列设计阶段）；本表单列 P0 设计 / 预研后 Postgres 为 14–25 人日、含 MySQL 为 18–32 人日；含实现、常规测试与文档，不含学习 / 评审缓冲与外部数据库运维，不构成工期承诺。

| 阶段 | 工作包 | 主要交付 / 关键改造 | 估算（人日） |
| --- | --- | --- | --- |
| K6-DB P0 | 设计 / 预研与契约 | ADR（支持的数据库、默认边界、何时启用多实例）；方言能力矩阵；better-auth 1.7.29 对 Postgres / MySQL 的实际适配与迁移 spike（以锁定版本实测验证）；依赖决策（`pg` / `mysql2`）与回滚；验收 / 测试矩阵 | 1–2 |
| K6-DB P1 | 驱动 / 环境 / 基础设施 | 驱动工厂、`DATABASE_URL` 校验、连接池、健康检查、PRAGMA 条件化；测试数据库工厂 / 清理脚本 / 备份恢复抽象；可选 compose profile / CI service 草案（基于 `postgres-rehearsal.yml.draft`） | 3–6 |
| K6-DB P2 | 查询适配 / repository | 分批迁移 50 文件 / 313 处 raw SQL 到 repository / 适配层；`?` → `$n` 或参数适配；18 处 `RETURNING` 收敛；upsert / 唯一冲突 / 布尔 / 计数 / 金额 / LIKE / 排序语义归一 | 4–7 |
| K6-DB P3 | 并发与迁移 | 26 处事务路径审查与锁 / 唯一约束 / 重试 / 不变量测试；25 migrations 方言分支与 DDL（ID / 索引 / 自增 / 布尔 / CHECK / collation）；空库与升级幂等 | 4–7 |
| K6-DB P4 | Postgres 集成 / 演练 | 真实 Postgres service CI / 本地服务：空库迁移、核心集成、E2E smoke、SQLite → Postgres 数据往返、`pg_dump` / `pg_restore` 演练、文档与证据 | 2–3 |
| K6-DB P5 | MySQL 兼容追加 | `text` 主键 → `varchar(n)` / 索引长度、部分索引改复合索引、`CREATE INDEX IF NOT EXISTS` 适配、CHECK / 字符集 / collation、无 `RETURNING` 重写、MySQL 集成 / 备份恢复演练 | +4–7 |
| 合计 | PostgreSQL 路径 | P0–P4；不含 MySQL 专属 DDL / 排序规则 / 无 RETURNING 重写 | **14–25 人日** |
| 合计 | PostgreSQL + MySQL 路径 | 含 MySQL P5 追加 | **18–32 人日** |

- **多实例追加（在兼容路径完成之后单独决策）**：B23 共享限流 / 审计分页（1–3 人日）、SSE 跨实例事件总线、任务 / 提醒 tick 调度互斥、附件 / 头像 / 背景共享存储或对象存储、备份 / 恢复与迁移窗口；多实例不在本轮启动，需用户明确改变 N4 并另立 ADR 与容量。

### 5.4 测试与验收草案（未来启动时）

1. **默认零回归**：SQLite 默认配置下既有单测 / 集成 / E2E / 视觉 / smoke / 备份恢复全部通过；`DATABASE_URL` 未显式设置 Postgres / MySQL 时不触达外部数据库。
2. **空库与升级迁移**：Postgres、MySQL 空库顺序执行全部 migration 与 better-auth schema 通过；重复启动 migration 幂等；既有 SQLite 升级不丢数据。
3. **核心功能矩阵**：任务 / 列表 CRUD、步骤、标签、提醒物化与 claim、同步 `change_log` / `client_ops` 幂等、共享成员 / 邀请、回收站清理、AI agent / MCP 幂等写入、附件索引在三种库上通过；差异仅在 repository / 适配层。
4. **并发与不变量**：默认列表唯一、复制上限、任务排序边界、提醒同槽去重、推送订阅唯一、同步幂等与计数在并发测试下成立。
5. **数据迁入与备份恢复**：SQLite 导出 → Postgres / MySQL 导入后任务 / 列表 / 步骤 / 标签 / 提醒计数一致；三库各自执行备份 → 恢复到新库并校验计数与健康检查。
6. **门禁与证据**：Postgres / MySQL 测试进入显式 CI 工作流（先 `workflow_dispatch`，稳定后再评估是否纳入周回归，需单独授权）；`pnpm check` 全绿；安全 / Review Gate Pass；不因兼容改动默认开启多实例。

### 5.5 前置阻塞、风险与停止条件

- **前置**：用户授权新增 `pg` / `mysql2` 及类型依赖、数据库服务 / CI 运行条件（或本地容器）；确认目标支持范围（是否真的需要 MySQL；Postgres 与 MySQL 是否都作为运行时支持）；接受架构 ADR 与 N4 边界调整（至少解除「不启 Postgres / MySQL」的限制）；不读取 / 不改动生产数据。
- **风险与停止 / 降级**：
  - better-auth 适配器 / schema 迁移在目标版本不可用 → P0 立即停止，保持 SQLite 默认并记录阻塞；
  - 313 处 raw SQL 收敛导致大范围回归或工期超预算 → 按 repository 分批 + 双跑矩阵，未通过门禁不合并；必要时降到「Postgres 优先、MySQL 后置」；
  - 多实例部署的存储 / 调度 / 限流问题未解决 → 兼容完成也不启动多实例；
  - 仅测试 / 迁移需要而非运行时需要 → 可只做迁移路径与演练，不引入运行时多驱动；
  - 兼容工作无明确多实例需求回溯 → 保持 P0 评估完成即停，不自动进入 P1–P5。

## 6. K7 管理后台 / SMTP / 开放注册关系评估

### 6.1 现状与关系

- 现有注册策略：`ALLOW_REGISTRATION=false` 且空库首用户可注册；首用户之后注册关闭。多用户目前通过维护者 CLI（`pnpm user:create` / 用户维护命令）创建与维护，不需要应用内管理后台或 SMTP。
- 现有账号邮件能力缺口：无系统账户 SMTP、无邮箱验证 / 改邮箱 / 找回密码（ADR-037 明确依赖邮件服务）；现有 `email` 通知通道是每个用户为提醒配置的第三方推送通道（SMTP 字段由 `push-all-in-one CustomEmail` 使用），不应直接当作账号邮件服务。
- 管理后台现状：没有应用内管理员角色 / 用户管理页面 / impersonation；维护者 CLI 已覆盖只读盘点、禁用 / 启用、撤销会话、重置密码、软删除、匿名化与物理清理，并受确认 / 备份 / 审计边界约束。若做管理后台，只能复用同一服务层，不读任务正文、不做 impersonation。
- **三者关系**：注册模式决定是否需要 SMTP 与管理后台；而不是「必须同时全做」。关闭注册 / 邀请码注册可由维护者控制入口，管理后台与 SMTP 不是硬前置；开放注册则需要防滥用、账号验证与用户支持，SMTP 与最小管理能力会成为强支撑。

### 6.2 方案选项对比

| 方案 | 注册入口 | SMTP（系统账号邮件） | 管理后台 | 主要风险 / 运维 | 粗估新增范围（未授权） | 建议 |
| --- | --- | --- | --- | --- | --- | --- |
| A 关闭注册 + 维护者 CLI（现状） | 无（首用户 / CLI 创建） | 不需要 | 不需要 | 运维需 CLI；非技术维护者不友好；无自助找回 | 0（保持现状） | **默认推荐保持** |
| B 邀请码注册（注册邀请码，非列表邀请） | 维护者生成 / 发放一次性注册邀请码；`/register` 校验邀请码 | 不作为硬前置（可后续补邮箱验证） | 可选：先 CLI 生成 / 撤销邀请码；后续再评估极简管理页 | 需新注册邀请 schema / 限流 / 过期 / 撤销 / 审计；仍无自助找回；邀请码泄露风险 | 2–4 人日（CLI 邀请码 + 注册校验） | **若需要多人但不想公开注册，推荐先评估此方案** |
| C 开放注册 + SMTP 验证 + 管理端审核 | 公开 `/register` + 邮箱验证 | **需要**（验证、找回密码、改邮箱） | 建议需要：限制 / 禁用 / 审核 / 配额 / 支持（或至少高能力 CLI + 可审计应急） | 滥用 / 垃圾注册 / 存储与提醒通道滥用 / 冒名 / 运营负担；需要管理员权限模型与安全审计 | SMTP / 账户自助 2–4 人日 + 管理端 2–5 人日 + 反滥用 / 验证流程 2–4 人日（粗估合计 6–13+） | 仅在产品明确需要公开注册且接受运维 / 安全成本时考虑 |
| D 开放注册但无验证 / 无管理 | 公开 `/register` | 不需要 | 不需要 | 高滥用、无法自证邮箱、无法找回、清理只能 CLI；安全与运营风险高 | 0.5–1 人日（风险大） | **不推荐** |

### 6.3 管理后台评估（是否有必要）

- **当前必要性低**：单用户 / 可信自托管场景下，维护者 CLI 已覆盖账号生命周期与安全边界；增加应用内管理后台会引入管理员身份、授权、审计、CSRF / 会话保护与误操作风险，收益有限。
- **触发条件**：仅在（a）开放注册需要审核 / 限制 / 封禁 / 配额管理，或（b）非技术维护者需要可视化用户状态管理，或（c）明确多人托管需要管理员角色时评估。建议届时先做最小只读 / 状态操作页（复用现有 CLI 服务层、审计、确认 / 备份前置，不读任务正文、不做 impersonation），并先过 `security-guardian` 专项与 ADR。
- **不建议**：仅为「看起来完整」默认做管理后台；不在 K5-B / K6 中夹带管理后台。

### 6.4 SMTP / 账户自助评估

- **系统 SMTP / 账户邮件**：需新增 SMTP 配置与密钥管理、模板与发信队列 / 重试、邮箱验证 token、改邮箱 / 找回密码流程、限流与防枚举、审计与安全审计；与现有 reminder `email` 通道配置区分，避免把用户通道 SMTP 凭据直接复用为系统发信凭据。
- **必要性**：关闭注册 + CLI 模式不需要；邀请码注册可不依赖 SMTP（可辅以线下发放邀请码，但无自助找回）；开放注册 / 非技术用户自助恢复时必需或强烈建议。
- **若做（触发后）**：需用户提供真实 SMTP 服务与凭据（仅环境变量 / secret 注入，不写入文档 / 仓库 / 提示）；先做本地 mock 测试与合成邮箱，再单独验收真实发信（真实凭据由用户在本机验证，不提交仓库）；安全审计 / Review Gate Pass。
- **风险**：邮件送达率 / 被滥用发信 / 凭据泄露 / 邮件枚举；需要限流、验证模板最小化、token 一次性过期、审计不含正文。

### 6.5 K7 验收与决策草案

- **本轮不做实现**；先由用户选择注册模式与管理端范围：
  - 若选 **A**：保持现状，更新注册策略文档即可（无新增实现）。
  - 若选 **B**：新增注册邀请码的数据模型 / CLI / 限流 / 过期撤销与 `/register` 校验；验收需覆盖邀请码一次性 / 过期 / 撤销 / 限流 / 审计、关闭注册仍生效、非注册接口不泄露；无 SMTP 依赖，`pnpm check`、真实浏览器注册流程与 Review / 安全审查。
  - 若选 **C**：先 ADR 明确管理员角色与最小权限（不读任务正文 / 不做 impersonation）、SMTP 配置与模板、邮箱验证 / 找回密码 / 改邮箱流程、注册限流 / 审核 / 封禁；验收需覆盖安全边界、防枚举、限流、SMTP 真实发信（用户环境）、管理操作审计、回滚与数据备份；分阶段且总容量另估。
  - 若选 **D**：不推荐；不给出启动建议。
- **管理端与 SMTP 的先后**：若未来选择公开注册，建议先做 SMTP / 邮箱验证 + 注册反滥用，再做（或同步做）最小管理端；邀请制方案可先无 SMTP / 无管理后台，仅 CLI 邀请码。

## 7. 候选优先级与建议组合

| 候选 | 重要 / 紧急 | 象限 / 状态 | 估算 | 外部 / 前置条件 | 建议 |
| --- | :-: | --- | --- | --- | --- |
| K5-A 应用内 AI（B22 方向） | 4 / 2 | 计划 / 未授权 | 4–8 人日（含 A3 5–11） | LLM provider / base URL / API key / 预算 / 隐私决定 | 必须做但需先获得 provider 与预算授权；先写 K5-A 独立设计 |
| K5-B 外部 AI MCP/API（B21 方向） | 4 / 2 | 计划 / 未授权 | 2.5–5 人日（含 B3 3.5–7） | 真实 MCP 宿主、HTTPS / stdio、agent token | 有宿主时独立推进；与 K5-A 分开设计 / 验收 |
| K6-DB 数据库兼容（新增 B47） | 4 / 1 | 计划 / 未授权 | 18–32 人日（PG 14–25 + MySQL 4–7；审计原估 PG 13–23 未单列设计） | `pg` / `mysql2` 依赖、DB 服务 / CI、架构 ADR、N4 调整 | 多实例前置；先做 P0 设计 / 预研，是否启动 P1–P5 待用户决定 |
| K7 注册 / 管理端 / SMTP | 3 / 1 | 暂缓 / 待评估 | 关系评估 0.5–1；选项 B 2–4；选项 C 6–13+ | 产品注册模式决定、SMTP 凭据 / 管理员角色 | 默认保持关闭注册 + CLI；若多人先评估邀请码注册；无明确需求不建管理后台 / SMTP |
| K4 Android/Windows 有限评估 | 4 / 1 | 计划 / 延后（未授权） | 未来评估 0.5–1（不含真机等待） | Android / Windows 设备、必要时 HTTPS / VAPID / 第三方客户端 | 当前不启动；仅保留有限范围评估 |
| K3 跨机备份 / soak | — | 已取消 | — | — | 不提供该产品能力；不再登记 |

- **建议下一步**：用户已要求全部进行规划并排期，统一排期见 §8；启动顺序建议与并行关系见 §8.2–§8.3。各轨道尚未授权启动，在获得授权与前置条件前保持“无进行中阶段”，不创建 M12 或未授权阶段；候选进入实施前仍需按 [规划规范](../../standards/planning.md) 先登记 [Backlog](../backlog.md)、再经用户明确授权登记 `todo.md`。

## 8. 全轨道统一排期草案（2026-12-31 用户指示）

> 用户 2026-12-31 后续指示「全部进行规划，然后排期」：K5-A、K5-B、K6-DB、K7（含条件分支）全部纳入规划与排期；K4 为条件延后轨，K3 已取消不排期。以下为排期建议，不创建阶段编号、不授权实现；W0–W4 是后续授权后的工作波次，不是本轮已执行工作。

### 8.1 排期口径

- 估算沿用 §4–§6 的业余时间口径与人日区间，未含外部等待、评审 / 返工缓冲、数据库运维与多实例追加。
- 日历周期取决于用户每周可投入人日与外部条件到位时间：本草案先给波次、依赖、并行与 gate；确认每周容量后再换算具体日期，不虚构固定日期。
- 每条轨道独立设计、登记、验收与 Review Gate Pass；可并行推进，但不得合并验收或把一条轨道的证据用于另一条。
- 外部条件未到位时只做设计 / 文档 / mock / 合成 fixture，不标记 live 验收；阻塞项保持 blocked，不编造结果。
- 排期执行顺序为「契约与设计 → 小切片可证伪交付 → 预算 / 运维补强 → 数据库迁移与集成 → 条件轨」；K6-DB 在 P0 设 stop/go gate，未获授权不自动进入 P1–P5。
- 范围说明：本排期聚焦 2026-12-31 裁定涉及的 K5-A / K5-B / K6-DB / K7 四条轨道与 K4 条件轨；Backlog 其余既有低优先候选（B08–B10、B16、K1.3 残余与 UI deferred 等）不在本排期主线，继续保留待后续评估；B23 多实例限流 / 审计分页作为多实例追加的前置条件列于 §8.2 第 5 行。

### 8.2 全轨道排期总表

| 顺序 | 轨道 / 工作包 | 估算（人日） | 前置 / 外部条件 | 依赖与并行 | 验收 / 完成门槛 |
| --- | --- | --- | --- | --- | --- |
| 1 | K5-B 外部 AI MCP/API（B0–B2；B3 条件） | 2.5–5（含 B3 3.5–7） | 真实 MCP 宿主、HTTPS / stdio 环境、agent token、`MCP_TOKEN_PEPPER` | 与 K5-A A0、K6-DB P0、K7 评估可并行 | B0 契约 / 宿主矩阵文档 + B1 真实宿主验证（7 工具 / scope / 幂等 / `awaiting_human` / 审计）+ B2 运维补强；Review Gate Pass |
| 2 | K5-A 应用内 AI（A0–A2；A3 条件） | 4–8（含 A3 5–11） | LLM provider / base URL / 模型 / key、月度预算、隐私决定 | 与 K5-B 并行但独立验收；A0 可与 K6-DB P0 并行 | 默认关闭；显式操作 → 预览 → 确认；mock 与真实 provider 冒烟分开；预算硬上限与脱敏；Review Gate Pass |
| 3 | K6-DB P0–P4 PostgreSQL 路径 | 14–25（P0 1–2 + P1 3–6 + P2 4–7 + P3 4–7 + P4 2–3） | 新增 `pg` 依赖、Postgres service / CI、架构 ADR、N4 边界调整；P0 后单独授权 P1–P4 | P0 可与 K5 并行；P1 → P2 → P3 → P4 顺序 | P0 适配 spike / 方言矩阵通过；P1–P4 后默认 SQLite 零回归 + Postgres 空库 / 升级 / 核心集成 / E2E / 数据迁入 / 备份恢复 |
| 4 | K6-DB P5 MySQL 兼容追加 | +4–7 | 用户确认 MySQL 支持级别；P2–P4 进度与 schema 稳定 | 可在 P4 后半并行，但 schema 冻结后合并 | MySQL 空库 / 升级 / DDL / 索引 / 无 RETURNING / 排序规则 / 集成 / 备份恢复；与 Postgres 共用 repository 适配层 |
| 5 | 多实例追加（另行决策，不随兼容自动启动） | 未估（B23 1–3 + SSE 总线 / 调度互斥 / 共享存储 / 备份窗口另估） | PostgreSQL / MySQL 兼容完成；用户明确解除 N4 并另立 ADR 与容量 | 仅在兼容完成且用户明确授权后评估 | B23 共享限流 / 审计分页 + 存储 / 调度 / 备份方案；独立阶段验收 |
| 条件 | K7 注册 / 管理端 / SMTP | 关系评估 0.5–1；A 0 / B 2–4 / C 6–13+ / D 不推荐 | 用户选择注册模式；选 C 需 SMTP 服务与凭据、管理员角色与反滥用决定 | 与主线独立，可并行或后置；B/C 模式确定后再排实施 | 按 §6.5 验收：A 仅文档；B 邀请码一次性 / 过期 / 撤销 / 限流 / 审计；C 邮箱验证 / 找回 / 管理操作审计 / 防枚举 / SMTP 真实发信（用户环境） |
| 条件延后 | K4 Android / Windows 有限评估 | 0.5–1（不含设备等待与 1–3 修复） | Android / Windows 设备、必要时 HTTPS / VAPID / 第三方客户端 | 不阻塞主线；设备与资源到位后再排 | 按 §3.2 有限范围记录设备 / 版本 / 复现 / 证据；iOS 继续延后 |
| 已取消 | K3 跨机备份 / 72h soak | — | — | 不排期 | 不提供该产品能力 |

### 8.3 波次与依赖顺序（推荐）

| 波次 | 包含工作包 | 进入条件 | 退出 / 交接 | 可并行说明 |
| --- | --- | --- | --- | --- |
| W0 设计与决策 | K5-A A0（1–2）+ K5-B B0（0.5–1）+ K6-DB P0（1–2）+ K7 关系评估与模式选择（0.5–1） | 用户另行授权开展 W0 设计落地；外部条件用于细化（不要求全部到位） | ADR / 契约 / 宿主矩阵 / K7 选项推荐与用户选择；用户授权进入 W1 的轨道 | 四轨独立，可并行；合计 3–6 人日 |
| W1 外部 AI 交付（首切片） | K5-B B1–B2（2–4）；若 K5-A provider / 预算到位可并行 A1（2–4）；若 K7 选 B 可并行邀请码注册（2–4） | W0 通过；真实 MCP 宿主 / LLM provider / 用户注册模式决定 | K5-B 验收；K5-A A1 预览 / 确认与失败路径验收；K7 B 验收；无宿主则 B1 blocked、先完成 B0/B2 | K5-A / K5-B / K7 可并行，但各自独立门禁 |
| W2 应用内 AI 完成 + 数据库基建 | K5-A A2（1–2，A3 条件 1–3）；K6-DB P1（3–6） | A1 验收或冒烟；K6 用户授权新增依赖与 DB/CI | K5-A 预算 / 配额 / 运维可见性验收；K6 驱动工厂 / env / 测试工厂 / 备份恢复抽象通过 | K5-A 与 K6-DB 独立；K6 P1 需 DB service |
| W3 PostgreSQL 兼容 | K6-DB P2–P4（10–17） | K6 P0/P1 通过；P1–P4 授权；CI DB 可用 | SQLite 零回归、Postgres 迁移 / 核心集成 / E2E / 数据往返 / `pg_dump` / `pg_restore` 证据 | 顺序 P2→P3→P4；与 K5 收尾可并行但避免同文件冲突 |
| W4 MySQL 与条件轨收口 | K6-DB P5（4–7）；K7 C（若选，6–13+）可与 W3/W4 并行；K4 条件评估（0.5–1）仅在设备到位时 | P2–P4 推进 / schema 稳定；用户确认 MySQL；K7 选 C；K4 资源到位 | 三库矩阵与备份恢复；K7 C / K4 各自证据；Review Gate Pass；多实例仍待单独决策 | P5 与 P4 后半可以并行但需冻结 schema；K7 C 独立安全审查 |
| 后续单独决策 | 多实例追加（B23 + SSE / 调度 / 共享存储 / 备份窗口） | 兼容完成 + 用户明确解除 N4 | 另立 ADR、阶段与容量 | 不自动启动 |

### 8.4 总量与示意周期

| 范围 | 估算人日 | 说明 |
| --- | --- | --- |
| 核心主线（K5-A + K5-B + K6-DB PostgreSQL） | **20.5–38** | 4–8 + 2.5–5 + 14–25；不含 K7、MySQL、多实例与外部等待 |
| 全部数据库兼容（核心 + MySQL P5） | **24.5–45** | 20.5–38 + 4–7 |
| 含 K7 关系评估与选项实施 | **25–46（选 A）/ 27–50（选 B）/ 31–59+（选 C，上限开放）** | 全部数据库兼容 + 评估 0.5–1；选 A 约 0 实施、选 B +2–4、选 C +6–13+ |
| 其他条件 / 后续 | 多实例未估；K4 0.5–1；K3 已取消 | 均不阻塞核心主线 |

- 示意周期：若每周可投入约 2–4 人日，核心主线约 6–19 周、全部数据库兼容约 7–23 周；含 K7 关系评估与选项实施（选 A / 选 B）约 7–25 周，选 C 约 8–30+ 周（上限随 `13+` 开放，业余时间粗算，未含外部等待与评审缓冲，不构成工期承诺）；具体日期待用户确认每周容量与启动授权后回填。
- 排期中的并行项需要共享主上下文 / 文件边界协调；真正开工前按 [规划规范](../../standards/planning.md) 拆原子条目（≤10 文件 / ≤800 行）并分配容量。

## 9. 待用户决策点与前置阻塞

> 用户 2026-12-31 后续指示已完成全轨道规划与排期（§8）；以下 D1–D6 保留为启动条件与细化决策，不阻塞本规划文档完成。

| 编号 | 决策点 | 建议默认 | 需用户明确 |
| --- | --- | --- | --- |
| D1 | K5 双轨启动窗口与范围 | K5-A、K5-B 各自独立设计；不合并登记；排期见 §8（建议 K5-B 先、K5-A 可并行，以条件为准） | 启动窗口与授权顺序；K5-A 是否接受外部 provider 费用与隐私边界；K5-B 的支持宿主与 HTTP / stdio 形态 |
| D2 | K5-A 外部条件 | 默认功能关闭、低月度预算、仅显式操作、预览后确认；不发附件 / 敏感信息 | 提供 LLM provider / base URL / 模型 / API key（仅由用户注入环境，规划阶段不读取）；月度预算上限与账单归属；是否允许本地模型 |
| D3 | K5-B 外部条件 | 以现有 7 工具与 `/api/agents` 为基线，不新增工具 / 不开放匿名 API | 真实 MCP 宿主清单与版本；HTTPS 实例 / `MCP_TOKEN_PEPPER` 配置；是否要求外部 API / 额外 AI 接口（另立 B3 评估） |
| D4 | K6 数据库兼容范围与时机 | 保持 SQLite 单实例默认；先评估 P0，不自动进入 P1–P5；多实例继续延后 | 是否授权 K6-DB P0 评估；目标是否同时包含 PostgreSQL 与 MySQL（或先 Postgres）；是否同意新增依赖与 CI 数据库服务；何时允许解除 N4 边界 |
| D5 | K7 注册模式与管理端 / SMTP | 保持关闭注册 + 维护者 CLI；不建管理后台 / 不引入 SMTP | 选择关闭注册 / 邀请码注册 / 开放注册 + SMTP + 管理端；是否需要管理员角色；是否提供真实 SMTP 服务与凭据（仅在实施授权后由用户注入） |
| D6 | K4 延后确认与未来范围 | 当前不启动；仅保留 Android / Windows 有限评估，不含 iOS | 未来是否提供 Android / Windows 设备及必要 HTTPS / VAPID / 第三方客户端；何时重新评估 |

**前置阻塞**：

- K5-A：无 LLM provider / 预算 / key / 隐私决定前不能进入实现或 live 验收；只能做设计 / mock 测试。
- K5-B：无真实 MCP 宿主、HTTPS / stdio 环境与 agent token 前不能完成真实宿主验收；不能以 mock 替代。
- K6-DB：依赖用户授权新依赖 / 数据库服务 / CI 条件与架构边界决定；better-auth 适配器需在 P0 真实验证；无这些条件不启动 P1–P5。
- K7：需用户先选择注册模式；开放注册需 SMTP 与最小管理 / 反滥用方案；无 SMTP 凭据 / 管理员决定不启动 C 方案。
- K4：无 Android / Windows 设备 / 必要外部资源前不启动；iOS 继续延后。

## 10. 不做什么

- 不创建 M12 或任何新阶段编号；不修改 `todo.md` 当前阶段为进行中；不把 K5 / K6 / K7 登记为已授权。
- §8 的 W0–W4 是未来排期建议，本次规划任务不执行 W0 设计代码、不提前实现任何工作包；所有实现仍需另行授权与阶段登记。
- 不改运行代码、依赖、数据库 / migration、配置、`AGENTS.md`；不读取 / 写入真实密钥或 `.env` 内容；不请求 / 提交真实数据。
- 不启动 K5-A / K5-B 实现或真实 provider / 宿主调用；不把 mock / 文档 / 伪造证据当作验收。
- 不启动 K6 多实例或 Postgres / MySQL 运行时；不将兼容路径默认化；不改默认 SQLite 单实例边界。
- 不启动 K7 管理后台 / SMTP / 开放注册；不把 K5-B 或 K6 实现夹带管理后台 / SMTP。
- 不重启 K3 或 K4；不 push / 发布 / 触发 release、tag、workflow_dispatch。

## 11. 证据与参考

- 用户裁定与后续指示：2026-12-31 任务指令与裁定记录（本文件 §1）；「全部进行规划，然后排期」对应 §8；[Backlog](../backlog.md) · [当前待办](../todo.md) · [阶段索引](../roadmap.md) · [规划规范](../../standards/planning.md)
- 阶段与审计：[M11 验收](../../audits/2026-12-30-m11-acceptance.md) · [M11 归档](../archive/todo-archive-phases-m11.md) · [M3 归档](../archive/todo-archive-phases-m3.md) · [UI 审计摘要](../../audits/2026-12-31-ui-sidebar-create-sound.md)
- 多库与兼容：[多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md) · [Postgres 演练方案](../../design/15-postgres-rehearsal.md) · [架构 §5.7](../../design/02-architecture.md) · [路线图 §11](../../design/04-roadmap.md)
- AI / MCP：[需求 FR-AI](../../design/01-requirements.md) · [架构 §9](../../design/02-architecture.md) · [ADR-028](../../design/03-decisions.md) · `packages/mcp-server/src/tools.ts` · `server/routes/mcp.ts` · `server/utils/agent-auth.ts` · `server/services/ai/`
- 账号 / 注册 / 邮件：[ADR-037](../../design/03-decisions.md) · [维护者 CLI 指南](../../guides/user-maintenance.md) · `server/utils/auth-config.ts` · `server/api/setup-status.get.ts` · `shared/channels/registry.ts`
- 环境 runbook：[真实环境验收 runbook](../../guides/real-environment-runbook.md)（B15/B17 历史步骤保留并标注已取消；K4 相关项标注延后）
- 上一版草案：[2026-12-30 下一阶段规划评估](./2026-12-30-next-stage-planning.md)（M11 已归档；K3–K7 评估历史快照）
