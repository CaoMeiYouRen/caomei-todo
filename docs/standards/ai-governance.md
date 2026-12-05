# AI 资产治理

> 版本：v1.0 │ 日期：2026-12-06
> 上游：`CaoMeiYouRen/cmyr-skills-agents`。项目只维护差异，不复制第二套通用规则。

## 1. 目录与权威源

| 路径 | 作用 | 维护方式 |
| --- | --- | --- |
| `AGENTS.md` | 项目级唯一权威事实源 | 手工维护 |
| `.github/skills/` | 上游 L0 技能快照 | 由 `cmyr-template-cli` 生成，不手工改 |
| `.github/agents/` | 上游 L0 代理快照 | 同上 |
| `.ai/manifest.json` | 快照来源、commit、文件哈希 | 由 CLI 写入 |
| `.ai/overrides/skills/` | 项目覆盖层 | 手工维护，只写差异 |
| `docs/standards/` | 项目规范正文 | 手工维护 |
| `.claude/`、`.agents/`、`.opencode/` | 指向 `.github/` 的平台镜像 | 符号链接，不手工维护 |

`security-guardian`、`ui-validator` 的 canonical 定义以上游 / 全局安装为准；项目只维护 `.ai/overrides/skills/<name>.md`。快照中若存在同名副本，以覆盖层为准，不手工修改快照。

## 2. 更新快照

```bash
npx cmyr-template-cli ai-update -p .
```

更新后：

1. 检查 `.ai/manifest.json` 的 `source.commit` 与 `generatedAt`。
2. 检查 `git diff .github/skills .github/agents`，确认没有项目本地改动被覆盖。
3. 快照更新与项目覆盖分开提交，提交消息说明上游 commit。

上游改进优先向上游提 issue / PR，不在项目内长期保留通用改动。

## 3. 项目覆盖层

覆盖文件只写项目差异：入口、命令、阈值、证据路径、反模式。通用方法、十域判据与反模式不重复抄写。

当前覆盖：

- `.ai/overrides/skills/ui-validator.md`：Nuxt + caomei-ui 的入口、视口、主题、证据路径。
- `.ai/overrides/skills/security-guardian.md`：本地账号、MCP、提醒、SQLite 备份与 Graph 迁移的安全面。

## 4. 审计与节奏

- 项目声明见 [审计规范](./audit.md)：`tier=normal`、`externalExposure=public`。
- 每次发布前至少一次安全审计与 UI 审计；每个页面 / 组件新改至少一次专项 UI 审计。
- 审计摘要落 `docs/audits/`；原始截图、JSON、trace 落 `artifacts/`（gitignored）。
- 审计未闭环的 blocker 不得进入发布。

## 5. 存在性与去重

- 每个项目技能 / 覆盖必须能回答“什么条件下删除或合并”；场景消失即进入弃用，不因“以后可能用得上”长期保留。
- 同一规则只写一次：技能里有就不在规范里复述；规范里有就不在 AGENTS 里再抄。
- 项目不平行引入第二套组件库、第二套规范或第二套技能目录。
