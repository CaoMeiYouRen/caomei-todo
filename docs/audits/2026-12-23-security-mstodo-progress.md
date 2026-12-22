# M8.2.7 Microsoft To Do 迁移进度、容错与失败保护安全摘要

> 日期：2026-12-23 │ 范围：`migrate:mstodo` 进度输出、Graph 请求超时与有界重试、失败保护、token 内存语义与隐私边界
> 审计依据：[审计规范 §3](../standards/audit.md)；项目等级 `normal` / `externalExposure=public`；本地测试均使用 mock HTTP，未读取真实任务内容或真实 token。

## 1. 结论

- 结论：**Pass（本地实现、mock 单测与真实命令行首次导出后的体验修复）**。
- audit-depth：`standard`。覆盖进度输出（TTY / 非 TTY）、Graph 超时/重试/退避/错误分类、错误信息脱敏、access token 仅内存不落盘、失败不覆盖已有输出、`migration/` gitignore 与隐私日志边界。
- 真实导出成功体会已由用户 2026-12-23 实测（仅记录计数：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0）；10 条重复规则与 10 条提醒样本核对仍待完成，M8.2.7 保持未验收。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 | 证据 |
| --- | --- | --- | --- |
| 进度输出 | TTY 状态行覆盖刷新、阶段切换 / 重试保留行、设备码提示前断行；非 TTY 按固定间隔输出纯文本行；心跳刷新耗时；多页累计计数 | Pass | `shared/migration/microsoft-todo-progress.ts`、`tests/unit/migration/microsoft-todo-progress.spec.ts`、多页进度断言 |
| 请求超时与重试 | 单次请求 30 秒超时（含响应体读取）；仅网络错误 / 超时 / 429 / 5xx 有限重试；尊重 `Retry-After`（秒 / HTTP 日期）与指数退避、60 秒封顶；401 / 403 / 400 不重试 | Pass | `shared/migration/microsoft-todo-graph.ts`、`tests/unit/migration/microsoft-todo.spec.ts` |
| 失败输出与脱敏 | 失败输出阶段、错误类型、是否可重试 / 重试次数、已获取进度、下一步；不输出 token、`error_description` 或任务内容 | Pass | `scripts/migrate-mstodo.ts` `printFailure`、CLI 失败用例 |
| 授权与重置语义 | 同进程重试不重新设备码授权；进程失败后 token 销毁，重跑重新授权；无本地 token 文件需清理；文档明确说明 | Pass | `scripts/migrate-mstodo.ts`、`docs/guides/microsoft-todo-migration.md` §4.2、同进程重试 / 401 失败用例 |
| 失败保护 | 所有输出先写暂存目录，全部成功后按条目替换；提交阶段任一步失败都能回滚；回滚恢复失败时保留备份并提示路径；拒绝 `--import-map` 与受管输出冲突；`--raw` 不破坏已有 `raw/` | Pass | `writeMigrationOutputs`、`tests/unit/scripts/migrate-mstodo.spec.ts` 暂存失败 / 提交阶段失败 / 回滚失败保留备份 / 路径冲突用例 |
| 隐私与 Git 边界 | 进度 / 日志只输出计数、阶段、错误元信息；`/migration/` 已被 `.gitignore` 忽略；未读取 / 提交真实任务内容或 token | Pass | `.gitignore:32`、`git check-ignore -v migration/mstodo`、TTY / 非 TTY 隐私断言 |
| 文档同步 | 迁移指南升级 v0.3，补进度示例、超时重试、失败语义、重试 / 重置说明与不支持断点续传 | Pass | `docs/guides/microsoft-todo-migration.md` §4.1–§4.2 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `shared/migration/microsoft-todo-graph.ts` | 长时间拉取无输出导致误判卡死；请求无超时 / 仅 429/503 重试 | 已增加阶段进度回调、单次请求超时（含响应体读取）、网络 / 超时 / 429 / 5xx 指数退避与 `Retry-After`（秒 / HTTP 日期、封顶 60s），401 / 403 / 400 直接清晰失败；多页进度计数累计 | Graph 单测：超时重试、响应体超时、429 Retry-After 秒 / HTTP 日期 / 上限、5xx 退避、网络有界重试、401/403/400 不重试、多页进度累计 | 保持；真实网络慢 / 策略差异由用户后续实测反馈 | verified（本地 mock） |
| F2 | `scripts/migrate-mstodo.ts` | 失败时输出可操作元信息且不覆盖已有 `migration/mstodo` 输出 | 失败输出阶段 / 错误类型 / 可重试 / 进度 / 下一步；暂存写入 + 原子替换；提交阶段失败可回滚，回滚恢复失败时保留备份并提示路径；拒绝 `--import-map` 与受管输出冲突 | CLI 401 失败、503 重试耗尽、暂存写入失败、提交阶段失败回滚、回滚失败保留备份、`--import-map` 冲突测试 | 保持；不支持断点续传已在输出与文档明确 | verified（本地 mock） |
| F3 | `scripts/migrate-mstodo.ts`、`shared/migration/microsoft-todo-progress.ts` | 进度 / 日志不得输出任务标题或内容与 token | 进度与错误只输出阶段、计数、耗时与安全错误元信息；token 仅进程内存 | TTY / 非 TTY 用例断言日志不含任务标题、步骤文本、token；`git check-ignore -v migration/mstodo` 确认输出被忽略 | 保持；后续如新增日志字段需继续遵守计数白名单 | verified（本地 mock） |

## 4. 关键实测值

- 定向测试：`pnpm exec vitest run tests/unit/migration tests/unit/scripts/migrate-mstodo.spec.ts` 通过（5 文件 / 45 测试；含进度、多页累计、超时重试含响应体、429/5xx/401、失败保护、提交阶段回滚、回滚失败保留备份、`--import-map` 冲突、token 不落盘）。
- 全量门禁：`pnpm check` 通过（Vitest 97 文件 / 569 测试、Nuxt + MCP build、`test:smoke`、integration 2 文件 / 9 测试；lint / typecheck / md / docs / audit-docs / plan / ai 均通过）。
- Git 边界：`git check-ignore -v migration/mstodo` 返回 `.gitignore:32:/migration/`；未把 `migration/` 加入提交，未读取用户真实任务内容或真实 token。
- 真实命令行：用户 2026-12-23 已成功完成一次设备码导出（清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0）；本次改进仅以 mock/fixture 验证，未重新触发真实设备码授权。

## 5. 未覆盖边界与残余风险

- 未重新触发真实设备码授权或真实 Graph 请求；真实网络下超时阈值、429 / 5xx 频率与 Retry-After 表现仍以用户实测为准。
- 不支持断点续传：中途失败重跑会从头拉取；仅通过原子写入保护已有成功输出不被半成品覆盖。
- 既有真实账号的 10 条重复规则与 10 条提醒样本核对仍未完成，M8.2.7 保持未验收。
- 现有 `--from-graph` 仍顺序请求每个任务的 checklistItems / attachments；任务量大时耗时较长但已有进度与重试可见。
- 终端如果被 `SIGKILL` 强制终止，理论上可能遗留同级隐藏暂存目录；正常失败与完成路径会清理。

## 6. 证据路径

- 代码：`shared/migration/microsoft-todo-progress.ts`、`shared/migration/microsoft-todo-graph.ts`、`scripts/migrate-mstodo.ts`。
- 测试：`tests/unit/migration/microsoft-todo-progress.spec.ts`、`tests/unit/migration/microsoft-todo.spec.ts`、`tests/unit/scripts/migrate-mstodo.spec.ts`。
- 文档：`docs/guides/microsoft-todo-migration.md`、`docs/plan/todo.md`。
- 独立 Review Gate：`artifacts/review-gate/2026-12-23-mstodo-progress.md`（gitignored）。
