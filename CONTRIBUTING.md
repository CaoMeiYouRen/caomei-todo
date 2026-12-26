# 贡献指南

感谢你愿意参与 caomei-todo。项目仍处于 M0 脚手架阶段，接口、数据模型与 UI 都可能调整；提交较大改动前，请先开 Issue 讨论方向，避免重复劳动。

## 开始之前

- 阅读 [README](README.md)、[AGENTS.md](AGENTS.md) 与 [规范索引](docs/standards/index.md)。
- 搜索已有 [Issues](https://github.com/CaoMeiYouRen/caomei-todo/issues) 与 [Pull Requests](https://github.com/CaoMeiYouRen/caomei-todo/pulls)。
- 安全问题不要公开 Issue，按 [SECURITY.md](SECURITY.md) 私下报告。
- 参与即表示同意遵守[贡献者公约](CODE_OF_CONDUCT.md)。

## 开发环境

要求：

- Node.js `^22.13.0 || >=24`（推荐 24 LTS，以 `.nvmrc` 为准；受 caomei-ui 1.9.1 engines 约束）
- pnpm 11（以 `package.json` 的 `packageManager` 为准）

```bash
git clone https://github.com/CaoMeiYouRen/caomei-todo.git
cd caomei-todo

pnpm install
cp .env.example .env
# 编辑 .env，至少设置 SESSION_SECRET 与 DATABASE_URL

pnpm dev
```

## 提交前检查

```bash
pnpm check
```

等价于：

```bash
pnpm ai:check
pnpm lint:check
pnpm lint:css:check
pnpm lint:md:check
pnpm typecheck
pnpm test
pnpm build
```

- UI 改动需附真实浏览器截图或可复现的验证步骤；没有渲染证据不宣称 UI 合格。
- 数据库变更必须带 migration。
- 文档变更跑 `pnpm lint:md:check`，链接使用相对路径。
- 不提交 `.env`、token、密码、频道密钥或原始迁移导出。

## 提交规范

- 使用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/v1.0.0/)：`feat` / `fix` / `docs` / `refactor` / `test` / `chore` / `perf` / `ci`。
- 一个提交一个逻辑变更；文档修正与代码实现分开提交。
- 项目使用 commitizen + commitlint + husky，推荐 `pnpm commit`。
- 禁止 `--no-verify` 跳过钩子。
- 未经维护者明确要求，不要执行 `git push`。

## Pull Request

1. 从最新 `master` 切出分支：`feat/<topic>` / `fix/<topic>` / `docs/<topic>`。
2. 保持改动聚焦；超出范围的想法先登记 Issue / Backlog。
3. 在 PR 描述中写清：改了什么、为什么、验证命令与结果、未覆盖边界。
4. UI / 交互改动附截图或录屏；安全相关改动说明影响面与回滚方式。
5. 等待 CI 全绿与 Review；blocker 未修复不合入。

## 报告 Bug

请提供：

- 最小可复现步骤与预期 / 实际结果。
- 版本、运行环境（Node / pnpm / 浏览器 / 操作系统）、部署方式。
- 相关日志（先脱敏）或截图。
- 如果是数据问题，说明是否可导出最小样本；不要附带真实任务正文或密钥。

## 功能请求

请描述使用场景、当前替代方案与期望结果。项目优先做 To Do 核心替代与 AI 可指派执行者；与这两点无关的功能可能进入 Backlog 或不做。

## 行为准则

请保持友善、具体、可执行。人身攻击、骚扰、泄露他人隐私或发布未脱敏数据会被移出协作。
