# M3 AI + MCP 归档

> 阶段：M3 │ 状态：已归档（有边界） │ 日期：2026-12-07
> 验收：[M3 验收记录](../../audits/2026-12-07-m3-acceptance.md) · Review Gate：`artifacts/review-gate/2026-12-07-m3.md`（gitignored）
> 规划：[路线图 §6](../../design/04-roadmap.md#6-m3-ai--mcp) · [AI 与 MCP 架构](../../design/02-architecture.md#9-ai-与-mcp)
> 质量门：`pnpm check` 通过；e2e 65 passed / 18 skipped / 2 failed（WebKit 登录超时，非 M3 回归）；视觉基线 6 张通过。

## 范围与结果

| 主线 | 结果 | 主要提交 |
| --- | --- | --- |
| M3.1 Agent principal 与凭据 | 3 / 3 已闭环 | `52c2731` / `eadcaca` / `79024d3` |
| M3.2 指派、快照与状态机 | 3 / 3 已闭环 | `ce0584a` / `16da067` / `b280706` |
| M3.3 AI 运行与成本 | 3 / 3 已闭环 | `d1ea2ec` / 成本与预算提交 |
| M3.4 产出物与人工验收 | 2 / 2 已闭环 | `c86938f` / `d7baf8c` |
| M3.5 MCP server 7 工具 | 4 / 4 已闭环 | `40376a1` / `bb223ab` / `deccb1b` / `61fcecf` |
| M3.6 验收、隐私与归档准备 | 2 / 2 已闭环 | 验收记录与归档提交 |

补充修复：`5f8832e` 失败转人工后仍可验收。

## 验收摘要

- M3-A1 / A2 / A3 / A4 / A5 / A6 全部 Pass。
- `pnpm check` 全绿；单测 54 条 M3 相关用例通过；Chromium e2e 覆盖 A1 / A2 / A4 / A5。
- 成本汇总误差 0（11.25 USD 用例）；预算 `null` / `0` 语义按 ADR-028。
- 隐私：快照脱敏、审计无正文、跨 agent 隔离、文件路径约束均有测试。
- UI：`/ai/review` 320 / 390 / 1440 × 亮暗基线通过，无横向溢出。
- Review Gate：Pass（有边界）；1 个 blocker 已修复，warning 登记在审计记录。

## 已知边界

- 未接入真实 LLM 运行时；MCP 未在 Claude Desktop / Cursor 等真实宿主联调。
- 限流为进程内固定窗口，多实例部署不共享。
- `/mcp` 通过 `APP_URL` / `MCP_HTTP_BASE` 回环调用 REST，服务端必须可达该地址。
- 内置单价表为参考值；未知模型必须配置 `AI_PRICING_JSON`。
- `tasks_agenda` 只统计今天与逾期；重复任务 occurrence 级 MCP 完成未专门验收。
- 文件产出物只读取 `ARTIFACTS_DIR` 内已有文件，不提供上传。
- WebKit e2e 登录超时沿用 M2 环境边界。

## 遗留载体

| 遗留 | 载体 |
| --- | --- |
| 真实 MCP 宿主联调 | Backlog B21 |
| 真实 LLM 运行时与多模型路由 | Backlog B22 |
| 多实例限流与审计分页 | Backlog B23 |
| 空队列 / 驳回弹窗 / 200% 缩放视觉基线 | Backlog B24 |
| M2 提醒遗留 | Backlog B17–B20 |

## 原子条目归档

## 1. 阶段目标与边界

- **目标**：自然语言派活 → 任务落库 → agent 执行 → 人类验收；agent 是独立 principal，有凭据、范围、预算与审计。
- **范围内**：agent principal、上下文快照、指派状态机、`ai_runs` 成本、artifacts、7 个 MCP 工具、stdio + HTTP、审计、预算拦截、人工验收。
- **范围外**：AI 反向派活（FR-AI-09，M5）、自动验收、Webhook 回调、多模型路由 / 自动降级、附件正文上传、共享列表中的 agent。
- **依赖**：M1 任务与列表 API；M2 提醒接收者解析（M2-A6）；Nuxt Server Routes；现有 TypeORM / Zod 约束。
- **环境要求**：`MCP_TOKEN_PEPPER`；HTTP MCP 必须 HTTPS（localhost 例外）；`AI_PRICING_JSON`（可选覆盖单价表）。
- **新增依赖**：MCP TS SDK 2.x（包名按 [决策事实修正](../../design/03-decisions.md) 核对后钉版本）；不引入第二套校验或 ORM。

## 2. 启动门槛与待确认

| 编号 | 门槛 | 状态 | 关闭方式 |
| --- | --- | --- | --- |
| G-M3-1 | MCP SDK 2.x 最小 server 跑通 stdio 与 HTTP（V6） | 已关闭 | `@modelcontextprotocol/server` 2.4.0；stdio 构建与 HTTP `/mcp` tools/list 均有测试 |
| G-M3-2 | 模型单价表与预算口径 | 已关闭 | 用户裁定：`null` = 不限额、`0` = 禁止；内置参考单价表，`AI_PRICING_JSON` 覆盖 |
| G-M3-3 | MCP 与 AI 环境变量 | 已关闭 | `MCP_TOKEN_PEPPER`、`MCP_HTTP_BASE`、`AI_PRICING_JSON` 已写入 env 校验与示例 |
| G-M3-4 | 幂等表与架构同步 | 已关闭 | ADR-027 与架构 §5.4 `mcp_requests` 已补，M3.5.3 已实现 |

> 四项门槛均已关闭。

## 3. 进度表

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
| M3.1 Agent principal 与凭据 | 3 / 3 | 已完成 | `52c2731` / `eadcaca` / `79024d3` | 单测 | 计划 4 → 0 |
| M3.2 指派、快照与状态机 | 3 / 3 | 已完成 | `ce0584a` / `16da067` / `b280706` | 单测 | 计划 4 → 0 |
| M3.3 AI 运行与成本 | 3 / 3 | 已完成 | `d1ea2ec` / `bdb755a` | 单测 | 计划 4 → 0 |
| M3.4 产出物与人工验收 | 2 / 2 | 已完成 | `c86938f` / `d7baf8c` | 单测 + e2e + 视觉基线 | 计划 3 → 0 |
| M3.5 MCP server 7 工具 | 4 / 4 | 已完成 | `40376a1` / `bb223ab` / `deccb1b` / `61fcecf` | 单测 + e2e | 计划 5 → 0 |
| M3.6 验收、隐私与归档准备 | 2 / 2 | 已完成 | 验收记录 / 归档提交 | 验收记录 + Review Gate | 计划 2 → 0 |

## 4. 主线与原子条目

### M3.1 Agent principal 与凭据

- **目标**：agent 作为独立 principal，有独立 token、scope、预算与启停；不能使用人类会话。
- **优先级**：P0。
- **范围**：`agents` 表；token 生成 / 哈希 / 轮换 / 撤销；scope；owner 隔离；agent 鉴权中间件。
- **验收标准**：
  1. 人类会话无法调用 agent 鉴权接口；agent token 无法访问页面或人类会话 API。
  2. token 只存哈希（HMAC-SHA256 + `MCP_TOKEN_PEPPER`），明文只在创建时返回一次；撤销后立即 401。
  3. 跨 owner 不可读 / 改 agent；scope 不足返回 403；错误 token 与不存在 token 返回相同 401。
- **不做什么**：不做 OAuth、多用户共享 agent、agent 网页登录。
- **依赖**：M1 用户与会话。
- **交付物**：`server/database/entities/agents.ts`、migration、`server/services/agents/`、`server/api/agents*`、Zod、测试。
- **风险与缓解**：token 泄露；提供轮换 / 撤销、按 agent 限流与审计。

#### M3.1.1 agents 数据模型与 migration（P0）

- 目标：新增 `agents` 表，包含 owner、name、`token_hash` 唯一、scopes JSON、`monthly_budget_usd`、enabled 与时间戳。
- 验收：空库与 M2 库均可迁移且幂等；`token_hash` 唯一约束生效；owner 隔离索引存在；`pnpm typecheck` 通过。
- 交付物：entity、migration、迁移测试。
- 依赖：M1.1.1。

#### M3.1.2 agent CRUD 与 token 生命周期（P0）

- 目标：创建 / 列表 / 更新 / 禁用 / 删除 agent；创建时生成 `mcp_<agentId>_<secret>` 并只返回一次明文；轮换使旧 token 失效。
- 验收：明文不落库；轮换后旧 token 401；禁用立即生效；跨用户访问返回 404；删除为软删除并保留审计。
- 交付物：`server/services/agents/`、`server/api/agents/`、Zod schema、测试。
- 依赖：M3.1.1。

#### M3.1.3 agent 鉴权与 scope 中间件（P0）

- 目标：解析 Bearer token，常量时间比对哈希，检查 scope 与 enabled，按 agent 限流，注入 actor。
- 验收：缺失 / 格式错误 / 错误 token 均 401 且响应无差异；`tasks:read` 不能写；超限返回 429；鉴权失败不写业务数据。
- 交付物：`server/utils/agent-auth.ts`、限流与测试。
- 依赖：M3.1.2。

### M3.2 指派、快照与状态机

- **目标**：人类把任务指派给 agent 并写上下文快照，任务进入 `blocked_on_agent`；agent 完成后进入 `awaiting_human`；人类确认或驳回。
- **优先级**：P0。
- **范围**：快照 schema 与脱敏；指派 / 重派 / 驳回 API；状态迁移；attempt 与失败重试。
- **验收标准**：
  1. 指派写快照（标题、备注、步骤、验收标准）；附件正文不入快照，疑似密钥被脱敏。
  2. 指派后修改任务不自动更新快照；重新指派生成新 attempt 并保留旧快照。
  3. 状态只按 `todo → blocked_on_agent → awaiting_human → done` 迁移；agent 不能置 done；驳回回到 `blocked_on_agent` 且 attempt + 1。
- **不做什么**：不做自动验收、AI 反向派活、任务修改自动同步。
- **依赖**：M3.1；M1 任务模型。
- **交付物**：`shared/ai/snapshot.ts`、`server/services/ai/assignment.ts`、API、测试。
- **风险与缓解**：快照含敏感信息；默认脱敏并在 Review Gate 做隐私检查。

#### M3.2.1 上下文快照与脱敏（P0）

- 目标：按架构 §9.2 生成快照 JSON；附件正文排除；疑似密钥、token 字段写入前脱敏。
- 验收：快照含标题 / 备注 / 步骤 / 验收标准；附件只保留引用；`sk-...`、`Bearer ...`、`password` 等样本被脱敏；快照不可被 agent 修改。
- 交付物：`shared/ai/snapshot.ts`、脱敏规则、单测。
- 依赖：M3.1.1 / M1.1.3。

#### M3.2.2 指派、重派与驳回 API（P0）

- 目标：`POST /api/tasks/:id/assign`、`POST /api/tasks/:id/reassign`、`POST /api/tasks/:id/reject`；写入快照与 attempt。
- 验收：指派后状态为 `blocked_on_agent`；重派生成新 attempt；驳回必须写原因并回到 `blocked_on_agent`；跨用户 404。
- 交付物：`server/api/tasks/[id]/assign.post.ts` 等、`server/services/ai/assignment.ts`、测试。
- 依赖：M3.2.1。

#### M3.2.3 状态机与失败重试（P0）

- 目标：集中校验状态迁移；agent 完成只能到 `awaiting_human`；记录 `attempt`、`last_error`、`next_retry_at`；超过上限转人工。
- 验收：非法迁移 409；agent 直接完成被拒绝；失败按退避重试；达到上限进入 `awaiting_human` 并写原因。
- 交付物：状态机服务、迁移守卫、单测。
- 依赖：M3.2.2。

### M3.3 AI 运行与成本

- **目标**：每次 agent 运行记录 model、tokens、cost；按 agent 月度汇总；预算超限拦截。
- **优先级**：P0（G-M3-2 关闭后）。
- **范围**：`ai_runs` 表；单价表；成本计算；月度汇总 API；预算拦截。
- **验收标准**：
  1. `ai_runs` 记录 model、tokens_in / out、cost_usd、status、attempt、起止时间；可按 attempt 查询。
  2. 单价表可配置，cost 由 tokens 计算；月度汇总与明细一致（误差 ≤ 0.01 USD）。
  3. 超预算拒绝新指派；进行中任务转 `awaiting_human` 并写原因；`null` / `0` 语义按 G-M3-2。
- **不做什么**：不做多 provider 路由、自动降级模型、实时计费对账。
- **依赖**：M3.1 / M3.2；G-M3-2。
- **交付物**：entity / migration、`shared/ai/pricing.ts`、`server/services/ai/cost.ts`、API、测试。
- **风险与缓解**：单价表过期导致成本失真；单价表带版本与生效日期，汇总可按版本复核。

#### M3.3.1 ai_runs 数据模型与写入接口（P0）

- 目标：新增 `ai_runs` 表与写入 / 更新接口，记录运行状态与 token 用量。
- 验收：迁移幂等；一次 attempt 只允许一条运行记录；失败保留 `last_error`；跨 agent 不可见。
- 交付物：entity、migration、`server/services/ai/runs.ts`、API、测试。
- 依赖：M3.1.1 / M3.2.2。

#### M3.3.2 单价表与成本计算（P0）

- 目标：内置版本化单价表，支持 `AI_PRICING_JSON` 覆盖；按 tokens 计算 USD 成本。
- 验收：未知模型明确报错而不是按 0 计费；覆盖配置生效；同一 tokens 重复计算结果一致。
- 交付物：`shared/ai/pricing.ts`、配置校验、单测。
- 依赖：G-M3-2。

#### M3.3.3 月度汇总与预算拦截（P0）

- 目标：按 agent + 自然月汇总 tokens / cost；新指派与运行前检查预算。
- 验收：汇总与明细一致；超预算拒绝新指派；进行中任务转 `awaiting_human`；预算语义按 G-M3-2 最终口径（当前候选：`null` = 不限额、`0` = 禁止）。
- 交付物：`server/services/ai/cost.ts`、`GET /api/agents/:id/usage`、测试。
- 依赖：M3.3.1 / M3.3.2。

### M3.4 产出物与人工验收

- **目标**：agent 产出 URL / 文件 / 摘要 / diff，人类在 `awaiting_human` 队列查看并确认或驳回。
- **优先级**：P0。
- **范围**：`task_artifacts` 表与访问控制；待验收队列；确认 / 驳回 UI。
- **验收标准**：
  1. 四种 artifact kind 可写入并回读；文件访问需 owner 授权；URL 只存引用，不服务端抓取。
  2. 待验收队列显示任务、agent、attempt、artifacts 与成本。
  3. 确认后任务 `done` 并写 `completed_at`；驳回必须写原因并回到 `blocked_on_agent`。
- **不做什么**：不做富文本 diff 渲染（首版文本 diff）；不做自动验收。
- **依赖**：M3.2 / M3.3。
- **交付物**：entity / migration、`server/services/ai/artifacts.ts`、`pages/ai/`、测试。
- **风险与缓解**：artifact 成为越权入口；统一按任务 owner 校验，文件下载走鉴权路由。

#### M3.4.1 task_artifacts 与访问控制（P0）

- 目标：新增 `task_artifacts` 表；agent 通过 `tasks_update` 附加 artifact；人类只读回读。
- 验收：四种 kind 均有单测；跨用户不可读；文件下载必须经过鉴权；删除任务后 artifact 不可再访问。
- 交付物：entity、migration、service、API、测试。
- 依赖：M3.2.2。

#### M3.4.2 待验收队列与确认 / 驳回 UI（P0）

- 目标：新增 `/ai/review` 页面，列出 `awaiting_human` 任务与 artifacts，支持确认与带原因驳回。
- 验收：队列只显示有权限的任务；确认 / 驳回后状态正确；320 / 390 / 1440 无横向溢出；键盘可达；亮暗两套视觉基线。
- 交付物：`pages/ai/review.vue`、组件、e2e、视觉基线。
- 依赖：M3.4.1。

### M3.5 MCP server 7 工具

- **目标**：独立包 `packages/mcp-server`，不直连数据库，只调 REST；stdio 与 HTTP 共用工具实现；7 工具、幂等、结论式返回、审计。
- **优先级**：P0（G-M3-1 关闭后）。
- **范围**：包骨架与构建；stdio 传输；HTTP `/mcp`；7 个工具；`client_request_id` 幂等；audit_log。
- **验收标准**：
  1. `packages/mcp-server` 可在 stdio 启动并完成 7 工具最小调用；HTTP `/mcp` 使用同一实现。
  2. 写工具用 `client_request_id` 幂等；同一 key 重复调用不产生重复任务 / 运行。
  3. 无 token 401；越权 scope 403；每次调用写 `audit_log`（参数摘要，不含正文）。
- **不做什么**：不直连数据库；不新增第 8 个工具；不做 webhook 回调。
- **依赖**：M3.1–M3.4；G-M3-1。
- **交付物**：`packages/mcp-server/`、`pnpm-workspace.yaml`、CI 构建、`server/routes/mcp`、测试。
- **风险与缓解**：SDK 2.x API 变化；先跑最小 server；工具实现漂移；单一工具注册表。

#### M3.5.1 MCP 包骨架、stdio 传输与工具注册表（P0）

- 目标：建立 workspace 包与 tsdown 构建；stdio 启动；工具注册表只声明 7 个工具。
- 验收：`pnpm --filter mcp-server build` 通过；stdio 可列出 7 工具；未知工具返回结构化错误；不引入数据库依赖。
- 交付物：`packages/mcp-server/`、构建配置、workspace 与 CI 更新、冒烟测试。
- 依赖：G-M3-1。

#### M3.5.2 HTTP `/mcp` 传输与鉴权（P0）

- 目标：在 Nitro 挂载 `/mcp`，复用工具注册表；Bearer 鉴权、按 agent 限流、HTTPS 约束。
- 验收：无 token 401；越权 scope 403；stdio 与 HTTP 同一工具结果一致；限流 429。
- 交付物：`server/routes/mcp/`、共用鉴权、e2e / 集成测试。
- 依赖：M3.5.1 / M3.1.3。

#### M3.5.3 7 个工具与幂等（P0）

- 目标：实现 `tasks_list` / `tasks_create` / `tasks_update` / `tasks_complete` / `tasks_search` / `tasks_agenda` / `lists_overview`；写操作幂等。
- 验收：7 工具各有契约测试；`tasks_update` 白名单字段；agent 完成只到 `awaiting_human`；`tasks_agenda` 返回结论式摘要；同一 `client_request_id` 只产生一个结果。
- 交付物：`packages/mcp-server/src/tools/`、`mcp_requests` migration（如确认）、REST 调用层、测试。
- 依赖：M3.5.2 / M3.4.1 / G-M3-4。

#### M3.5.4 MCP 审计与错误映射（P0）

- 目标：每次调用写 `audit_log`；统一错误码；不记录敏感正文。
- 验收：成功 / 失败都留痕；参数只存摘要；错误不泄露内部堆栈；跨 agent 审计不可见。
- 交付物：audit service、错误映射、测试。
- 依赖：M3.5.3。

### M3.6 验收、隐私与归档准备

- **目标**：M3-A1–A6 逐项证据；成本与隐私审计；UI 视觉 / 可访问性基线；文档同步与归档准备。
- **优先级**：P0。
- **范围**：端到端场景 E；成本 / 隐私检查；`pnpm check`；Review Gate；文档与归档。
- **验收标准**：
  1. 场景 E 端到端：自然语言任务 → 指派 → MCP 写入 artifact → `awaiting_human` → 确认 `done`。
  2. 隐私检查：快照与审计不含附件正文 / 密钥；提醒接收者为人类。
  3. `pnpm check` 全绿；文档同步；Review Gate Pass。
- **不做什么**：不在本阶段做真机推送与 E1 结论。
- **依赖**：M3.1–M3.5。
- **交付物**：`docs/audits/2026-12-*-m3-acceptance.md`、测试、文档、归档准备。

#### M3.6.1 M3 端到端验收与隐私 / 成本审计（P0）

- 目标：按 M3-A1–A6 逐项产出证据；检查快照、审计、提醒接收者与成本汇总。
- 验收：A1–A6 每项有可复查证据；成本误差 ≤ 0.01 USD；隐私检查无 blocker。
- 交付物：验收记录、e2e、单测补强。
- 依赖：M3.1–M3.5。

#### M3.6.2 文档同步与归档准备（P0）

- 目标：更新架构、ADR、README / Guide、路线图与归档索引；Review Gate 后按边界归档。
- 验收：文档与实现一致；未闭环项有载体；归档提交 CI 通过。
- 交付物：文档变更、归档文件、`todo-archive` 索引。
- 依赖：M3.6.1。

## 5. 验收对照

| 编号 | 判据 | 主要证据 |
| --- | --- | --- |
| M3-A1 | "帮我调研 X 并写一页摘要" → 任务落库 → agent 执行 → `awaiting_human` | 场景 E e2e + MCP 契约测试 |
| M3-A2 | 人类确认前任务不会变成 `done`；驳回可重新执行 | 状态机单测 + 驳回 e2e |
| M3-A3 | `ai_runs` 有 tokens / cost / model；月度汇总正确 | `ai_runs` 单测 + 汇总误差断言 |
| M3-A4 | 同一 `client_request_id` 重复调用不产生重复任务 | MCP 幂等测试 |
| M3-A5 | MCP HTTP 无 token 被拒绝；越权 scope 被拒绝 | HTTP 集成测试 |
| M3-A6 | 提醒发给人类责任人（assignee 或列表 owner），而不是 agent | 接收者解析单测 + 投递记录 |

## 6. 执行顺序与收口条件

建议顺序：M3.1 → M3.2 → M3.3 → M3.4 → M3.5 → M3.6。M3.5.1 可在 M3.1 后并行启动；M3.3.3 必须等 G-M3-2；M3.5.3 必须等 G-M3-4。

需求覆盖：FR-AI-01 → M3.1；FR-AI-02 → M3.2.1 / M3.2.2；FR-AI-03 → M3.2.3；FR-AI-04 → M3.2.3 / M3.4.2；FR-AI-05 → M3.2.3；FR-AI-06 → M3.3；FR-AI-07 → M3.4.1；FR-AI-08 → M3.5；FR-AI-10 → M3.5.4。FR-AI-09 不在本阶段。

收口条件：

1. 17 个原子条目全部「已闭环」，或未闭环项有明确载体与阻塞原因。
2. M3-A1–A6 逐项有结论；A1 / A4 / A5 必须有真实调用证据，不能用 mock 代替。
3. 成本汇总、预算拦截与隐私检查有可复查证据；Review Gate Pass。
4. `pnpm check` 全绿；文档同步；M3 正文迁入 `todo-archive.md`。

## 7. 相关文档

- [阶段路线图索引](../roadmap.md)
- [待办归档](../todo-archive.md)
- [Backlog](../backlog.md)
- [规划规范](../../standards/planning.md)
- [M3 路线图](../../design/04-roadmap.md#6-m3-ai--mcp)
- [AI 与 MCP 架构](../../design/02-architecture.md#9-ai-与-mcp)
- [AI 需求 FR-AI](../../design/01-requirements.md#44-ai-与-mcp)
- [ADR-011 / ADR-012 / ADR-026–028](../../design/03-decisions.md)
- [M2 归档](./todo-archive-phases-m2.md)
