---
name: conventional-committer
upstream: CaoMeiYouRen/cmyr-skills-agents@b03a473173364a6fe8e6617df9b0318e48d4a210
scope: project
---

# conventional-committer 项目覆盖

> 全局 `conventional-committer` 的工作流、破坏性提交人工确认与检查脚本照常执行；本文件只写项目提交命令、门禁与推送边界，冲突时以本文件为准。

## 1. 项目提交与推送边界

- 分支与推送规则见 [Git 规范](../../../docs/standards/git.md)：主分支 `master`；未经用户明确要求不得 `git push`，推送前报告本地提交范围；CI 未全绿不触发 Release。
- `AGENTS.md` 改动必须取得用户单独授权，且文档修正与代码实现分开提交；不把无关治理改动夹带进功能提交。
- 提交前按 [测试规范](../../../docs/standards/testing.md) §4 跑与改动相关的最小充分检查；发布前或跨端改动跑 `pnpm check`。
- 破坏性变更先按项目 [Git 规范](../../../docs/standards/git.md) §2 取得人工确认并记录 `Breaking-Review:`，再按全局技能要求运行 `check-breaking-change.mjs`（脚本路径以全局技能目录为准）。

## 2. 项目钩子与工具

- 项目使用 `commitlint-config-cmyr`、husky 与 lint-staged；提交必须通过钩子，禁止 `--no-verify`。
- 可交互生成消息：`pnpm commit`（commitizen）；自动提交流程仍须先过 Review Gate 并确认工作区仅包含本次逻辑变更。
- 提交消息使用中文（或用户指定语言），type / scope 使用英文；文档改动单独提交并跑 `pnpm lint:md:check`。
