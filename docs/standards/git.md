# Git 规范

> 版本：v1.0 │ 日期：2026-12-06

## 1. 分支与同步

- 主分支 `master`；功能分支从最新 `master` 切出，命名 `feat/<topic>` / `fix/<topic>` / `docs/<topic>`。
- 开始改动前检查 `git status`；有未提交改动先处理或说明。
- 开始改动前 `git fetch`，检查 `git log HEAD..@{u}`；有远程新提交先同步，冲突必须先修复。
- 不使用 `--force` 推送共享分支；不改写他人已推送的历史。

## 2. 提交

- 遵循 Conventional Commits：`<type>(<scope>): <description>`。
- 常用 type：`feat` / `fix` / `docs` / `refactor` / `test` / `chore` / `perf` / `ci`。
- 一个提交一个逻辑变更；文档修正与代码实现分开提交。
- 提交消息用中文或用户使用的语言；描述写“做了什么、为什么”，不写空话。
- 破坏性提交必须人工确认，并在消息中记录确认结论。
- 必须通过 husky 钩子（commitlint / lint-staged）；禁止 `--no-verify`。

## 3. 推送

- **未经用户明确要求，不得 `git push`**。推送前先报告本地提交与待推送范围，等待授权。
- 推送后监控 Actions；失败先定位再修，不重复空推。
- 不在 CI 未绿时触发 Release；Release 的触发策略见工作流文件与 [审计规范](./audit.md)。

## 4. 冲突与大改动

- 冲突先理解双方意图，再决定保留；不整段丢弃他人改动。
- 大改动先框架后细节，小步提交；每个提交保持可回退。
- 不批量删除文件；删除单个明确路径，删除前复核路径。
