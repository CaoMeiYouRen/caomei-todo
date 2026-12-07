# M3 AI + MCP 验收记录

> 阶段：M3 │ 日期：2026-12-07 │ 结论：**Pass（有边界）**
> 关联：[M3 规划](../plan/todo.md) · [路线图 §6](../design/04-roadmap.md#6-m3-ai--mcp) · [AI 与 MCP 架构](../design/02-architecture.md#9-ai-与-mcp) · [ADR-011 / 026 / 027 / 028](../design/03-decisions.md)
> 原始截图、trace 与临时 SQLite 在 `artifacts/` 与 `test-results/`（gitignored）。

## 1. 结论

M3.1–M3.6 的 17 个原子条目已闭环；M3-A1–A6 均有可复查证据，无 blocker。M3 已按边界归档，见 [M3 归档](../plan/archive/todo-archive-phases-m3.md)。

- 自动化：`pnpm check` 通过（lint / stylelint / markdownlint / typecheck / 单测 / build）。
- 单测：`tests/unit/ai`、`tests/unit/mcp`、`tests/unit/reminders/reminders-service.spec.ts` 共 54 + 既有提醒用例通过。
- 端到端：`pnpm test:e2e` 65 passed / 18 skipped / 2 failed；2 个失败均为 WebKit 登录超时（与 M3 无关，Chromium / Firefox / mobile-chromium 通过）。
- 视觉：`page-ai-review-{320x700,390x844,1440x900}-{light,dark}.png` 基线通过；320 / 390 / 1440 无横向溢出。
- Review Gate：Pass（有边界）；1 个 blocker 已修复（`5f8832e`），warning 登记在 `artifacts/review-gate/2026-12-07-m3.md`。

## 2. 验收对照

| 编号 | 判据 | 证据 | 结论 |
| --- | --- | --- | --- |
| M3-A1 | "帮我调研 X 并写一页摘要" → 任务落库 → agent 执行 → `awaiting_human` | `tests/e2e/ai-review.spec.ts`：创建任务 → 指派 agent → 写 summary 产出物 → 完成 → 验收队列出现；`tests/e2e/mcp-http.spec.ts`：MCP `tasks_update` 写 artifact + `tasks_complete` 返回 `awaiting_human` | Pass |
| M3-A2 | 人类确认前任务不会变成 `done`；驳回可重新执行 | `tests/unit/ai/state.spec.ts`：agent 只能 `blocked_on_agent → awaiting_human`，直接 `done` 抛 409；`tests/e2e/ai-review.spec.ts`：确认后 `done`，带原因驳回回到 `blocked_on_agent` 且 attempt + 1 | Pass |
| M3-A3 | `ai_runs` 有 tokens / cost / model；月度汇总正确 | `tests/unit/ai/runs.spec.ts`；`tests/unit/ai/cost.spec.ts`：1M in + 1M out / gpt-5 = 11.25 USD，月度汇总 `usedUsd` 与明细一致；`tests/unit/ai/pricing.spec.ts`：未知模型报错、覆盖配置生效 | Pass |
| M3-A4 | 同一 `client_request_id` 重复调用不产生重复任务 | `tests/unit/mcp/agent-tools.spec.ts`：同 key 两次返回同一 task，库内仅 1 条；`tests/e2e/mcp-http.spec.ts`：MCP `tasks_create` 连续两次返回同一 id | Pass |
| M3-A5 | MCP HTTP 无 token 被拒绝；越权 scope 被拒绝 | `tests/e2e/mcp-http.spec.ts`：匿名初始化返回 401；只读 agent 调用写接口返回 403；有效 token `tools/list` 返回 7 工具 | Pass |
| M3-A6 | 提醒发给人类责任人（assignee 或列表 owner），而不是 agent | `tests/unit/reminders/reminders-service.spec.ts`：`assignee_type='agent'` 时 `resolveReminderReceiver` 回退列表 owner | Pass |

## 3. 隐私与成本检查

| 检查项 | 结果 | 证据 |
| --- | --- | --- |
| 快照默认脱敏 | 通过 | `tests/unit/ai/snapshot.spec.ts`：`sk-`、`Bearer`、`password`、`token`、`api_key` 样本替换为 `[REDACTED]`；附件只保留名称 |
| 审计不含正文 | 通过 | `tests/unit/mcp/audit.spec.ts` 只存摘要与错误信息；`tests/e2e/mcp-http.spec.ts` 断言审计 JSON 不含任务标题正文 |
| 审计跨 agent 不可见 | 通过 | `tests/unit/mcp/audit.spec.ts`：两个 owner 的 agent 各自只能看到自己的记录 |
| 文件产出物访问控制 | 通过 | `tests/unit/ai/artifacts.spec.ts`：跨用户 404；绝对路径 / `..` 拒绝；下载路径限制在 `ARTIFACTS_DIR` |
| URL 只存引用 | 通过 | `server/services/ai/artifacts.ts` 校验 http(s) 后写库，不做服务端抓取 |
| 成本汇总误差 | 通过 | 成本计算保留 6 位小数；11.25 USD 用例与月度汇总逐项相等，误差 0 |
| 预算语义 | 通过 | `tests/unit/ai/cost.spec.ts`：`null` 不限额、`0` 禁止、超限 `exceeded`；超限时进行中任务转 `awaiting_human` 并写原因 |

## 4. UI 与可访问性

- 覆盖：`/ai/review` 在 320×700、390×844、1440×900，亮 / 暗共 6 张基线；Chromium 实测 `scrollWidth - innerWidth <= 1`。
- 键盘：确认 / 驳回均为原生按钮；驳回原因为 `CaomeiTextarea`；验收详情使用 `<details>` / `<summary>`。
- 视觉：卡片标题、agent / attempt / 成本标签、验收标准、产出物与操作按钮层级清晰；暗色模式对比度与亮色一致。
- 空队列、驳回弹窗与 200% 缩放未单独截图，列入残余边界。

## 5. 未覆盖边界

- 未接入真实 LLM 运行时：M3 只提供 agent principal、运行记录、预算与 MCP 工具；自然语言理解由外部客户端完成。
- MCP 客户端仅用官方 SDK 在 Chromium e2e 中验证；未在 Claude Desktop / Cursor 等真实宿主中联调。
- `tasks_agenda` 只统计今天与逾期，不做本周聚合；重复任务的 occurrence 级 MCP 完成只保留接口字段，未做专门验收。
- 文件产出物只支持 `ARTIFACTS_DIR` 内已有文件，不提供上传；URL 产出物不在服务端抓取。
- WebKit 登录超时为环境问题，已在 M2 记录；M3 的 WebKit 覆盖不构成新增 blocker。
- 桌面推送 / 真机通知仍按 M2 边界留在 Backlog。

## 6. 证据路径

- 单测：`tests/unit/ai/*.spec.ts`、`tests/unit/mcp/*.spec.ts`、`tests/unit/database/migrations.spec.ts`、`tests/unit/reminders/reminders-service.spec.ts`
- 端到端：`tests/e2e/ai-review.spec.ts`、`tests/e2e/mcp-http.spec.ts`
- 视觉基线：`tests/visual/__screenshots__/page-ai-review-*.png`
- 构建与质量门：`pnpm check` 本地输出（2026-12-07）
- Review Gate：`artifacts/review-gate/2026-12-07-m3.md`（gitignored）

## 7. Review Gate 摘要

- 结论：Pass（有边界）；audit-depth = deep。
- blocker：失败达到上限后任务停在 `awaiting_human` 但验收队列 / 确认接口只认 `active`，导致不可验收；已改为取最新 attempt 并允许确认 `failed` 指派，补回归测试后关闭。
- warning：进程内限流、`/mcp` 回环地址、HTTPS 依赖可信代理、参考单价表、`AI_PRICING_JSON` 首次计费时解析。
- 残余边界：真实 MCP 宿主、真实 LLM、多实例审计 / 限流、空队列与驳回弹窗视觉基线。
