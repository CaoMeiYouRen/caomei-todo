# AI 资产治理

> 版本：v1.1 │ 日期：2026-12-21
> 上游：`CaoMeiYouRen/cmyr-skills-agents`。项目只维护差异，不复制第二套通用规则。

## 1. 目录与权威源

| 路径 | 作用 | 维护方式 |
| --- | --- | --- |
| `AGENTS.md` | 项目级唯一权威事实源 | 手工维护 |
| 全局技能目录（OpenCode `~/.config/opencode/skills`） | canonical 技能 | 上游维护，项目不 vendor |
| 全局代理目录（OpenCode `~/.config/opencode/agents`） | canonical 代理 | 上游维护，项目不 vendor |
| `.ai/overrides/skills/` | 项目覆盖层 | 手工维护，只写差异 |
| `docs/standards/` | 项目规范正文 | 手工维护 |
| `.claude/settings.json` 等工具配置 | 平台适配 | 手工维护；不维护技能 / 代理镜像 |

`security-guardian`、`ui-validator`、`code-reviewer`、`conventional-committer` 的 canonical 定义以全局安装为准；项目只维护 `.ai/overrides/skills/<name>.md`。项目不保留 `.github/skills/`、`.github/agents/` 本地副本，也不保留 `.ai/manifest.json` 快照；覆盖层是文本约定，不做运行时自动合并。

## 2. 全局资产与校验

- 必需技能：`context-analyzer`、`documentation-specialist`、`full-stack-master`、`quality-guardian`、`requirement-analyst`、`security-guardian`、`technical-architect`、`test-engineer`、`ui-validator`、`code-reviewer`、`conventional-committer`。
- 必需代理：`full-stack-master`、`product-manager`、`ui-validator`；`ui-validator` 的 agent id 与显示名统一为 `UI Validator (UI 设计质量审查专家)`。
- 安装 / 更新由 `cmyr-skills-agents` 的 `scripts/sync-skills.mjs`、`scripts/sync-agents.mjs` 执行（需用户明确授权）；不安装 deprecated 或 `.rationale`。
- `pnpm ai:check` 调用上游 `scripts/check-project-ai-assets.mjs --project . --skip-global --strict`；上游目录取 `CMYR_SKILLS_AGENTS_DIR` 或同级 `../cmyr-skills-agents`。
- 未检出上游仓库的环境（如 CI）仅执行项目侧结构兜底校验：禁止本地 vendor / 过期 manifest / 失效平台镜像，校验覆盖层 frontmatter 与必需文件。
- 需要包含全局目录的完整校验时，在已安装全局资产的机器运行 `node ../cmyr-skills-agents/scripts/check-project-ai-assets.mjs --project . --strict`（不加 `--skip-global`）。

上游改进优先向上游提 issue / PR，不在项目内长期保留通用改动。

## 3. 项目覆盖层

覆盖文件只写项目差异：入口、命令、阈值、证据路径、反模式。通用方法、十域判据与反模式不重复抄写；frontmatter 标明 `name` / `upstream` / `scope: project`。

当前覆盖：

- `.ai/overrides/skills/ui-validator.md`：Nuxt + caomei-ui 的入口、视口、主题、证据路径。
- `.ai/overrides/skills/security-guardian.md`：本地账号、MCP、提醒、SQLite 备份与 Graph 迁移的安全面。
- `.ai/overrides/skills/code-reviewer.md`：Review Gate 事实源、项目验证命令与证据路径。
- `.ai/overrides/skills/conventional-committer.md`：提交命令、钩子、推送边界与破坏性确认。

## 4. 审计与节奏

- 项目声明见 [审计规范](./audit.md)：`tier=normal`、`externalExposure=public`。
- 每次发布前至少一次安全审计与 UI 审计；每个页面 / 组件新改至少一次专项 UI 审计。
- 审计摘要落 `docs/audits/`；原始截图、JSON、trace 落 `artifacts/`（gitignored）。
- 审计未闭环的 blocker 不得进入发布。

## 5. 存在性与去重

- 每个项目技能 / 覆盖必须能回答“什么条件下删除或合并”；场景消失即进入弃用，不因“以后可能用得上”长期保留。
- 同一规则只写一次：技能里有就不在规范里复述；规范里有就不在 AGENTS 里再抄。
- 项目不平行引入第二套组件库、第二套规范或第二套技能目录。
