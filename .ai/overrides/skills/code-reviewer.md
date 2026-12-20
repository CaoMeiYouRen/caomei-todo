---
name: code-reviewer
upstream: CaoMeiYouRen/cmyr-skills-agents@b03a473173364a6fe8e6617df9b0318e48d4a210
scope: project
---

# code-reviewer 项目覆盖

> 全局 `code-reviewer` 的验证分级、证据模板与破坏性提交门禁照常执行；本文件只写项目命令、门禁与事实源，冲突时以本文件为准。

## 1. 事实源与 Review Gate

- 项目 Review Gate 与交接要求见 [AI 协作规范](../../../docs/standards/ai-collaboration.md) §4；测试分层与质量门见 [测试规范](../../../docs/standards/testing.md) §1 / §4；审计证据见 [审计规范](../../../docs/standards/audit.md)。
- 文档声明与实现不一致却未停下确认 → blocker（`AGENTS.md` §1）；涉及 `AGENTS.md` 的改动未取得用户单独授权 → blocker（`AGENTS.md` §7）。
- UI 改动无真实浏览器证据、blocker 未 `verified`，或安全敏感改动无 `security-guardian` 专项审计证据 → blocker（引用全局技能判据，不在本技能重复）。
- 未经用户明确要求执行 `git push` 或触发发布 → blocker（`AGENTS.md` §3 / §6）。

## 2. 项目验证命令

- 文档改动：`pnpm lint:md:check`、`pnpm docs:links:check`；规划变更加 `pnpm plan:check`；审计摘要变更加 `pnpm audit:docs:check`。
- 代码改动至少 `pnpm lint:check`、`pnpm typecheck` 与定向 `pnpm test`（组件 / 工具可再跑 `pnpm test:unit`）；涉及样式加 `pnpm lint:css:check`，服务端路由加 `pnpm api:errors:check`。
- 提交前跑与改动相关的最小充分检查；发布前或跨端改动跑全量 `pnpm check`（含 `pnpm ai:check`、构建、smoke 与 integration）；只跑 `lint` + `typecheck` 不足以放行服务端或构建相关改动。

## 3. 项目证据路径

- Review Gate 记录写入 `artifacts/review-gate/`（gitignored）；摘要结论需能回溯到命令输出或审计文档。
- 安全审计摘要落 `docs/audits/`；原始证据落 `artifacts/security/` 或 `artifacts/ui/`。
