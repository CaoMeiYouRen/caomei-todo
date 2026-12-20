# AI 协作规范

> 版本：v1.2 │ 日期：2026-12-21
> 规则只写一次：流程在本文，代理细节在全局 canonical agents 与 `.ai/overrides/`，技能细节在全局 canonical skills 与 `.ai/overrides/skills/`。

## 1. 任务开局

1. 读 `AGENTS.md` 与本次任务相关的 `docs/design/0*-*.md`；UI 任务先读 [UI 设计审计](../design/08-ui-design-audit.md)。
2. 检查 `git status`；有未提交改动先处理或说明，不在脏工作区上叠加无关改动。
3. 检查远程与 CI：`git fetch`、`git log HEAD..@{u}`、最近一次 Actions 结论；有失败先判断是否阻塞当前任务。
4. 涉及范围变化时，先在 `docs/design/04-roadmap.md` 或 `docs/plan/todo.md` 登记，不静默扩写。
5. 需要外部事实（库版本、API 行为、平台限制）时先查官方文档，不凭训练记忆下结论。

## 2. PDTFC 循环

| 阶段 | 做什么 | 出口 |
| --- | --- | --- |
| P Plan | 明确目标、约束、验收；定位受影响文件与调用链 | 方案与文件清单 |
| D Do | 最小改动实现；遵守 [开发规范](./development.md) | 可运行改动 |
| T Test | 跑本次相关的最小充分检查；必要时补测试 | 证据 |
| F Fix | 修根因；同一问题失败两次先搜索 / 重新分析 | 失败用例转绿 |
| C Commit | 过 Review Gate；按 Conventional Commits 提交 | 可回溯提交 |

## 3. 角色与技能

全局安装的上游 canonical 代理只有 `product-manager`、`full-stack-master`、`ui-validator`；其余职责由对应技能承担，不虚构代理名。

| 角色 / 技能 | 形态 | 负责 | 不负责 |
| --- | --- | --- | --- |
| `@product-manager` | agent | 需求澄清、范围判定、验收标准、规划更新 | 直接写实现 |
| `@full-stack-master` | agent | 默认开发主责，驱动 PDTFC 与跨端实现 | 绕过审查直接宣布完成 |
| `@ui-validator` | agent | 真实渲染的 UI 审计、响应式 / 主题 / 可访问性证据 | 只凭代码推断 UI 合格 |
| `code-reviewer` | skill | Review Gate、正确性 / 安全 / 架构 / 可删除代码 | 代替实现者修代码 |
| `security-guardian` | skill | 鉴权、权限、密钥、依赖与外部调用审计 | 以“没有后端”为由跳过供应链 |
| `test-engineer` | skill | 测试设计、补测、失败复现 | 替代产品验收 |
| `documentation-specialist` | skill | 文档同步、ADR、变更记录 | 写与代码不一致的说明 |

## 4. Review Gate

- 提交前至少确认：类型检查、Lint、相关测试、构建通过；UI 改动附真实渲染证据。
- blocker 未修复不得提交；warning 必须修复或登记例外与复查条件。
- Review 结论写清范围、覆盖矩阵、未覆盖边界与残余风险，不以“看起来没问题”代替证据。
- UI 审计与 Review Gate 的 `audit-depth` 是正交概念，不能互相替代。

## 5. 交接

- 实现完成 → `code-reviewer`；涉及界面 → `ui-validator`；涉及鉴权 / 密钥 / 依赖 → `security-guardian`。
- 交接时给出：改动文件、验证命令与结果、未覆盖边界、需要对方判断的问题。
- 不把“已修改”当成“已验证”；不把模拟器结果当成真机结果。
