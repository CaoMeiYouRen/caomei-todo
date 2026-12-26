# 实例维护者 CLI 重置密码与软删除边界安全摘要（M10 K1.3）

> 日期：2026-12-26 │ 范围：`user:reset-password` 密码重置（标准输入读取、better-auth 哈希、credential account 更新 / 新建、会话撤销）、`user:delete` 软删除边界（禁用 + 撤销会话、保留用户 / 任务 / 附件数据、可恢复）、`--purge` / `--anonymize` 未授权拒绝、备份与回滚说明
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。
> 说明：本轮实现 M10.1.3（K1.3）可推进部分，不实现匿名化 / 物理清理 / 任务与附件物理删除；不读取 `migration/` 真实数据 / 样本 / token；测试全部使用合成 SQLite fixture。

## 1. 结论

- **结论：Pass（本地密码重置与软删除边界安全审计，audit-depth=deep；security-guardian 第 1 / 2 轮均 Pass（0 blocker / 0 warning），S1–S3 已闭环；独立 code-reviewer Review Gate 第 2 轮 Pass；记录见 §6）。**
- audit-depth：`deep`。覆盖新密码输入与日志边界、better-auth 密码哈希兼容、credential account 更新 / 新建、旧会话失效、事务回滚、确认契约与 dry-run、软删除数据可恢复、任务 / 附件数据不变、`--purge` / `--anonymize` 拒绝、备份 / 回滚说明与依赖 / 网络边界。
- 实现要点：
  - `server/services/users/maintenance.ts`：`validateNewPassword` 强制 8–128 字符（与 better-auth 配置共用常量）；`applyUserPasswordReset` 使用 `better-auth/crypto` 的 `hashPassword`（与登录验证同一算法），在 `BEGIN IMMEDIATE` 事务内按目标 ID 重查并再次校验 raw `confirm`，更新已有 `providerId=credential` 的 `account.password` 或新建缺失的 credential account，更新 `user.updatedAt`，删除目标全部 `session`，失败整体回滚；不返回 / 不输出密码或哈希；`assertUserPasswordResetSchema` 在 dry-run / apply 均检查 `user/session/account` 必要列 fail-closed；发现多个 credential account 时 fail-closed 提示人工清理。
  - `delete` action 复用禁用事务：设置 `disabled=1` 并删除全部 `session`，保留用户行、任务、附件与其他用户数据；`enable` 可恢复；不实现匿名化 / 物理清理。
  - `scripts/user-maintenance.ts`：新增 `delete` / `reset-password` 子命令与 `--password-stdin`、`--purge`、`--anonymize` 解析；新密码仅从标准输入读取（不提供 `--password` 命令行参数；支持测试注入 `readStdin`），日志 / 错误 / JSON 不回显密码；`--purge` / `--anonymize` 在读取 DB 前直接拒绝（退出码 `1`）；`reset-password --apply` 缺 `--password-stdin` 直接拒绝；dry-run 不读取密码、不写库；`reset-password` dry-run / apply 前置均检查 `account` schema。
  - `package.json`：新增 `user:delete` / `user:reset-password` 脚本；无新增依赖。
- 关键安全控制：
  1. **密码输入边界**：仅 `--password-stdin`；命令行不接受明文密码参数；错误 / 日志 / JSON 不含新密码；测试断言输出不含新旧密码及密码哈希 / token 哨兵。
  2. **密码哈希由库管理**：使用 better-auth 导出的 `hashPassword`（scrypt）；不手写哈希算法；集成层验证重置后旧密码失败、新密码可登录。
  3. **旧会话失效**：重置密码在同一事务内删除目标全部 `session`；集成层验证旧 cookie 访问 `/api/lists` 401、重新登录新密码可用。
  4. **缺失 credential account 兼容**：无 credential account 的用户重置时新建 `providerId=credential` / `accountId=userId` 账户并写入哈希；已有账户更新密码；不触碰其他 provider 账户。
  5. **dry-run / 确认 / 回滚**：默认 dry-run 不读密码不写库；写入必须 `--apply` + 匹配目标 ID / 邮箱的 `--confirm`（事务内再次校验）；`session` 删除触发器失败时密码哈希、账户与会话整体回滚；目标不存在退出码 `3` 且不读密码。
  6. **软删除与不删除用户数据**：`delete` 仅禁用 + 撤销会话，不删除用户行 / 任务 / 附件；测试断言删除前后 `user` / `tasks` / `attachments` 计数一致，其他用户会话保留，`enable` 可恢复；`--purge` / `--anonymize` 显式拒绝，不越权实现物理清理。
  7. **备份 / 回滚文档**：指南 §4 / §4.1 明确变更前 `pnpm db:backup`、误操作恢复路径、`pnpm db:restore` 备份恢复、物理清理前置条件及禁止直接物理删除用户（better-auth 删除会导致任务 / 列表级联丢失）。
  8. **切片规模**：延续 K1.2 的认证与服务基础，K1.3 新增 / 修改非测试源码 3 文件（服务层、CLI、package.json），新增源码约 190 行，满足单条目 ≤10 代码文件 / ≤800 行新增。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 密码输入与不泄露 | `--password-stdin` 必填、短密码拒绝、dry-run 不读 stdin、日志 / JSON / 错误不含密码 | `user-maintenance.spec.ts` reset-password 用例；集成层断言输出不含新旧密码 |
| 哈希与登录兼容 | better-auth `hashPassword` 写入、`verifyPassword` 校验；集成层旧密码失败 / 新密码登录成功 | `user-maintenance.spec.ts` 重置用例；`user-maintenance-auth.spec.ts` 重置集成用例 |
| 旧会话失效 | 重置事务删除目标全部 session；旧 cookie 401 | 单测 `readSessionOwners`；集成层旧 cookie `/api/lists` 401 |
| credential account 更新 / 新建 | 已有账户更新、缺失账户新建；其他用户账户不受影响 | `user-maintenance.spec.ts` 重置 + 无账户用例；`readCredentialPasswords` 断言 |
| dry-run / 确认契约 | dry-run 文件哈希不变；缺 `--password-stdin` / 缺确认 / 错确认 / 短密码拒绝且不读密码 | `user-maintenance.spec.ts` 守卫用例 |
| 事务回滚 | `session` 删除触发器失败后密码哈希、会话、用户状态回滚 | `user-maintenance.spec.ts` 回滚用例 |
| 软删除数据保留 | `delete` 禁用 + 撤销会话；用户 / 任务 / 附件计数不变；可 `enable` 恢复 | `user-maintenance.spec.ts` delete 用例 |
| 物理清理边界 | `--purge` / `--anonymize` 拒绝且不改库；文档记录前置条件 | `user-maintenance.spec.ts` 拒绝用例；指南 §4.1 |
| 目标不存在 / 缺列 | 不存在退出码 3 不回显输入；缺 `disabled` 列 fail-closed；`account` 列检查 | `user-maintenance.spec.ts` reset / 缺列用例 |
| 敏感字段不泄露 | 新旧密码、密码哈希、token、verification、任务 / 附件哨兵不出现在日志 / JSON / 错误 | 单测哨兵断言 |
| 依赖与网络 | 无新增依赖；无网络 / 外部请求；未读取真实数据 | `package.json` diff；源码扫描 |
| 质量门与文档同步 | `pnpm check`；规划 / 文档 / 审计摘要门禁；Review Gate + security-guardian | 见 §4 与 §6 |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `server/services/users/maintenance.ts` 密码重置 | 使用库哈希、事务内更新账户 + 删除会话、失败回滚、不输出密码 | `hashPassword` + 立即事务；触发器失败回滚；dry-run 不读取密码；无密码输出 | `user-maintenance.spec.ts` reset 用例；集成层登录验证 | 保持；密码强度策略仍由管理员负责 | verified |
| `scripts/user-maintenance.ts` 输入与日志 | 不接受命令行明文密码；stdin 单行读取；不泄露新密码 | 仅 `--password-stdin` + `readStdin`；日志 / 错误 / JSON 无密码；short/缺确认错误不含输入 | 单测 / 集成断言 | 保持；交互式 TTY 提示未实现，使用管道 / `read -rs` | verified |
| `server/services/users/maintenance.ts` / CLI 软删除 | 默认不物理删除任务 / 附件 / 用户；可恢复；物理清理不越权 | `delete` = disable + revoke，保留用户 / 任务 / 附件；`--purge` / `--anonymize` 拒绝；`enable` 恢复 | `user-maintenance.spec.ts` delete 用例；指南 §4.1 | 待用户单独授权后再设计物理清理（先备份 + 保留策略） | verified（物理清理未授权） |
| `server/services/users/maintenance.ts` / CLI 安全建议 S1–S3 | 重复 credential account / account schema 预检 / 文档措辞与统计一致 | S1 改为多条 credential account 时 fail-closed；S2 `assertUserPasswordResetSchema` 用于 dry-run/apply 并补缺 account 表测试；S3 指南停机含恢复措辞与行数对齐 | `user-maintenance.spec.ts` 重复账户 / 缺 account 测试；指南 §4 / 审计摘要同步 | 保持；审计摘要已登记残余 | fixed / verified |
| `docs/guides/user-maintenance.md` 文档 | 重置密码命令、软删除语义、备份 / 回滚、物理清理前置条件准确 | 指南 §1–§5 与 §4.1 已同步；部署 / 架构 / 计划同步 | 文档核对；门禁检查 | 保持；K1.3 完成后随进度回填 | verified |
| 独立审查 | security-guardian 专项与 Review Gate Pass | security-guardian 第 1 / 2 轮均 Pass（0 blocker / 0 warning，S1–S3 闭环）；code-reviewer 第 2 轮 Pass（RG-B1 / RG-W1 / RG-S2 关闭；RG-S1 为测试文件 max-lines warning 保留 follow-up） | `artifacts/security/2026-12-26-user-maintenance-password-delete/security-review.md`；`artifacts/review-gate/2026-12-26-m10-k1-3.md` | 保持；后续切片继续按同一边界审计 | fixed / verified |

## 4. 关键实测值

- 定向单元测试：`pnpm exec vitest run tests/unit/scripts/user-maintenance.spec.ts tests/unit/auth/auth-disabled.spec.ts` → 2 文件 / 25 测试通过（K1.3 新增 5 个用例，含重复 credential account / 缺 account 表）。
- 集成层定向：`pnpm build` 后 `pnpm exec vitest run --config vitest.integration.config.ts tests/integration/user-maintenance-auth.spec.ts` → 1 文件 / 4 测试通过。
- 全量质量门：`pnpm check` 通过（105 文件 / 642 单测、integration 3 文件 / 13 测试；build / smoke / lint / css / md / typecheck / plan / docs / audit / ai 全绿；eslint 0 error / 2 warnings 为测试文件 max-lines 告警；日志 `/tmp/opencode/m10-k13-check-r2.log`，证据 `artifacts/security/2026-12-26-user-maintenance-password-delete/controls.txt`）。
- 规划 / 文档门禁：`pnpm plan:check`、`pnpm docs:links:check`、`pnpm audit:docs:check`、`pnpm lint:md:check` 通过。
- 源码扫描：无网络请求 / 真实数据读取；`package.json` 仅新增 `user:delete` / `user:reset-password` 脚本，无新增依赖。
- 独立审查：security-guardian 第 1 / 2 轮均 Pass（0 blocker / 0 warning，S1–S3 闭环）；code-reviewer Review Gate 第 1 轮 Reject（RG-B1 文档行）→ 第 2 轮 Pass（0 blocker）；记录见 §6。

## 5. 未覆盖边界与残余风险

- **匿名化 / 物理清理未实现**：只提供软删除边界与拒绝开关；任何物理清理 / 匿名化需用户单独授权、先备份、明确保留策略、独立 dry-run 与安全审计；不得直接调用 better-auth 物理删除用户（会级联删除任务 / 列表数据）。
- **密码策略**：仅校验长度 8–128 与 better-auth 配置一致；不做复杂度 / 泄露密码库检查；新密码经管道传入，不落盘、不写 shell 历史（由调用者使用 `read -rs` 避免命令历史记录）。
- **CLI 不自动备份**：变更前需人工执行 `pnpm db:backup`；回滚依赖变更前备份或 `user:enable`；未做自动备份集成。
- **无 credential account / 重复 credential account 的旧数据**：新建 credential account 使用 `uuidv7` ID；若历史数据存在多条匹配的 `providerId=credential` 账户，`reset-password` 会 fail-closed（不更新、不新建、不删会话）并提示先人工清理，标记单测已覆盖；其他 provider 账户不变；重复账户的人工清理另行评估。
- **并发与存储**：写事务 `BEGIN IMMEDIATE` + `busy_timeout=5000`，高并发下可能返回 SQLite busy（退出码 2 并回滚）；未做并发压测；未读取真实数据库 / token / `.env`；Windows 与不同 SQLite 版本未实测。
- **无交互式密码输入**：当前必须经 stdin 或测试注入；TTY 隐藏输入提示未实现。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-26-user-maintenance-password-delete/`（`tests.txt`、`controls.txt`、`help.txt`、`security-review.md`）。
- 代码：`server/services/users/maintenance.ts`、`scripts/user-maintenance.ts`、`package.json`。
- 测试：`tests/unit/scripts/user-maintenance.spec.ts`、`tests/integration/user-maintenance-auth.spec.ts`。
- 文档：`docs/guides/user-maintenance.md`、`docs/guides/deployment.md`、`docs/design/02-architecture.md`、`docs/plan/todo.md`（K1.3 已完成，3 / 6）、`docs/plan/roadmap.md`（3 / 6）。
- 审查记录：`artifacts/review-gate/2026-12-26-m10-k1-3.md`（code-reviewer 第 1 轮 Reject → 第 2 轮 Pass）；`artifacts/security/2026-12-26-user-maintenance-password-delete/security-review.md`（security-guardian 第 1 轮 Pass + 第 2 轮修复闭环 Pass）。
