# M8.2.7 Microsoft To Do 设备码授权安全摘要

> 日期：2026-12-22 │ 范围：M8 C1 `migrate:mstodo` 设备码授权、token 生命周期、Graph 只读夹具测试与文档
> 审计依据：[审计规范 §3](../standards/audit.md)；项目等级 `normal` / `externalExposure=public`；本地测试均使用 mock HTTP，未使用真实 token。

## 1. 结论

- 结论：**Pass（仅限本地实现面与设备码协议处理；真实账号联调待用户在浏览器完成授权）**。
- audit-depth：`standard`。范围包含设备码申请与轮询、公共客户端无 client secret 配置、scope 最小化、token 仅内存、日志 / 错误脱敏、租户与登录地址校验、Graph 只读导出字段与 CLI 向后兼容；不包含真实 Microsoft 账号授权与真实数据样本。
- 真实设备码登录、真实 Graph 导出、10 条重复规则与 10 条提醒样本核对仍属 M8.2.7 待验收事项，不由本摘要替代。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 | 证据 |
| --- | --- | --- | --- |
| 凭据最小化 | `client_id` 仅从 `MSTODO_CLIENT_ID` / `--client-id` 读取，不硬编码、不提交；tenant 默认 `common` 并限制为 `common` / `consumers` / `organizations` / 目录 GUID；scope 仅允许 `Tasks.Read`（可选 `offline_access`），默认只请求 `Tasks.Read`；不创建 / 读取 client secret | Pass | `shared/migration/microsoft-todo-auth.ts`、`scripts/migrate-mstodo.ts`、`tests/unit/migration/microsoft-todo-auth.spec.ts` |
| token / 设备码生命周期 | `device_code` 仅用于进程内轮询；`access_token` 仅返回内存并立即传给 Graph 客户端，随后清空局部变量；默认不请求 `offline_access`，不保存 refresh token；不写入 `.env`、数据库、仓库、raw / manifest / warnings / import-map | Pass | `microsoft-todo-auth.ts`、`scripts/migrate-mstodo.ts`、`tests/unit/scripts/migrate-mstodo.spec.ts`（扫描输出文件与日志断言不含 token / device_code） |
| 日志与错误脱敏 | 终端只输出验证 URL、`user_code` 与状态提示（不直接回显服务端 message）；不打印 device_code / access_token；令牌端点未知错误只输出安全校验过的 `error` code 与 HTTP 状态，不输出 `error_description` / 响应正文；网络错误使用通用提示 | Pass | `microsoft-todo-auth.ts`、`tests/unit/migration/microsoft-todo-auth.spec.ts` |
| 设备码轮询协议 | 遵守 `interval`，处理 `authorization_pending`、`slow_down`（间隔 +5 秒）、`expired_token`、`authorization_declined`、`bad_verification_code`、本地有效期截止；设备码响应字段与验证 URL 校验 | Pass | `pollMicrosoftDeviceCodeToken`、设备码单测 |
| 外部请求与只读边界 | 登录端点固定 HTTPS 基址（测试可注入 `baseUrl`），只 POST 表单到 devicecode / token；Graph 仅 GET 只读，保留 429 / 503 重试与 `@odata.nextLink` 同源校验；不访问真实网络（单测） | Pass | `microsoft-todo-graph.ts`、`microsoft-todo-auth.ts`、Graph / 鉴权单测 |
| 向后兼容与输入 | 保留 `MSTODO_ACCESS_TOKEN` 路径；`--device-code` 可强制设备码；手动传入 client_id 与 tenant 校验；`--raw` 模式不触发登录；`--dry-run` 不写文件 | Pass | `scripts/migrate-mstodo.ts`、`tests/unit/scripts/migrate-mstodo.spec.ts` |
| 文档同步 | 迁移指南说明应用注册前置条件、环境变量 / 参数、设备码流程、安全边界与未验收范围 | Pass | `docs/guides/microsoft-todo-migration.md` §1 / §2 / §4 / §9 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `shared/migration/microsoft-todo-auth.ts` | 公共客户端设备码流程无 secret、scope 最小、token 不落盘不打印 | 设备码与 token 仅在内存流转，scope 默认 `Tasks.Read`，错误仅返回安全错误码；mock 单测覆盖 pending / slow_down / expired / declined / bad code / 超时与非法参数 | `tests/unit/migration/microsoft-todo-auth.spec.ts` | 保持；真实账号联调时复核实际 scope 同意界面仅 Tasks.Read | verified（本地 mock） |
| F2 | `scripts/migrate-mstodo.ts` | 保留临时 token 路径，设备码输出不泄露 token / device_code | 默认 `MSTODO_ACCESS_TOKEN` 优先，`--device-code` 可强制设备码；设备码提示仅打印 URL / user_code 与状态；写入文件与日志断言不含 token 与 device_code | `tests/unit/scripts/migrate-mstodo.spec.ts` | 保持；真实导出后检查 raw / manifest 无凭据字段 | verified（本地 mock） |
| F3 | `shared/migration/microsoft-todo-graph.ts` | 真实导出所需分页 / 步骤 / 重复规则 / 提醒字段保留并可用 | 已用 mock 分页夹具验证清单、任务、checklistItems 多页与 recurrence / reminderDateTime 保留及转换 | `tests/unit/migration/microsoft-todo.spec.ts` | 真实账号联调时核验 Graph 实际分页与字段返回 | verified（本地 mock） |

## 4. 关键实测值

- `pnpm check` 全量通过：Vitest 96 文件 / 553 测试、Nuxt + MCP build、`test:smoke`、integration 2 文件 / 9 测试；ai / audit / docs / deploy / i18n / api-errors / plan / lint / css / md / typecheck 全门禁通过；设备码定向回归 4 文件 / 29 测试通过。
- 设备码单测实测覆盖：`authorization_pending` → `slow_down`（间隔由 5 秒增至 10 秒）→ 成功；本地期限截止时在发起 token 请求前返回过期；单次 HTTP 请求超时中止并返回通用超时提示；响应正文中的 `error_description` 不出现在抛出的错误信息中；非法 scope `Tasks.Read Tasks.ReadWrite`、非法 tenant、非 HTTPS base URL / 验证地址与 user_code 控制字符均被拒绝。
- CLI 实测（mock HTTP）：设备码流程只访问 devicecode / token / Graph 端点，日志与所有写出文件均不含 `device_code` 与 `access_token`；`--raw` 不访问网络；`--device-code` 可覆盖已有 `MSTODO_ACCESS_TOKEN` 并使用 `--tenant consumers` 路径；`--dry-run` 不创建输出目录。
- 真实账号联调：未执行（需要用户在浏览器完成设备码登录）；不得以 mock 测试替代 M8.2.7 真实样本验收。

## 5. 未覆盖边界与残余风险

- **未完成真实账号授权**：设备码流程尚需用户在浏览器登录并同意 `Tasks.Read`；未执行真实 Graph 导出、真实清单 / 任务 / 步骤 / 附件计数核对、10 条重复规则与 10 条提醒样本抽查，M8.2.7 尚未验收。
- 未验证真实 Graph 在个人账号下的分页大小、429 / 503 实际行为、Windows 时区名全集与附件元数据字段差异。
- 测试仅使用 mock HTTP，未验证 Microsoft 登录端点在当前网络环境下的可达性与真实设备码有效期 / 二次登录提示；CLI 不提供自动重放或持久化 refresh token。
- 真实导出目录与本地 shell 历史属于运维者本机环境，需按文档清理与保密；本摘要不覆盖终端历史或宿主文件系统权限。

## 6. 证据路径

- 代码：`shared/migration/microsoft-todo-auth.ts`、`shared/migration/microsoft-todo-graph.ts`、`scripts/migrate-mstodo.ts`。
- 测试：`tests/unit/migration/microsoft-todo-auth.spec.ts`、`tests/unit/migration/microsoft-todo.spec.ts`、`tests/unit/scripts/migrate-mstodo.spec.ts`。
- 文档：`docs/guides/microsoft-todo-migration.md`、`docs/plan/todo.md`。
- 独立 Review Gate：第 1 轮 Pass（warning 修复后第 2 轮范围冻结复审 Pass，audit-depth deep）；记录见 `artifacts/review-gate/2026-12-22-mstodo-device-code.md`（gitignored）。
