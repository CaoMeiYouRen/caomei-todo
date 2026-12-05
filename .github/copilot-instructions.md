# Copilot Instructions

请阅读项目根目录的 `AGENTS.md`，它包含本项目完整的 AI 行为准则、PDTFC 工作流、质量红线与安全约束。请严格遵循其中的约定。

补充要点：

- 项目是 **Nuxt 4 + Vue 3 + TypeScript strict** 的个人任务管理器（Microsoft To Do 的精神续作）。
- 组件库只用 **caomei-ui `^1.6.0`**；禁止 PrimeVue / Vant / Element Plus；禁止 Tailwind / UnoCSS。
- 样式用 SCSS + BEM + CSS 变量；数据一期用 SQLite + TypeORM；校验用 Zod。
- 提醒必须服务端计算并在发送前 claim；MCP server 不直连数据库。
- 文档事实源与规范入口见 `AGENTS.md` 与 [docs/standards/index.md](../docs/standards/index.md)。
- 提交必须符合 Conventional Commits，且未经用户明确要求不得 `git push`。
- `security-guardian` / `ui-validator` 的 canonical 定义以上游为准；项目差异只在 `.ai/overrides/skills/`。
- 若无法访问 `.github/agents/`、`.github/skills/` 或 `.ai/overrides/`，请显式说明，并按 `AGENTS.md` 的默认路径执行。
