# Microsoft To Do 一次性只读迁入指南

> 版本：v0.5 │ 日期：2026-12-24 │ 对应阶段：M9 导入落地与多端体验收尾（C1-R；M8 已归档 12 / 12）
> 依据：[Microsoft To Do 迁移调研](../design/05-migration-microsoft-todo.md)、[M8 归档 §4 M8.2](../plan/archive/todo-archive-phases-m8.md)、[候选规划草案](../plan/drafts/2026-12-20-m8-candidate-planning.md)。

## 1. 当前范围与边界

本轮已交付**不依赖外部凭据可运行**的转换 CLI、映射层与只读 Graph 设备码授权：

- `pnpm migrate:mstodo`：读取 Graph raw 目录 / 单个 JSON（或通过 `--from-graph` 只读拉取），生成 `normalized/import.json`、`normalized/reminders.json`、`warnings.json`、`manifest.json` 与 `import-map.json`。
- 字段映射、保真限制警告、Graph `patternedRecurrence` → RRULE 转换、重复源键跳过、幂等 import-map 与 `--dry-run` 导入计划。
- `--from-graph` 支持 OAuth 2.0 设备码流程（公共客户端，无 client secret）或沿用临时 `MSTODO_ACCESS_TOKEN`；设备码流程请求 scope 仅 `Tasks.Read`，access token 只保留在进程内存。
- 拉取与处理阶段输出可见进度（TTY 临时状态行 / 非 TTY 定时纯文本行），Graph 请求带单次超时与有界重试；失败不会覆盖已有输出。
- 本机单元测试覆盖时区 / DST、重复规则、映射、幂等 / 变更、Graph 分页 / 超时 / 重试退避 / 429 / 5xx / 401 / 同源校验、进度输出（TTY 与非 TTY）、原子写入失败保护、设备码轮询 / 错误处理与 CLI raw / Graph 流程。
- 附件边界：`--from-graph` 在任务 `hasAttachments` 时只读取 `/attachments` 元数据并写入 raw 导出；不下载附件内容。`--raw` 模式以输入 raw 中的 `attachments` / `hasAttachments` 为准；两种情况都会写 `attachments_deferred` 警告，不静默假定附件已导入。

**尚未完成**：

- 真实个人账号设备码授权与首次真实导出已于 2026-12-23 完成（仅记录计数：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0）；人工样本核对已完成（样本数 ≥10，不限于 10 条），用户 2026-12-24 裁定 M8.2.7 验收通过，M8 已验收归档（12 / 12）。
- 附件内容下载、提醒 / 导入包写入应用数据库（本轮输出 `normalized/reminders.json` 保留提醒映射；`normalized/import.json` 可用于现有 JSON 导入能力，不含提醒 / 附件）；导入落地由 M9 C1-R 承接：C1-R.1 预检 / dry-run CLI 已提供（见 §4.3），实际 apply / 幂等 / 回滚归 C1-R.2，提醒 / 附件引用收尾归 C1-R.3，真实本机演练归 C1-R.4（用户参与门控）。

**不做**：运行时 delta / 双向同步、应用内 OAuth 导入按钮、把 Graph 作为运行时依赖、使用 Microsoft 账号登录本应用；设备码流程不申请 `offline_access`，不保存 refresh token。

## 2. 前置条件与安全约束

- Entra 应用注册：支持个人 Microsoft 账户的公共客户端，开启“允许公共客户端流”；API 权限仅需 delegated `Tasks.Read`（可选 `offline_access`；本项目默认不请求）；不要使用 app-only / client credentials，不索取 `Tasks.ReadWrite`，不需要 client secret。
- 设备码登录的 `client_id` 通过环境变量 `MSTODO_CLIENT_ID` 或 `--client-id` 提供，不硬编码进源码或提交；`tenant` 默认 `common`，可用 `MSTODO_TENANT` 或 `--tenant` 指定 `common` / `consumers` / `organizations` / 目录 GUID。CLI 不自动读取 `.env`，请通过 shell 环境变量或参数传入。
- 兼容路径：可继续通过 `MSTODO_ACCESS_TOKEN` 临时传入只读 access token；两种路径的 access token 都只在当前进程内存使用，**不写入文件、日志、数据库、`.env` 或 Git，不打印 token**；`--raw` 模式不需要 token。
- 设备码仅用于本次终端登录，显示验证 URL 与一次性 `user_code`；请勿把 `device_code`、access token 或真实导出写入仓库或共享日志。
- `migration/` 已在 `.gitignore` 中；原始 JSON、规范化导入包、附件与 token 均不入库；导入完成后按需清理本地原始导出。
- 进度与错误输出只含阶段、计数、耗时与错误元信息，不打印任务标题、备注、步骤文本等内容；测试与验证使用 mock/fixture。
- 原始导出默认只读；CLI 不修改 Graph 端数据，不修改本地数据库。

## 3. 输入：raw 导出布局

`--raw` 支持两种输入：

1. 单个 JSON 文件：`{ "account": "me", "lists": [ { "id": "...", "displayName": "...", "tasks": [...] } ] }` 或直接 `lists` 数组。
2. 目录（与 `normalized/` 输出分离，通常位于 `migration/mstodo/raw/`）：

```text
migration/mstodo/
  raw/
    lists.json                       # 清单元数据（数组或 Graph value 集合）
    tasks/<encodeURIComponent(listId)>.json
    checklists/<encodeURIComponent(taskId)>.json
  normalized/
    import.json                      # 兼容 caomei-todo 现有 JSON 导出/导入 schema
    reminders.json                   # 提醒映射（absolute 时间；本轮不直接写库）
  warnings.json
  manifest.json
  import-map.json                    # (listId, taskId) / step / tag → 新 ID 与内容指纹
```

Graph 的 `checklistItems` 若内嵌在任务里则直接使用；目录模式下缺少内嵌数组时从 `checklists/<taskId>.json` 读取。

## 4. 命令

```bash
# 查看帮助
pnpm migrate:mstodo --help

# 用环境变量提供 client_id，走只读 Tasks.Read 设备码流程（无 client secret）
MSTODO_CLIENT_ID='<application-client-id>' pnpm migrate:mstodo --from-graph --out migration/mstodo

# 可选：指定 tenant 或强制设备码（即使环境中已有 MSTODO_ACCESS_TOKEN）
MSTODO_CLIENT_ID='<application-client-id>' MSTODO_TENANT=consumers \
  pnpm migrate:mstodo --from-graph --tenant consumers --device-code --out migration/mstodo

# 兼容路径：用临时 access token 只读拉取 Graph 原始数据并转换
MSTODO_ACCESS_TOKEN='<temporary-token>' pnpm migrate:mstodo --from-graph --out migration/mstodo

# 只转换已有 raw 导出并先 dry-run（不写任何文件）
pnpm migrate:mstodo --raw migration/mstodo/raw --out migration/mstodo --dry-run

# 正式转换并写出规范化导入包、提醒、警告、manifest 与 import-map
pnpm migrate:mstodo --raw migration/mstodo/raw --out migration/mstodo

# 指定账号标签 / import-map 路径（默认 <out>/import-map.json）
pnpm migrate:mstodo --raw migration/mstodo/raw --out migration/mstodo --account '个人账号' --import-map migration/mstodo/import-map.json
```

说明：

- 设备码流程（`--from-graph` 未提供 `MSTODO_ACCESS_TOKEN`，或显式传 `--device-code`）：请求 `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/devicecode`，终端显示验证 URL 与一次性 `user_code`；用户在浏览器完成登录并同意 `Tasks.Read` 后，CLI 按 `interval` 轮询令牌端点，处理 `authorization_pending`、`slow_down`（间隔增加 5 秒）、`expired_token` / `authorization_declined` / `bad_verification_code` 并给出安全提示。个人账号使用 `common` / `consumers` 时可能被要求再登录一次。
- `--from-graph` 只做只读分页拉取（清单 → 任务 → checklistItems；任务 `hasAttachments=true` 时读取 `/attachments` 元数据），并拒绝跨源 `@odata.nextLink`；不下载附件内容。
- `--dry-run` 只输出 raw / normalized 计数与 create / update / unchanged 计划，不创建 `--out`、不修改 `import-map.json`。
- 重复运行会复用 `import-map.json` 中的实体 ID：未变化显示 unchanged、源变化显示 update、不会重复创建；损坏的 map 会拒绝读取而非静默重建。
- CLI 不把 `normalized/import.json` 直接写入数据库；M9 C1-R 已承接导入落地（见 [M9 待办](../plan/todo.md) 与 §4.3 预检 CLI），当前只读预检已完成，实际 apply / 提醒 / 附件收尾按 M9 切片推进。
- 设备码登录失败或超时不会写出 access token；重新运行命令即可获取新的一次性代码。

### 4.1 进度输出

拉取与处理按 `设备码授权 → 拉取清单 → 拉取任务 → 拉取步骤 → 拉取附件元数据 → 规范化 → 写入文件` 展示进度，只输出阶段、计数、分页与已用时间，不输出任务标题或正文：

- **TTY**：临时状态行覆盖刷新（约 1 秒更新耗时），阶段切换与重试保留独立行；
- **非 TTY / 日志**：按固定间隔（默认 5 秒）输出纯文本进度行，阶段切换与重试立即输出，避免刷屏；
- 长请求等待期间心跳继续输出已用时间，不会看起来卡死。

示例（数值为示意）：

```text
[拉取清单] 清单 7 · 分页 1 · 已用 1.4s
[拉取任务] 清单进度 2/7 · 任务 356 · 分页 2 · 已用 6.8s
[拉取步骤] 任务 1200 · 当前清单任务 80/210 · 步骤 980 · 分页 1 · 已用 32.5s
[拉取附件元数据] 附件元数据 0 · 已用 45.0s
[规范化] 清单 7 · 任务 1677 · 步骤 1467 · 附件元数据 0 · 已用 46.1s
[写入文件] 清单 7 · 任务 1677 · 步骤 1467 · 附件元数据 0 · 已用 46.3s
```

### 4.2 超时、重试与失败语义

- 单次 Graph 请求超时 30 秒；仅对网络错误、请求超时、HTTP 429 与 5xx 等暂时性错误做有界重试（默认最多重试 3 次），退避使用指数退避（1s / 2s / 4s 起）并尊重 `Retry-After`（秒或 HTTP 日期，单次等待上限 60 秒）。
- HTTP 401 / 403、400、404、响应解析错误与跨源地址直接失败，不重试；错误信息只含阶段、HTTP 状态与错误类型，不含 token、响应正文或任务内容。
- 失败时输出：失败阶段、错误类型、是否可重试 / 已重试次数、已获取进度、下一步提示，并说明本次未提交不完整数据、已有输出目录保持不变。
- **重试与重置**：同进程内自动重试复用内存中的 access token，不需要重新设备码授权。若进程最终失败退出，access token 随进程销毁（从不落盘）；重跑命令需要重新完成一次设备码授权，**无需清理任何本地 token 文件**（因为不存在）。本工具不支持断点续传 / checkpoint，重跑会从头拉取；`import-map.json` 的幂等键仅在成功写出的输出中复用。
- **失败不覆盖旧输出**：raw / normalized / warnings / manifest / import-map 先写入同级临时暂存目录，全部成功后按条目原子替换；提交阶段任一步失败会回滚，回滚本身失败时会保留旧输出备份并提示路径；已有 `migration/mstodo` 内容保持不变（`--raw` 模式不会破坏已有 `raw/`）。自定义 `--import-map` 不能与 `raw/`、`normalized/`、`warnings.json`、`manifest.json` 重名或位于其目录内。

### 4.3 本地导入预检（M9 C1-R.1）

M9 C1-R.1 新增本地预检 CLI（不新增服务端 upload / Graph 路由；复用现有 JSON 导入 schema 与本地 SQLite 预检）：

```bash
pnpm migrate:mstodo:apply \
  --package migration/mstodo/normalized/import.json \
  --owner '<用户 ID 或邮箱>' \
  --database sqlite://./data/caomei-todo.sqlite \
  --backup backups/mstodo-import-$(date +%Y%m%d-%H%M%S).sqlite \
  --dry-run
```

- 默认路径：`--import-map` 缺省为输出目录的 `import-map.json`；`--reminders` 缺省为 `normalized/reminders.json`；`--warnings` 缺省为 `warnings.json`；`--database` 缺省读 `DATABASE_URL` 或 `sqlite://./data/caomei-todo.sqlite`。
- `--dry-run` 只读预检：输出 `清单 / 任务 / 步骤 / 标签` 的 **create / update / unchanged** 计划、`跳过`（提醒 / 附件引用）与 `警告` 统计；**不修改数据库、不创建备份 / 数据文件、不访问网络**；日志不打印任务标题 / 备注。
- 预检：校验导入包 schema / 唯一 ID / 引用 / import-map（损坏、版本 / source / 账号不一致或与导入包不匹配直接拒绝）/ reminders / warnings；检查 SQLite `integrity_check` 与必要表、`--owner` 用户存在、备份目标不覆盖源库 / WAL / SHM / 已有备份集且父目录可写。
- 设计边界：只接受用户显式传入的本机导出包；真实导出 / 样本 / token 不进仓库、日志、CI 或会话；当前 C1-R.1 不执行 `--apply`（`--apply` 会明确拒绝，C1-R.2 接入实际写入 / 幂等 / 回滚 / 报告）；导入包 `groups` 暂不支持并 fail-closed 拒绝；提醒不写入数据库（仅计数 / 校验），附件只保留 warning。
- 推荐先跑 `--dry-run` 复核计划与备份路径，再等待 C1-R.2 完成实际 apply；C1-R.4 真实演练由用户本机参与并先备份。
- 合成 fixture 测试：`pnpm exec vitest run tests/unit/migration/microsoft-todo-apply.spec.ts tests/unit/scripts/apply-mstodo-import.spec.ts`（不读取真实数据 / token）。

## 5. 字段映射摘要

详细字段对照与不可得项见 [迁移调研 §4–§6](../design/05-migration-microsoft-todo.md)。本轮实现：

| Graph 字段 | caomei-todo | 处理 |
| --- | --- | --- |
| `todoTaskList.displayName` | `lists.name` | 空名占位 `(未命名清单)` + 警告；超过 120 字符截断 + 警告 |
| `todoTask.title` | `tasks.title` | 空标题占位 `(无标题)` + 警告；超过 500 字符截断 + 警告 |
| `todoTask.body` | `tasks.notes` | HTML 净化 / 实体解码；去除 script/style；超过 20000 字符截断 + 警告；原文保留在 raw |
| `importance` | `tasks.importance` | `high` → 1；`normal`/`low` → 0；`low` 与未知值写警告 |
| `status` | `tasks.status` + 标签 | `notStarted`→`todo`、`inProgress`→`doing`、`completed`→`done`；`waitingOnOthers`→`todo`+`waiting`；`deferred`→`todo`+`deferred`（后两者写警告） |
| `dueDateTime` / `startDateTime` | `due_at` / `due_tz` / `scheduled_start` | 按 `timeZone` 转 UTC；日期无效写警告并跳过；`due` 与 `scheduled` 分离 |
| `completedDateTime` | `completed_at` | 仅 `completed` 状态映射；时间无效写警告 |
| `categories` | `tags` / 任务标签 | 去重后按名称映射；空值忽略 |
| `checklistItems` | `task_steps` | 按 `createdDateTime` 升序；缺顺序字段时保持原顺序；缺 id/标题写警告 |
| `isReminderOn` / `reminderDateTime` | `normalized/reminders.json` | 仅映射绝对时间 `anchor=absolute`；缺时间或无效写警告并跳过 |
| `recurrence` | `rrule` / `rrule_dtstart` / `tz` | 见 §6；无效 / 不等价规则返回 null 并写警告 |
| 附件 / `linkedResources` | 警告 + raw 保留 | `--from-graph` 仅读取 `/attachments` 元数据，不下载内容；`--raw` 以下游 raw 为准；两者写 `attachments_deferred` 警告；`linkedResources` 仅保留 raw 并记 info |

## 6. 重复规则转换

支持 `daily` / `weekly` / `absoluteMonthly` / `relativeMonthly` / `absoluteYearly` / `relativeYearly` 与 `noEnd` / `numbered` / `endDate`：

- duration 范围：`endDate` 按 `recurrenceTimeZone` 当地 `23:59:59` 转为 UTC `UNTIL`；
- `index`：`first`→1、`second`→2、`third`→3、`fourth`→4、`last`→-1；
- **多个 `daysOfWeek` 的 relativeMonthly / relativeYearly** 无法等价转为项目单值 `BYDAY`，取第一个星期并写 `recurrence_multiple_days_unsupported` 警告，不静默生成多日规则；
- Windows 时区名（如 `China Standard Time`）映射为 IANA；无法识别时区回退并写 `timezone_fallback` 警告；
- 缺失必填字段或未知 pattern / range 返回 `null` 并写警告，不猜测规则；完整警告写入 `warnings.json`。

## 7. 保真限制（均写入 warnings / manifest.limitations）

- My Day 不在 Graph v1.0 To Do API 暴露，无法导入；
- 列表分组、手动排序、列表主题色 / 图标不可得；
- 共享清单只有 `isShared`，无成员 / 角色 / 共享指派信息；
- 回收站内容不可得；
- 附件内容下载未在本轮自动执行；`--from-graph` 只读取 `/attachments` 元数据保留在 raw（`--raw` 以输入 raw 为准），写 `attachments_deferred` 警告；
- 低重要度归并为普通（0），原值写入警告；`waitingOnOthers` / `deferred` 状态以标签保留并写警告。

## 8. 输出说明

- `normalized/import.json`：符合 `shared/validation/export.ts` 的 `ExportPackage`（lists / tasks / steps / tags），可用于现有 JSON 导入；不包含提醒与附件。
- `normalized/reminders.json`：`{ sourceListId, sourceTaskId, taskId, anchor: 'absolute', absoluteAt, channels: ['webpush'], escalateAfterSeconds: 300, enabled: true }` 数组；需后续导入器接入。
- `warnings.json`：`{ code, severity: 'warning' | 'info', source, message }[]`；不可得项与降级都记录。
- `manifest.json`：raw / normalized 计数、导入计划（清单 / 任务 / 步骤 / 标签的 create / update / unchanged）、警告统计与 limitations。
- `import-map.json`：`version=1`、`source=microsoft-todo`、`lists` / `tasks` / `steps` / `tags` 源键映射与 `fingerprints`；不要手工破坏，损坏时 CLI 会拒绝。

## 9. 测试与验证

```bash
pnpm exec vitest run tests/unit/migration tests/unit/scripts/migrate-mstodo.spec.ts
pnpm check
```

真实账号联调（M8.2.7）已完成并经用户 2026-12-24 验收通过，结果见 [M8 验收](../audits/2026-12-24-m8-acceptance.md)；不得用 fixture 代替真实账号验收结论。本仓库测试全部使用 mock HTTP，不访问真实网络，也不读取真实导出或 token。

当前设备码实现记录见 [M8.2.7 设备码授权安全摘要](../audits/2026-12-22-security-mstodo-device-code.md)，进度、超时重试与失败保护记录见 [M8.2.7 迁移进度与容错安全摘要](../audits/2026-12-23-security-mstodo-progress.md)；真实账号导出与人工样本核对（样本数 ≥10）已由用户 2026-12-24 验收通过，M8 已归档。
