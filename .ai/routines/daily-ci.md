---
routine: daily-ci
task-name: caomei-todo 午间 CI 巡检修复
schedule: daily 12:00
timezone: Asia/Shanghai
model: opencode-go/deepseek-v4.1-flash
variant: max
agent: Full Stack Master (全栈大师)
branch: master
---

- 仓库：Nuxt 4 个人任务管理器；当前阶段、范围与条目一律以 `docs/plan/todo.md` 为准，不预设任何里程碑编号。开始前读 `AGENTS.md`、`docs/standards/{git,ai-collaboration,planning,testing,audit}.md`、`docs/plan/todo.md`。
- CI 巡检补充：`HEAD_SHA=$(git rev-parse HEAD)`；使用 `gh run list --commit $HEAD_SHA --limit 20 --json databaseId,workflowName,event,conclusion,url` 与 `gh run list --branch master --limit 20 --json databaseId,workflowName,event,conclusion,url`，把 `failure` / `cancelled` / `timed_out` 都视为失败；`queued` / `in_progress` 不算失败，不自行取消。
- 验证：修复后运行 `pnpm check`（必要时先定向 `pnpm test` / `pnpm typecheck` / `pnpm build`）；涉及 UI 的改动按 `docs/standards/audit.md` 取证。
- 提交与推送授权：用中文 Conventional Commits，一个修复一个提交。用户创建本任务时已授权：仅修复 CI 失败时可推送 `master` 触发验证；其他改动一律不推送。推送后 `gh run watch` 该次 run，结论未出前不叠加第二次推送；同一失败连续 3 次不通过则停止并报告。
- Issue / PR：`gh issue list` / `gh pr list` 只巡检并报告；外部来源不合并、不代改；可信来源也只给建议，不擅自改 `docs/plan/backlog.md`；上游 issue 只起草，不执行 `gh issue create`。
- 报告：中文 ≤15 行；包含失败 run 与链接、根因、修复提交 sha、最终 CI 结论、issue/PR 处置、未解决项与需人工确认项。
