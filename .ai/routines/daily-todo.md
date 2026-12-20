---
routine: daily-todo
task-name: caomei-todo 傍晚待办推进
schedule: daily 18:00
timezone: Asia/Shanghai
model: opencode-go/deepseek-v4.1-flash
variant: max
agent: Full Stack Master (全栈大师)
branch: master
todoFile: docs/plan/todo.md
---

- 仓库：Nuxt 4 个人任务管理器；当前阶段、范围与条目一律以 `docs/plan/todo.md`（及 `docs/plan/roadmap.md`）为准，不预设任何里程碑编号。开始前读 `AGENTS.md`、`docs/standards/{git,ai-collaboration,planning,development,testing,audit}.md`、`docs/plan/todo.md`、`docs/plan/roadmap.md`；按需读 `docs/design/` 下的架构、需求、决策与 UI 文档。
- 队列与实现：从 `docs/plan/todo.md` 取当前阶段全部未完成原子条目，按编号与依赖排序；需要用户决策、真实凭据、真机/外部环境或前置未完成的条目跳过并逐条写明原因。遵守 `docs/standards/development.md`，最小改动；每条至少跑定向测试与 `pnpm typecheck`，涉及 UI 按 `docs/standards/audit.md` 取真实浏览器证据；本轮结束跑 `pnpm check`。不新增 backlog 候选、不把候选上收、不擅自开启下一阶段、不修改 `AGENTS.md`。
- 提交与推送授权：每个原子条目一个中文 Conventional Commit 提交；同步更新 `docs/plan/todo.md` 条目状态与进度表，文档与代码同批提交。默认只提交不推送；用户创建本任务时已授权：本轮完成 ≥3 条，或当前阶段全部收口，且 `pnpm check` 全绿时，可推送 `master` 并监控 CI；未达条件在报告中列出本地待推 commits。CI 红则按 12:00 任务同一口径修复，最多 2 轮。
- 阶段收口：仅当 `docs/plan/todo.md` 当前阶段全部条目完成时，按 `docs/standards/planning.md` 更新 todo-archive / roadmap 状态，并在报告中提出下一阶段建议；不擅自启动下一阶段。
- 报告：中文 ≤15 行；包含本轮队列与阻塞原因、已完成条目与提交 sha、门禁结果、推送与 CI 状态或本地待推 commits、剩余条目与下次起点、需人工决策项。
