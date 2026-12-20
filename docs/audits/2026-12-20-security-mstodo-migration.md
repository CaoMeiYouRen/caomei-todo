# M8 Microsoft To Do 迁入安全摘要

> 日期：2026-12-20 │ 范围：M8 C1 本地转换 CLI、Graph 只读客户端骨架、导入包 / import-map、文档与测试
> 审计依据：[审计规范 §3](../standards/audit.md)；项目等级 `normal` / `externalExposure=public`；本轮未使用真实凭据或外部账号。

## 1. 结论

- 结论：**Pass（仅限本地实现面与只读客户端骨架）**。
- audit-depth：`standard`。范围包含外部 Graph HTTP 只读请求骨架、临时 token 处理、原始导出 / 导入文件路径、HTML 备注净化与 import-map 输入校验；未连接真实 Microsoft Graph，未写入数据库。
- 代码推送后 CodeQL 复扫确认早期 #2 / #4 已 fixed，迁移代码触发的 #5–#8 经 `1238cea` 修复后在 run `50587345551` 复扫 fixed（2026-12-20）；当前 Code Scanning open 0。
- 真实账号授权、Graph API 权限与 10 条样本核对仍属 M8.2.7 外部阻塞，不由本摘要覆盖。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 | 证据 |
| --- | --- | --- | --- |
| 凭据 / token | `MSTODO_ACCESS_TOKEN` 仅从环境变量读入内存；不写文件、不打印、不进入 raw / manifest / warnings；未实现 OAuth 秘密存储 | Pass | `scripts/migrate-mstodo.ts`、`shared/migration/microsoft-todo-graph.ts`、`docs/guides/microsoft-todo-migration.md` §2 |
| 外部请求 | 仅 `https://graph.microsoft.com/v1.0` 默认基址；`Authorization: Bearer`；只读 GET；429 / 503 有上限重试；`@odata.nextLink` 同源校验，拒绝跨源地址 | Pass | `shared/migration/microsoft-todo-graph.ts`、`tests/unit/migration/microsoft-todo.spec.ts` |
| 输入 / 文件路径 | raw 文件与 Graph `listId` / `taskId` 用 `encodeURIComponent` 作为文件段；不跟随用户任意路径越界读取 `lists.json` 之外的文件；输出固定在 `--out` 下 | Pass | `scripts/migrate-mstodo.ts` `readRawBundle` / `writeRawBundle` |
| 原始数据与 Git | 原始导出目录 `migration/` 已锚定为根目录忽略（`/migration/`）；不把 token / 原始任务正文写进 Git | Pass | `.gitignore`、`docs/guides/microsoft-todo-migration.md` §2；发现 `.gitignore` 原 `migration/` 会误忽略同名源码目录，本轮已改为 `/migration/` |
| HTML 备注 | `graphBodyToText` 使用逐字符扫描器移除 `<script>` / `<style>`、注释与标签；等长 ASCII 小写比较、标签空白含 `\f`、关闭标签边界校验；解码命名 / 数字实体；非法 Unicode 码点保留原文而不抛异常；超长备注截断并告警 | Pass | `shared/migration/microsoft-todo.ts`、`tests/unit/migration/microsoft-todo.spec.ts`、`1238cea`、CodeQL run `50587345551` |
| import-map / 数据完整性 | 校验 `version=1`、`source=microsoft-todo` 与字符串映射字段；拒绝损坏 map；重复 task/step 源键跳过并告警；不静默生成错误 RRULE | Pass | `normalizeImportMap`、`convertMicrosoftTodo`、单元测试 |
| 持久化 / 权限边界 | CLI 不直接写数据库、不调用应用鉴权接口、不修改 Graph；输出文件仅本地 `--out`；提醒 / 导入包不自动应用 | Pass | `scripts/migrate-mstodo.ts`、`docs/guides/microsoft-todo-migration.md` §1 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `.gitignore:32` | 只忽略根目录 `migration/` 原始导出，不误忽略源码目录 | 原规则 `migration/` 同时忽略 `shared/migration/` 与 `tests/unit/migration/` | `git check-ignore -v shared/migration/...` | 改为 `/migration/`，确认源码与测试纳入版本控制 | fixed / verified |
| F2 | `shared/migration/microsoft-todo-graph.ts` | 只读请求、同源限制、重试有上限，不泄露 token | 初始实现同源校验与重试通过单测；token 不落盘 / 不打印 | `tests/unit/migration/microsoft-todo.spec.ts`（分页 / 429 / 503 / 同源 / 缺 token） | 保持当前实现；真实 Graph 联调仍需用户授权后复核 | verified（本地） |
| F3 | `shared/migration/microsoft-todo.ts` | HTML 实体非法码点不能导致整次转换异常；源数据字段不可静默丢失 | 初版 `String.fromCodePoint` 对越界数字抛 `RangeError`，已加范围校验；不可得项 / 重复项 / 截断均有警告 | `graphBodyToText` 测试、`convertMicrosoftTodo` 测试 | 增加码点校验与负向测试；警告清单保持可审计 | fixed / verified |
| F4 | `shared/migration/microsoft-todo-recurrence.ts` | 无效日期（含偏移 / 无偏移 dateTime）/ interval 不猜测；多星期 relative 才告警 | 初版日期静默进位、interval 回退 1、weekly 多星期误报 relative 警告、graphDateTimeToIso 也静默进位；已统一严格日历 / 时间 / 偏移校验并返回 null + 告警 | `tests/unit/migration/microsoft-todo-recurrence.spec.ts`（非法日期 / 时间 / DST / interval、weekly 无告警）、`tests/unit/migration/microsoft-todo.spec.ts`（invalid_date 映射警告） | 严格 calendar / clock / offset 校验、interval 必填校验、警告落入 relative 分支 | fixed / verified |
| F5 | `shared/migration/microsoft-todo.ts` | HTML 清理不触发 CodeQL `js/bad-tag-filter` / `js/incomplete-multi-character-sanitization`，且不能因 Unicode 大小写或标签空白绕过 | 初版正则清理在推送后触发 Code Scanning #5–#8；改为逐字符扫描器并修复 Unicode `İ` 索引错位、`\f` 标签空白、`</scriptx>` 假关闭标签；独立 Review Gate 第 4 轮 Reject → 第 5 轮 Pass | `1238cea`、`tests/unit/migration/microsoft-todo.spec.ts`、CodeQL run `50587345551`（#5–#8 fixed） | 保持无 HTML 清理正则；若未来以 HTML 渲染备注需重新做 XSS 专项审计 | fixed / verified |

## 4. 关键实测值

- `pnpm check` 通过：Vitest 94 文件 / 541 测试、Nuxt + MCP build、smoke、integration 9 测试；迁移 / plan-progress / mcp api 定向测试 5 文件 / 41 项通过。
- `1238cea` 修复后：`tests/unit/migration` 17 测试通过，独立复审复跑 `tests/unit/migration` + `tests/unit/scripts/migrate-mstodo.spec.ts` 3 文件 / 21 测试通过；lint / typecheck / lint:md / plan / audit:docs / docs:links 门禁通过；CI `Test` run `50587346090`、`E2E` run `50587346109`、`CodeQL` run `50587345551` 成功。
- `MSTODO_ACCESS_TOKEN` 仅 `--from-graph` 分支读取且不写出；`--dry-run` 不创建输出目录 / 文件（单测断言）。
- Graph 客户端 mock 测试覆盖：分页 `@odata.nextLink`、429 / 503 重试、附件元数据读取、ChecklistItems 拉取、跨源 nextLink 拒绝与缺少 token 报错。
- 映射测试覆盖：状态 / 重要度 / 日期时区 / HTML 备注 / 提醒 / recurrence / 限制警告 / 重复源键 / 幂等 map / update 检测。

## 5. 未覆盖边界与残余风险

- 未使用真实 Microsoft 账号 / Entra 应用 / access token 联调，未验证真实 Graph 返回的 Windows 时区名全集、分页限流与账户策略；M8.2.7 需补测。
- 未下载附件内容；仍可能遇到大附件、权限不足或内容类型差异，后续附件条目需单独审计。
- 本地 `--raw` 输入视为运维者本机可信文件；未做签名 / 来源认证；`import-map` 损坏会被拒绝但未做加密完整性校验。
- 未实现 OAuth 登录 / token 刷新，因此真实授权由用户宿主 / 外部工具临时提供 token；本 CLI 不保存 refresh token。
- 未验证提醒 / 导入包实际写入数据库；本轮不产生数据库写权限面。

## 6. 证据路径

- 代码：`shared/migration/microsoft-todo.ts`、`shared/migration/microsoft-todo-recurrence.ts`、`shared/migration/microsoft-todo-graph.ts`、`scripts/migrate-mstodo.ts`、`.gitignore`。
- 测试：`tests/unit/migration/*.spec.ts`、`tests/unit/scripts/migrate-mstodo.spec.ts`、`tests/unit/mcp/api.spec.ts`、`tests/unit/scripts/plan-progress.spec.ts`。
- 文档：`docs/guides/microsoft-todo-migration.md`、`docs/audits/2026-12-20-m8-progress.md`。
- 提交与外部证据：`1238cea`、CodeQL run `50587345551`、Code Scanning #2 / #4 / #5–#8（当前 open 0）。
- Review Gate：`artifacts/review-gate/2026-12-20-m8-execution.md`（gitignored，初始第 1–3 轮与 CodeQL 修复第 4–5 轮）。
