# 列表共享安全专项审计（成员与邀请码）

> 日期：2026-12-08 │ 范围：`server/services/lists/{permissions,invites}.ts`、`server/database/migrations/create-list-sharing-schema.ts`、`server/database/entities/list-sharing.ts`
> 项目等级：`normal` / `externalExposure=public`（见 [审计规范](../standards/audit.md)）；本记录为鉴权与数据写入改动的专项审计，不替代 Review Gate。

## 1. 结论

- 结论：**Pass**（服务层；无 blocker，2 项已修复，其余为带复查条件的 deferred / 接受风险）。
- 范围边界：仅服务层与迁移，无 HTTP route / UI；全 API 权限过滤仍由后续条目完成。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（鉴权 / 权限服务与数据模型；无外部入口，未做多实例与多库实测）。
- 判定依据：只新增服务层函数与迁移，未改登录、会话、MCP 与外部调用；权限入口尚未接入 HTTP。

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 授权 | owner 才能创建 / 列出 / 撤销邀请；editor / viewer 写入 403，非成员 404 | `tests/unit/lists/permissions.spec.ts`「非 owner 不能创建或撤销邀请」 |
| 角色解析 | owner 只由 `lists.owner_id` 判定；成员行 `role='owner'` 不授予权限；非法值 fail-closed | 「伪造的 owner 成员行不能提权」 |
| 提权防护 | 共享成员写入只接受 editor / viewer；owner 行由 `addListOwnerMember` 单独写入 | 「共享成员写入函数拒绝 owner 角色」 |
| 凭据存储 | 邀请码 72 位随机熵；库内只存 SHA-256；明文只在创建返回值出现一次 | `hashInviteCode`；用例断言 `code_hash ≠ code` |
| 一次性 | 条件 `UPDATE ... WHERE used_at IS NULL RETURNING id` 原子占用；重复与并发兑换只成功一次 | 「兑换后不能重复使用」「并发兑换同一邀请码只成功一次」 |
| 输入处理 | 全部 SQL 参数化；角色与有效期由共享 Zod schema 校验 | `shared/validation/lists.ts` |
| 日志与审计 | 审计只含 listId / role / expiresAt，不含邀请码；审计写入失败不阻断业务 | `safeRecord` 调用点 |
| 软删除 | 被移除成员解析为 null；重新加入复用原行 | 「软删除成员后失效」 |
| 信息泄露 | 列表不存在 / 已删除 / 非成员统一 404 | `assertListRole`；列表删除用例 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `server/services/lists/permissions.ts` | owner 只能由 `lists.owner_id` 授予 | 初版把成员行 `role='owner'` 解析为 owner，可伪造提权 | 修复前：Review Gate 第 1 轮实测伪造成员行返回 owner；修复后：`tests/unit/lists/permissions.spec.ts`「伪造的 owner 成员行不能提权」通过 | 成员行 owner 返回 null；写入收窄为 editor / viewer | fixed（verified） |
| F2 | `server/services/lists/invites.ts` 兑换 | 并发兑换返回结构化 400 且只成功一次 | 初版事务嵌套返回 500 | 修复前：Review Gate 第 1 轮并发实验返回 500；修复后：「并发兑换同一邀请码只成功一次」断言 1 fulfilled / 1 `statusCode: 400` | 去掉事务，条件 UPDATE 占用后写成员，失败补偿释放 | fixed（verified） |
| F3 | `server/services/lists/invites.ts` 审计写入 | 审计失败不影响邀请创建 / 兑换结果 | 初版审计抛错会变成 500，且明文码无法再次获取 | 改用 `safeRecord`（`server/services/ai/audit.ts` 导出）；尚无失败注入用例 | 审计 best-effort | fixed（未验证降级路径） |
| F4 | 邀请兑换入口 | 兑换接口有限流与未使用邀请数量上限 | M5.1.3 已接限流（同用户 + IP 每分钟 10 次）与未使用邀请上限 | `tests/e2e-sharing/sharing.spec.ts` 连续试错触发 429 且不消耗邀请码 | — | fixed（verified 2026-12-09） |
| F5 | `server/services/lists/invites.ts` 邀请列表 | 邀请列表有分页与过期清理策略 | 已加 `limit` / `offset` 分页与 30 天过期清理（`purgeListInvites` 由提醒 tick 调用） | `listListInvites`、`purgeListInvites` | — | fixed（verified 2026-12-09） |
| F6 | `shared/types/lists.ts` 邀请 DTO | owner 能从 UI 知道谁通过邀请加入 | DTO 不含 `usedBy`；成员列表展示已加入成员，满足需求 | `ListInviteDto` | 以成员列表为唯一展示来源 | 接受风险（2026-12-09 复核） |
| F7 | 邀请错误响应 | 结构化稳定错误码（如 `invite_used` / `invite_expired`） | 已统一 `data.code`：`invite_invalid` / `invite_not_found` 等 | `server/services/lists/invites.ts:42-52` | — | fixed（verified 2026-12-09） |
| F8 | `permissions.ts#upsertMember` | 同一用户并发兑换两个不同邀请码时不返回 500 | 已改为 INSERT 失败后重试 UPDATE，仍无成员行才抛原错误 | `server/services/lists/permissions.ts:145-163` | — | fixed（verified 2026-12-09：同一用户并发兑换两个不同邀请码用例） |
| F9 | `server/services/lists/index.ts#createList` | 列表行与 owner 成员行原子写入 | 两行分两次写，极端失败会留无成员行的列表 | 无复现；`ensureDefaultList` 仍在事务内 | M5.1.2 可见性过滤必须同时接受 `lists.owner_id` 与成员行，避免漏列表 | 接受风险（复查条件：M5.1.2） |

### M5.1.2 复查（2026-12-08）

| 编号 | 结论 | 证据 |
| --- | --- | --- |
| F8 并发 upsert | 已闭环 | `addListMember` 改为先 UPDATE，未命中再 INSERT，唯一键冲突时重试 UPDATE；`tests/unit/lists/sharing-access.spec.ts` 并发兑换用例通过 |
| F9 可见性同时接受 owner 与成员 | 已闭环 | `server/services/lists/access.ts#visibleListSql` 同时接受 `lists.owner_id` 与未移除成员；权限矩阵用例覆盖 |

## 4. 关键实测值

- `pnpm check`（含 `audit:docs:check`）→ EXIT=0：48 个测试文件 / 283 个测试通过，lint / stylelint / lint-md / typecheck / build 全绿。
- `pnpm vitest run tests/unit/lists tests/unit/database/migrations.spec.ts` → 3 文件 / 26 测试通过。
- 并发兑换：`Promise.allSettled` 双用户同一邀请码 → 1 fulfilled、1 rejected（`statusCode: 400`），`used_at` 只写一人。
- 哈希：`list_invites.code_hash` 等于 `SHA-256(code)` 且不等于明文。
- 伪造 owner：非 owner 写入 `role='owner'` 成员行后 `resolveListRole` 返回 null，`assertListRole` 返回 404。

## 5. 未覆盖边界与残余风险

- 无 HTTP route / UI，V3 不可达；越权 403/404、撤销后兑换、并发兑换的端到端验证留到 M5.1.2 / M5.1.3。
- 未跑 Postgres / MySQL 矩阵；`RETURNING`、`CREATE INDEX IF NOT EXISTS`、TEXT 主键需二期实测。
- 未验证多实例 / Redis；并发结论只覆盖单实例 SQLite。
- 未做真实限流与邀请枚举压力测试（无入口）。

## 6. 证据路径

- 原始命令输出：`artifacts/security/2026-12-08-list-sharing/check.log`（gitignored）。
- 单测：[tests/unit/lists/permissions.spec.ts](../../tests/unit/lists/permissions.spec.ts)、[tests/unit/database/migrations.spec.ts](../../tests/unit/database/migrations.spec.ts)。
- 实现：[permissions.ts](../../server/services/lists/permissions.ts)、[invites.ts](../../server/services/lists/invites.ts)、[create-list-sharing-schema.ts](../../server/database/migrations/create-list-sharing-schema.ts)。
