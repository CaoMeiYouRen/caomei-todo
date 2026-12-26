# 实例维护者 CLI 禁用 / 启用与撤销会话安全摘要（M10 K1.2）

> 日期：2026-12-26 │ 范围：better-auth `user.disabled` 持久化与旧库迁移、禁用用户登录拦截、既有会话撤销与 401 防线、`user:disable` / `user:enable` / `user:revoke-sessions` 的 dry-run / 确认契约 / 事务回滚与数据不变性
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。
> 说明：本轮仅实现 M10.1.2（K1.2），不实现重置密码、删除 / 匿名化或物理清理（由 M10.1.3 另行实现与审计）；不读取 `migration/` 真实数据 / 样本 / token；测试全部使用合成 SQLite fixture。

## 1. 结论

- **结论：Pass（本地账号禁用 / 启用 / 撤销会话安全审计，audit-depth=deep；security-guardian 第 1 / 2 轮均 Pass（0 blocker），F1 / F3 / F4 / F5 已关闭、F2 文档残留已修复并登记残余；独立 Review Gate 逐轮记录见 `artifacts/review-gate/2026-12-26-m10-k1-2.md`）。**
  审查记录：`artifacts/security/2026-12-26-user-maintenance-disable/security-review.md`（security-guardian）；`artifacts/review-gate/2026-12-26-m10-k1-2.md`（code-reviewer）。
- audit-depth：`deep`。覆盖认证状态持久化与 old DB 迁移、登录会话创建拦截、受保护 API 禁用防线、会话删除与禁用状态同事务、dry-run 零写入、确认契约与输入不回显、事务失败回滚、任务 / 附件数据不变性、敏感字段不泄露、无外部网络 / 依赖、文档 / 规划同步。
- 实现要点：
  - `server/utils/auth-config.ts`：better-auth `user.additionalFields.disabled`（`type: boolean`、`defaultValue: false`、`input: false`、`returned: true`）；`session.create.before` 查询 `user.disabled` 并在禁用时抛出 `FORBIDDEN` / `USER_DISABLED`；`session.create.after` 复查禁用状态并删除会话 + 抛错，收窄登录与禁用并发窗口；`isDisabledFlag` / `isUserDisabled` 统一解析 0/1 / 布尔 / 字符串；`createAuthOptions` 供应用与测试共用。
  - `server/utils/auth.ts`：保持启动期数据库 WAL / foreign_keys 与 `better-auth/db/migration` 应用 schema；改用 `createAuthOptions`，不新增依赖。
  - `server/utils/session.ts`：`requireUser` 对 `session.user.disabled` 为真时一律返回 401（纵深防御，避免残留会话绕过）。
  - `server/services/users/maintenance.ts`：`assertUserMutationSchema` 要求 `disabled` 列存在；`planUserMutation` 生成 dry-run 预览；`applyUserMutation` 在 `BEGIN IMMEDIATE` 事务内按目标 ID 重查并再次校验确认值、更新 `disabled`（必要时 `updatedAt`）并删除全部 `session`，失败回滚；只触碰 `user` / `session`，不查询或修改任务 / 附件 / account 数据。
  - `scripts/user-maintenance.ts`：新增 `disable` / `enable` / `revoke-sessions` 命令，默认 dry-run，写入必须 `--apply --confirm <ID 或邮箱>`；只读命令继续拒绝 `--apply` / `--confirm`；退出码沿用 `0/1/2/3`；输出只含白名单元数据与变更计数。
- 关键安全控制：
  1. **禁用持久化与迁移**：better-auth 旧库迁移自动补 `disabled` 列并保留既有用户（默认 0）；客户端 API 不能写 `disabled`（`input: false`）。
  2. **登录拦截**：禁用用户即使密码正确也会在 `session.create.before` 被拒绝（403 / `USER_DISABLED`），不产生新会话。
  3. **既有会话失效**：禁用或撤销会话在同一事务内删除目标用户全部 `session`；集成层验证旧 cookie 访问 `/api/lists` 返回 401；`requireUser` 使用共享 `isDisabledFlag` 额外拒绝禁用用户会话，集成层直接构造“保留 session 但 `user.disabled=1`”场景验证业务 API 返回 401。
  4. **启用语义安全**：启用已禁用账号时清除残留旧会话，避免旧凭据复活；对已启用账号执行 `enable` 为幂等无操作，不误踢在线会话；启用后可重新登录。`session.create.after` 复查禁用状态作为登录 / 禁用并发窗口的第二道防线。
  5. **dry-run 与确认契约**：未 `--apply` 不写库（文件哈希 / 任务计数不变）；`--apply` 必须匹配目标 ID 或邮箱的 `--confirm`；缺确认 / 错确认 / 与 `--dry-run` 冲突均退出码 1 且不写库；确认 / 错误信息不回显输入。
  6. **失败回滚**：注入 `session` 删除触发器失败后，`user.disabled` 与会话均回滚到原状态，不产生半成品；目标不存在返回退出码 3 且无写入。
  7. **数据与隐私边界**：变更前后 `tasks` / `attachments` 计数一致、其他用户会话不受影响；日志 / JSON 不含密码哈希、会话 token、verification 值、任务 / 附件内容；不读取真实数据。
  8. **切片规模**：非测试源码 6 文件（`auth-config.ts`、`auth.ts`、`session.ts`、`maintenance.ts`、`user-maintenance.ts`、`api-errors.ts`），新增源码约 330 行；含 3 个测试文件共 9 个代码文件，测试与文档按项目口径不计入单条目 ≤10 代码文件 / ≤800 行新增；提交按 auth 核心 / CLI 与单测 / 集成与文档拆批。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 旧库迁移与默认值 | 旧 schema 用户表 + 既有用户；better-auth 迁移补 `disabled` 列；新注册用户默认 false | `tests/unit/auth/auth-disabled.spec.ts` 用例 1 |
| 禁用登录拦截 | 真实 better-auth `signInEmail` 在禁用后被拒（FORBIDDEN）；客户端 `update-user` 写 `disabled` 被拒 / 注册忽略 `disabled` | `auth-disabled.spec.ts` 用例 1/2；集成层 `sign-in/email` 非 2xx |
| 既有会话失效 | 禁用后旧 cookie 访问受保护 API 401；撤销会话后旧 cookie 401 | 集成层 `user-maintenance-auth.spec.ts` 用例 1/2；`getSession` 单元断言 null |
| 纵深防御 | `requireUser` 拒绝禁用用户会话；保留 session 行但 `user.disabled=1` 时业务 API 401；共享 `isDisabledFlag` 覆盖 `'true'` 等形态 | `session.ts` + `auth-config.ts` 代码审阅；`auth-disabled.spec.ts` 归一化断言；集成层用例 3 |
| dry-run 零写入 | 文件哈希 / 任务计数不变；预览前后状态与待撤销会话数 | `user-maintenance.spec.ts` 禁用 / 启用 / 撤销会话 dry-run 断言 |
| 确认契约 | 缺确认 / 错确认 / 互斥 / 只读命令拒绝 / 不回显确认值 | `user-maintenance.spec.ts` 新用例 + 既有确认契约单测 |
| 事务原子性 / 回滚 | `session` 删除触发器失败后用户状态与会话回滚；事务内复核确认值 | `user-maintenance.spec.ts` 失败回滚用例；`applyUserMutation` 事务内 `resolveMutationConfirmation` |
| 登录 / 禁用并发 | `session.create.before` + `session.create.after` 复查禁用并清理残留会话 | `auth-config.ts` 代码审阅；审计摘要 §5 记残余风险 |
| 缺失迁移 fail-closed | 旧库无 `disabled` 列时 dry-run / apply 均退出码 2 并提示迁移 | `user-maintenance.spec.ts` 缺列用例 |
| 幂等与隔离 | 重复禁用 / 启用 / 撤销会话幂等；启用已启用不踢在线会话；其他用户会话不变 | `user-maintenance.spec.ts` 多用例断言 |
| 任务 / 附件不变 | 变更前后 `tasks` / `attachments` 计数一致 | `user-maintenance.spec.ts` `tableCounts` 断言 |
| 敏感字段不泄露 | 新旧日志 / JSON 不含密码哈希 / token / verification / 任务 / 附件哨兵 | `user-maintenance.spec.ts` 哨兵断言 |
| 依赖与网络 | 无新增依赖；无网络 / 外部调用；未读取真实数据 | `package.json` diff；源码扫描 |
| 质量门与文档同步 | `pnpm check`；文档 / 规划 / 审计摘要门禁；独立 Review Gate + security-guardian | 见 §4 与 §6 |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `server/utils/auth-config.ts` 禁用拦截 | 禁用用户不能创建会话；客户端不能自改 disabled | `additionalFields.disabled` `input:false`；`session.create.before` 查询用户禁用状态并抛 FORBIDDEN/USER_DISABLED | `auth-disabled.spec.ts` 用例 2；集成层登录失败 | 保持；后续 K1.3 重置密码不得绕过 `disabled` 状态 | verified |
| `server/services/users/maintenance.ts` 写入原子性 | 禁用状态与会话删除同事务；失败无半成品 | `transaction.immediate()` 内 update + delete；触发器失败回滚；目标不存在无写入 | `user-maintenance.spec.ts` 失败回滚与缺列用例 | 保持；K1.3 重置密码复用同一事务模式 | verified |
| `server/utils/session.ts` 纵深防御 | 禁用用户的残留会话不能访问受保护 API；禁用值解析统一 | `requireUser` 使用共享 `isDisabledFlag` 并 401；集成层构造残留 session 断言业务 API 401；禁用 / 撤销会话删除全部 session | 代码审阅 + 集成层用例 3 + `isDisabledFlag` 单测 | 保持；`/api/auth/get-session` 仍依赖 better-auth 会话删除与 `session.create.after` | fixed / verified |
| `server/utils/auth-config.ts` 登录 / 禁用并发窗口 | 禁用提交后不得留下可用会话 | `session.create.before` 拦截 + `session.create.after` 复查并删除命中会话、抛 FORBIDDEN；业务 API 另有 `requireUser` 401 兜底 | 代码审阅；隔离探针确认残留 session 下 `getSession` 返回 `disabled:true` 且业务 API 401（集成用例 3） | 保持；`session.create.after` 删除失败极端路径仍记残余（§5） | fixed / verified（残余已登记） |
| `scripts/user-maintenance.ts` / `docs/guides/user-maintenance.md` 文档一致性 | 指南描述与实现一致（不修改任务 / 附件、仅更新 disabled / updatedAt 与删除 session） | 指南 §1 已修正；CLI/服务事务内复核确认值；计划进度在 Pass 前保持 1 / 6 进行中 | 文档核对；Review Gate 第 2 轮复核 | 保持；Pass 并提交后再回填进度 | fixed / verified |
| `scripts/user-maintenance.ts` 只读 / 确认边界 | 变更默认 dry-run；只读命令不接受变更参数；确认不回显 | `disable` / `enable` / `revoke-sessions` 默认 dry-run；`--apply` 需匹配 `--confirm`；只读拒绝 `--apply` / `--confirm` | CLI 单测 dry-run / 确认分支 / 既有只读拒绝测试 | 保持；K1.3 删除 / 重置命令沿用 | verified |
| 任务 / 附件数据不变性 | 账号状态操作不得修改任务 / 附件 / 其他用户数据 | 仅更新 `user` 与删除目标 `session`；测试断言 `tasks` / `attachments` 计数与 `u-2` 会话不变 | `user-maintenance.spec.ts` `tableCounts` / `readSessionOwners` 断言；集成层任务回读 | 保持；物理清理不在本切片范围 | verified |
| 文档 / 规划同步 | CLI 命令、迁移前提、安全边界、M10 进度与旧审计摘要一致 | 指南 §1–§5、架构 §5.1、部署 §1.4.1 已同步；M10.1.2 已完成（Review Gate Pass），阶段进度与 roadmap 回填 2 / 6（提交 297ccd4 / 8f029da / d8bf55d） | `pnpm plan:check` / `docs:links:check` / `audit:docs:check`；独立审查 | 保持；K1.3 完成后继续同步 | verified |

## 4. 关键实测值

- 定向单元测试：`pnpm exec vitest run tests/unit/scripts/user-maintenance.spec.ts tests/unit/auth/auth-disabled.spec.ts` → 2 文件 / 20 测试通过。
- 集成层定向：`pnpm build` 后 `pnpm exec vitest run --config vitest.integration.config.ts tests/integration/user-maintenance-auth.spec.ts` → 1 文件 / 3 测试通过（含残留 session 禁用用户 401 用例）。
- 全量质量门：`pnpm check` 通过（105 文件 / 637 单测、integration 3 文件 / 12 测试；含新增 audit-docs 进度对账单测；build / smoke / lint / css / md / typecheck / plan / docs / audit / ai 全绿；日志 `/tmp/opencode/m10-k12-check-r3.log`，证据 `artifacts/security/2026-12-26-user-maintenance-disable/controls.txt`）。
- 规划 / 文档门禁：`pnpm plan:check`、`pnpm docs:links:check`、`pnpm audit:docs:check`、`pnpm lint:md:check` 通过。
- 源码扫描：无 `fetch` / 网络请求 / 读取真实数据；`package.json` 仅新增 `user:disable` / `user:enable` / `user:revoke-sessions` 脚本，无新增依赖。
- 独立审查：`security-guardian` 第 1 / 2 轮均 Pass（0 blocker；F1 / F3 / F4 / F5 关闭，F2 文档残留已修复并登记残余）；`code-reviewer` 逐轮审查记录见 §6（RG-B1 / RG-B2 / RG-B3 修复后复审）。

## 5. 未覆盖边界与残余风险

- **重置密码 / 删除 / 匿名化 / 物理清理未实现**：由 M10.1.3 独立实现、审计与 Review Gate；K1.3 必须继续遵守默认不物理删除任务 / 附件、显式确认与备份回滚约束。
- **不自动备份**：CLI 变更前需人工执行 `pnpm db:backup`；误操作回滚依赖变更前备份或 `user:enable`；CLI 不自动创建备份集。
- **并发窗口与 TOCTOU 残余**：写事务使用 `BEGIN IMMEDIATE` 与 `busy_timeout=5000`；高并发写入 / 多进程竞争时可能返回 SQLite busy 错误（退出码 2，事务回滚）；未做并发压测。登录 `session.create.before` 与禁用事务之间的毫秒级窗口已由 `session.create.after` 复查 / 删除 + `requireUser` 401 兜底；若 `session.create.after` 删除失败或未来新增不经过 `requireUser` 的认证入口，残留会话在过期或再次 disable / revoke 前仍可能被 `/api/auth/get-session` 读取，需在启用 cookie cache / 新增认证端点 / K1.3 前复核。
- **CLI 快照读与写连接时差**：变更命令先只读解析目标与确认匹配，再在写事务内按目标 ID 复核并重新校验确认值；极端情况下目标状态在两次读取间变化时以事务内结果为准，dry-run 计数可能略有偏差（本地单实例风险低）。
- **残留会话与缓存**：better-auth 会话直接从数据库读取，删除 `session` 后即失效；若未来启用 cookie cache / 二级存储，需要同步清理 / 版本化缓存。当前配置未启用 cookie cache。
- **`/api/auth/get-session` 行为**：禁用前未撤销的会话若被直接保留理论上仍可被 better-auth 读取；当前禁用事务会删除全部会话，且 `requireUser` 额外 401 兜底；不承诺外部直接查询 `/api/auth/get-session` 的禁用提示文案。
- **未读取真实环境**：未读取真实数据库 / 任务 / 邮件 / token；跨平台（Windows）与 SQLite 不同版本的 WAL / busy 行为以合成 fixture 与 Linux 测试为准。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-26-user-maintenance-disable/`（`tests.txt`、`controls.txt`、`help.txt`、`security-review.md`）。
- 代码：`server/utils/auth-config.ts`、`server/utils/auth.ts`、`server/utils/session.ts`、`server/services/users/maintenance.ts`、`scripts/user-maintenance.ts`、`shared/api-errors.ts`、`package.json`。
- 测试：`tests/unit/scripts/user-maintenance.spec.ts`、`tests/unit/auth/auth-disabled.spec.ts`、`tests/integration/user-maintenance-auth.spec.ts`。
- 文档：`docs/guides/user-maintenance.md`、`docs/guides/deployment.md` §1.4.1、`docs/design/02-architecture.md` §5.1、`docs/plan/todo.md` M10.1.2、`docs/plan/roadmap.md`。
- 审查记录：`artifacts/review-gate/2026-12-26-m10-k1-2.md`（gitignored，独立 code-reviewer 写入）；`artifacts/security/2026-12-26-user-maintenance-disable/security-review.md`（gitignored，独立 security-guardian 写入）。
