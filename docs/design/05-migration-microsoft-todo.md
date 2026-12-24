# Microsoft To Do 数据迁移调研（Microsoft Graph）

> 版本：v1.2 │ 日期：2026-12-24 │ 状态：结论已定；M8.2.7 真实账号设备码登录、只读导出与人工样本核对已由用户 2026-12-24 验收通过（M8 已归档 12 / 12）
> 关联：[立项文件](00-charter.md) · [需求与验收](01-requirements.md) · [技术架构](02-architecture.md) · [决策记录](03-decisions.md) · [里程碑](04-roadmap.md) · [To Do 功能与视觉](07-microsoft-todo-parity.md) · [M8 验收](../audits/2026-12-24-m8-acceptance.md)

## 1. 结论先行

**能拿到，而且个人 Microsoft 账号也能拿到。**

- Azure 本身不存 To Do 数据；它提供的是**应用注册 + Microsoft 身份平台**。拿到 delegated token 后，调用 **Microsoft Graph To Do API** 读取数据。
- Graph v1.0 明确支持个人 Microsoft 账户的委托权限 `Tasks.Read` / `Tasks.ReadWrite`；迁移只需要 `Tasks.Read`。
- 可读取：清单、任务、步骤（checklist）、备注、重要度、到期 / 开始 / 提醒、重复规则、状态、分类、附件、关联资源、创建 / 修改时间。
- 不能完整读取：**My Day**、列表分组、手动排序、共享成员 / 角色、列表主题色、回收站、低重要度的精确值。
- **建议提供支持，但只做"一次性、只读、本机运行"的迁移工具**，不做运行时同步、不做双向同步、不把 Graph 作为应用的长期依赖。
- 官方导出工具仍未公布格式与限制；Graph 是现在就能用、可验证字段映射的通道。等官方工具发布后，按其支持范围补差异（不保证包含 My Day 或共享成员）。

> 数据迁移只看本文；To Do 的功能构成、最小替代集与视觉基线见 [07](07-microsoft-todo-parity.md)。两者是"搬什么数据"与"要做成什么样"的分工，不互相替代。

## 2. Azure、Graph 与 To Do 的关系

| 概念 | 作用 | 是否存数据 |
| --- | --- | --- |
| Azure / Entra ID 应用注册 | 申请 client_id、配置账户类型、权限、重定向 URI | 不存任务数据 |
| Microsoft 身份平台 | 用户登录、同意、签发 access token / refresh token | 不存任务数据 |
| Microsoft Graph | 统一 API，To Do 是其中一个子域 | 读的是用户邮箱 / To Do 服务里的数据 |
| Microsoft To Do 服务 | 实际存储清单与任务 | 是 |

所以"通过 Azure 获取数据"的准确说法是：**通过 Azure 应用注册取得 Graph 的委托令牌，再调用 Graph To Do API**。不需要 Azure 订阅，应用注册本身不收费。

## 3. 账号与权限

### 3.1 个人账号可用

Graph v1.0 的 To Do 接口权限表明确列出：

| 权限类型 | 最小权限 | 更高权限 |
| --- | --- | --- |
| Delegated（工作 / 学校） | `Tasks.Read` | `Tasks.ReadWrite` |
| Delegated（个人 Microsoft 账户） | `Tasks.Read` | `Tasks.ReadWrite` |
| Application | `Tasks.Read.All` | 无 |

来源：[List Todo tasks 权限表](https://learn.microsoft.com/en-us/graph/api/todotasklist-list-tasks?view=graph-rest-1.0)、[List attachments 权限表](https://learn.microsoft.com/en-us/graph/api/todotask-list-attachments?view=graph-rest-1.0)。

**结论**：个人账号走 delegated `Tasks.Read`。应用权限 `Tasks.Read.All` 主要面向工作 / 学校，且通常需要管理员同意；client credentials 流程不支持个人 Microsoft 账户，所以不要为个人迁移设计 app-only。

### 3.2 应用注册要点

| 项 | 建议 |
| --- | --- |
| 支持的账户类型 | 必须包含个人 Microsoft 账户：`任何组织目录中的账户和个人 Microsoft 账户`，或 `仅个人 Microsoft 账户`；单租户应用不行 |
| 平台 | `移动和桌面应用程序`（公共客户端），不需要 client secret |
| 授权方式 | 授权码 + PKCE（本机 loopback），或设备码流程；两者都可，设备码对 CLI 更省事 |
| 权限 | Microsoft Graph → Delegated → `Tasks.Read`；需要刷新令牌时加 `offline_access`；`User.Read` 可选 |
| 管理员同意 | 个人账号不需要；工作 / 学校租户可能由管理员控制 |
| 令牌 | 只在本机内存 / 临时缓存；不要放服务端，不要提交到仓库 |

设备码流程对个人账号是支持的：使用 `/common` 或 `/consumers` 时，个人账号会被要求再登录一次以把认证状态转到设备上。见 [OAuth 2.0 device authorization grant](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-device-code)。

### 3.3 你截图里的应用能不能直接用

截图里的 `n8n登录` 已经配置了：

- `Tasks.Read`（委托）
- `Tasks.ReadWrite`（委托）
- `User.Read`（委托）

这套权限足够读取 To Do。但需要先确认两件事：

1. **支持的账户类型**是否包含个人 Microsoft 账户。如果它是单租户应用，个人账号授权会失败。
2. 迁移只需要读，建议**新建一个专用只读应用**（或至少移除 `Tasks.ReadWrite`），避免误写和权限过大。

n8n 可以用来做快速验证：用 HTTP Request 节点 + Microsoft Graph 的 OAuth2 凭据，请求 `GET https://graph.microsoft.com/v1.0/me/todo/lists`。但完整导出（分页、步骤、附件、重复规则）用脚本更可靠。

## 4. 可迁移的数据

### 4.1 清单

`GET /me/todo/lists` 返回 `todoTaskList`：

| 字段 | 用途 |
| --- | --- |
| `displayName` | 清单名称 |
| `id` | 清单 ID |
| `isOwner` | 是否本人所有 |
| `isShared` | 是否共享清单 |
| `wellknownListName` | `none` / `defaultList`（内置 Tasks）/ `flaggedEmails`（标记邮件） |

**限制**：

- 没有**列表分组**字段，To Do 的列表分组无法读取。
- 没有**主题色 / 图标**字段，无法还原列表外观。
- 共享清单只有 `isShared`，**没有成员、角色、权限**，共享关系需要手工重建。

### 4.2 任务

`GET /me/todo/lists/{listId}/tasks` 返回 `todoTask`：

| 字段 | 说明 |
| --- | --- |
| `title` | 标题 |
| `body` | 备注，`itemBody`，通常是 text 或 HTML |
| `importance` | `low` / `normal` / `high` |
| `status` | `notStarted` / `inProgress` / `completed` / `waitingOnOthers` / `deferred` |
| `dueDateTime` | `dateTimeTimeZone`，含时区 |
| `startDateTime` | `dateTimeTimeZone`，可映射为计划开始 |
| `isReminderOn` / `reminderDateTime` | 是否提醒与提醒时间 |
| `recurrence` | `patternedRecurrence` |
| `completedDateTime` | 完成时间 |
| `createdDateTime` / `lastModifiedDateTime` | 创建 / 修改时间 |
| `categories` | Outlook 分类，可映射为标签 |
| `hasAttachments` | 是否有附件 |
| `id` | 任务 ID；**移动到其他清单后会变化** |

**ID 注意**：不要用 Graph 的 `task.id` 作为我们数据库的主键或长期映射键。用 `(listId, taskId)` 作为源键，导入时生成我们自己的 UUID，并保留一份导入映射。

### 4.3 步骤

`GET /me/todo/lists/{listId}/tasks/{taskId}/checklistItems` 返回 `checklistItem`：

| 字段 | 说明 |
| --- | --- |
| `displayName` | 步骤标题 |
| `isChecked` | 是否完成 |
| `checkedDateTime` | 完成时间 |
| `createdDateTime` | 创建时间 |
| `id` | 步骤 ID |

**限制**：没有顺序字段。只能按 `createdDateTime` 排序，原手动顺序会丢失。

### 4.4 附件

`GET /me/todo/lists/{listId}/tasks/{taskId}/attachments` 返回 `taskFileAttachment` 元数据：

- `name`、`contentType`、`size`、`lastModifiedDateTime`
- 列表接口**不返回 `contentBytes`**；需要再调用 `GET .../attachments/{attachmentId}` 取内容
- `contentBytes` 是 base64，需要解码后落盘

附件是 v1.0 能力，不是 beta。见 [taskFileAttachment](https://learn.microsoft.com/en-us/graph/api/resources/taskfileattachment?view=graph-rest-1.0) 与 [List attachments](https://learn.microsoft.com/en-us/graph/api/todotask-list-attachments?view=graph-rest-1.0)。

### 4.5 关联资源与扩展属性

- `linkedResources`：任务来源链接（Outlook 邮件、Teams 等）。没有独立字段可一一对应，建议写入备注或保留在原始 JSON。
- `singleValueExtendedProperties` / open extensions：可能有自定义字段；首版只归档，不映射。
- 这些数据可以放进 `raw/` 目录，保证"即使不映射也不丢原件"。

## 5. 字段映射

| Graph v1.0 | caomei-todo | 处理 |
| --- | --- | --- |
| `todoTaskList.displayName` | `lists.name` | 直接映射 |
| `todoTaskList.wellknownListName` | 列表标记 | `defaultList` / `flaggedEmails` 单独标记 |
| `todoTaskList.isShared` | 警告 | 无成员信息，提示手工重建共享 |
| `todoTask.title` | `tasks.title` | 直接映射 |
| `todoTask.body.content` | `tasks.notes` | HTML 需净化；保留原文到原始 JSON |
| `todoTask.importance` | `tasks.importance` | `high` → 1；`normal` / `low` → 0；low 记入警告 |
| `todoTask.dueDateTime` | `tasks.due_at` + `due_tz` | 按 `timeZone` 解释，再转 UTC |
| `todoTask.startDateTime` | `tasks.scheduled_start` | 结束为空 |
| `isReminderOn` + `reminderDateTime` | `reminders` | `anchor=absolute`；`isReminderOn=true` 但无时间时告警 |
| `todoTask.recurrence` | `tasks.rrule` / `rrule_dtstart` / `tz` | 见 §6 |
| `todoTask.status` | `tasks.status` | 见 §5.1 |
| `todoTask.completedDateTime` | `tasks.completed_at` | 直接映射 |
| `todoTask.createdDateTime` | `tasks.created_at` | 保留原时间 |
| `todoTask.lastModifiedDateTime` | `tasks.updated_at` | 保留原时间 |
| `todoTask.categories` | `tags` / `task_tags` | 分类名转标签 |
| `checklistItems` | `task_steps` | 按 `createdDateTime` 排序 |
| `attachments` | `attachments` | 可选；逐个下载 |
| `linkedResources` | `tasks.notes` / 原始 JSON | 无独立字段 |
| `task.id` | 导入映射 | `(listId, taskId)` → 我们的 UUID |

### 5.1 状态映射

| Graph status | caomei-todo | 说明 |
| --- | --- | --- |
| `notStarted` | `todo` | |
| `inProgress` | `doing` | |
| `completed` | `done` + `completed_at` | |
| `waitingOnOthers` | `todo` + 标签 `waiting` | 我们的 `blocked_on_agent` 只给 agent，不混用 |
| `deferred` | `todo` + 标签 `deferred` | 保留原状态到导入报告 |

### 5.2 重要度

To Do 有 `low` / `normal` / `high`，我们的模型是布尔"重要"。建议：

- `high` → 重要；
- `normal` / `low` → 不重要；
- 把原值写进导入报告；如果以后需要三档，再扩字段，不在迁移工具里临时改模型。

### 5.3 日期与提醒

- `dateTimeTimeZone` 同时带本地时间和 IANA 时区；先按该时区解释，再转 UTC 存 `due_at` / `reminder`。
- To Do 的"只有日期"任务在 API 里仍可能带时间和时区；**必须用真实账号验证**它返回的是当地 00:00、12:00 还是其他值，避免跨时区后日期偏移一天。
- `isReminderOn=true` 但没有 `reminderDateTime`：不要猜，写警告并跳过，或按到期时间补一条"待确认"提醒。
- 提醒是绝对时间，不复用 To Do 的"相对到期"语义；导入后用户仍可在新系统里改。

## 6. 重复规则转换

Graph 的 `recurrence` 是 `patternedRecurrence`，由 `pattern` + `range` 组成。需要转成我们的 `rrule` 字符串 + `rrule_dtstart` + `tz`。

### 6.1 pattern 映射

| Graph `pattern.type` | RRULE 主体 |
| --- | --- |
| `daily` | `FREQ=DAILY;INTERVAL=n` |
| `weekly` | `FREQ=WEEKLY;INTERVAL=n;BYDAY=MO,TU,...` |
| `absoluteMonthly` | `FREQ=MONTHLY;INTERVAL=n;BYMONTHDAY=d` |
| `relativeMonthly` | `FREQ=MONTHLY;INTERVAL=n;BYDAY=2TH`（index + day） |
| `absoluteYearly` | `FREQ=YEARLY;INTERVAL=n;BYMONTH=m;BYMONTHDAY=d` |
| `relativeYearly` | `FREQ=YEARLY;INTERVAL=n;BYMONTH=m;BYDAY=2TH` |

`index` 映射：`first` → 1，`second` → 2，`third` → 3，`fourth` → 4，`last` → -1。例如"每月第二个星期四" → `BYDAY=2TH`，"每月最后一个星期五" → `BYDAY=-1FR`。

### 6.2 range 映射

| Graph `range.type` | RRULE |
| --- | --- |
| `noEnd` | 不写 `COUNT` / `UNTIL` |
| `numbered` | `COUNT=numberOfOccurrences` |
| `endDate` | `UNTIL=<endDate 当地 23:59:59 转 UTC>` |

`startDate` 来自 `range.startDate`；`recurrenceTimeZone` 来自 `range.recurrenceTimeZone`。如果缺少时区，用任务或用户时区。

### 6.3 必须注意的边界

1. **多个 `daysOfWeek` 的 relativeMonthly / relativeYearly**：Graph 文档说"落在集合中第一个满足的日子"，而 RRULE 的多个 `BYDAY` 会产生多个日子。两者语义不同。遇到这种情况，导入工具应：
   - 优先取集合中的第一个星期几生成单值 `BYDAY`；
   - 或生成自定义规则并写警告；
   - 不要静默生成"每月多个"的规则。
2. **`dayOfMonth=31`**：RRULE 会跳过没有 31 号的月份；To Do 的实际行为要用真实数据核对。
3. **`endDate` 的时区**：按 `recurrenceTimeZone` 当天结束转 UTC，不要直接拿 UTC 日期。
4. **DST**：在任务时区展开后再转 UTC；用 `America/New_York`、`Europe/London`、`Asia/Shanghai` 做单测。
5. **`firstDayOfWeek`**：对 `BYDAY` 输出通常没有影响；不要拿它去改周起始日，除非规则本身依赖周序号。

建议先拿 10 条真实重复任务做"To Do UI ↔ RRULE ↔ 我们的引擎"三方对照，再批量导入。

## 7. 认证与导出流程

### 7.1 推荐流程

```text
注册只读应用（或复用 n8n 应用，确认支持个人账户）
  → 设备码 / 授权码 + PKCE 登录，取得 delegated Tasks.Read
  → GET /me/todo/lists
  → 对每个清单 GET /me/todo/lists/{id}/tasks（按 nextLink 翻页）
  → 对每个任务 GET checklistItems / attachments 元数据
  → 对每个附件 GET contentBytes
  → 写 raw/ 原始 JSON + 下载附件
  → 规范化成 import.json（符合 caomei-todo 导入 schema）
  → 本地导入，生成映射与警告
```

### 7.2 分页、限流与恢复

- 按 `@odata.nextLink` 翻页，不要假设一次返回全部。
- 429 时读 `Retry-After`，指数退避；不要并发轰炸。
- 任务多时用 `$batch`（每批最多 20 个请求）减少往返；批量失败要能单条重试。
- 导出过程写 checkpoint；中断后从上次清单 / 页继续。
- 优先尝试 `$expand=checklistItems,attachments` 减少请求；如果不支持，再逐任务拉取（需实测）。
- delta query 可用于增量重导，但一次性迁移不必依赖；见 [delta query](https://learn.microsoft.com/en-us/graph/delta-query-overview)。

### 7.3 输出目录

```text
migration/mstodo/
  raw/lists.json
  raw/tasks/<listId>.json
  raw/checklists/<taskId>.json
  raw/attachments/<taskId>.json
  attachments/<taskId>/<filename>
  normalized/import.json
  manifest.json        # 账号、时间、计数、scope
  warnings.json        # 不可得 / 未映射 / 需人工确认
```

`migration/` 必须在 `.gitignore` 中；导入完成后可删除原始任务正文与附件。

### 7.4 导入幂等

- 用 `(source_list_id, source_task_id)` 作为源键，生成稳定的映射文件 `import-map.json`。
- 重复运行：已导入的任务更新字段，不重复创建；源任务被删除时默认不自动删我们的任务（需显式 `--prune`）。
- 附件按 `(task, attachment id, name)` 去重。
- 每条导入写一条报告：创建 / 更新 / 跳过 / 警告。

## 8. 与官方导出工具的关系

微软官方说明：

- To Do 应用 **2027-06-30** 退役，含个人账号。
- 服务、API、同步支持"**separate, later timelines**"，日期另行通知。
- 官方会在退役前提供**导出方式**，但支持的数据、要求、限制尚未公布。
- 个人账号没有 Planner 替代品。

来源：[Moving from Microsoft To Do to Microsoft Planner](https://support.microsoft.com/en-us/planner/to-do-to-planner)。

因此：

| 路径 | 现在可用 | 覆盖 | 建议 |
| --- | --- | --- | --- |
| Microsoft Graph To Do API | 是 | 清单 / 任务 / 步骤 / 分类 / 重复 / 提醒 / 附件 | **主路径**，先做 |
| 官方导出工具 | 未发布 | 未知，可能含 My Day / 共享等 | 发布后用于差异校验与补漏 |
| PST / Purview 导出 | 工作 / 学校合规场景 | 工作账号 | 个人账号不要依赖 |
| 手工 CSV | 是 | 有限 | 最后兜底 |

**不要等官方工具**：它没有发布日期与格式，而 Graph 现在就能验证数据模型。**也不要把 Graph 当长期同步通道**：API 退役日期未公布，迁移完成后就应停止使用。

## 9. 是否提供支持：建议

### 9.1 建议

**提供，但限定为迁移工具。**

| 能力 | 是否做 | 理由 |
| --- | --- | --- |
| 一次性只读导入（CLI） | **做** | 解决官方导出未知的阻塞；3–5 天可落地 |
| 附件下载 | **做（可选开关）** | v1.0 支持；大附件可跳过 |
| 原始 JSON 归档 | **做** | 映射不全时仍保留原件；便于审计 |
| 导入幂等与报告 | **做** | 可重复跑，能解释丢失项 |
| 应用内 OAuth 导入按钮 | 暂不做 | 需要服务端 token 处理；CLI 更安全 |
| 运行时双向同步 | **不做** | To Do 将退役；冲突与维护成本高 |
| 用 Microsoft 账号登录本应用 | **不做** | 与本项目账号体系无关，只用于迁移授权 |

### 9.2 工作量

| 项 | 估算 |
| --- | --- |
| 可行性 spike：真实账号读清单 + 一个任务 + 一个附件 | 0.5–1 天 |
| 核心导出：清单 / 任务 / 步骤 / 分类 / 状态 / 日期 / 提醒 | 2–3 天 |
| 重复规则转换与 10 条样本核对 | 1 天 |
| 附件下载、断点、限流 | 1 天 |
| 导入、幂等、报告、验证 | 1 天 |
| 合计 | **3–5 天**（可与 M1 CRUD 并行） |

### 9.3 验收

> 状态说明（2026-12-24）：本节为 M1 迁移调研时的验收草案口径；M8.2.7 已由用户 2026-12-24 验收通过（真实样本核对样本数 ≥10，不限于 10 条；以 [M8 验收](../audits/2026-12-24-m8-acceptance.md) 与 M8 归档为准）。

1. 个人账号授权成功，scope 只有 `Tasks.Read`（+ 可选 `offline_access`）。
2. 清单 / 任务 / 步骤 / 附件计数与 To Do UI 一致。
3. 10 条重复规则、10 条提醒抽查通过；无法映射的规则进入 `warnings.json`。
4. 重新运行导入不产生重复任务。
5. My Day、列表分组、手动排序、共享成员、低重要度等不可得项出现在报告里，不静默丢失。
6. 原始导出目录不进入 Git；导入后可删除。

### 9.4 风险

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 应用注册不支持个人账户 | 授权失败 | 检查"支持的账户类型"；新建多租户 + 个人应用 |
| Graph API 在迁移前退役 | 通道中断 | 尽快在 M1 完成；官方导出作为备份 |
| 重复规则无法精确映射 | 日期错 | 10 条样本核对；不可映射写警告，不猜 |
| 附件过大 / 太多 | 导出慢 | `--no-attachments`；分批；断点续传 |
| My Day / 排序 / 共享丢失 | 体验差异 | 明确告知；导入后手工重建；官方导出若支持则补 |
| 令牌或原始数据泄露 | 隐私 | 只读 scope；本机 token；`migration/` gitignored；导入后删除 |

## 10. 待验证清单

> 状态说明（2026-12-24）：下表为 M1 调研时待验证清单；真实账号授权 / 样本 / 重复规则相关项已由 M8.2.7 真实导出与人工样本核对覆盖，具体以 [M8 验收](../audits/2026-12-24-m8-acceptance.md) 为准；附件内容下载与导入落地仍待下一阶段 C1-R。

| 编号 | 事项 | 方法 | 截止 |
| --- | --- | --- | --- |
| M1 | 现有 `n8n登录` 应用是否支持个人账户 | Azure 门户 → 应用注册 → 身份验证 → 支持的账户类型 | 迁移 spike |
| M2 | 个人账号能否用 `Tasks.Read` 读 `/me/todo/lists` | 设备码或授权码 + PKCE | 迁移 spike |
| M3 | 默认任务列表是否返回已完成任务 | 真实账号对比 To Do UI 计数 | M1 |
| M4 | `$expand=checklistItems,attachments` 是否可用 | 真实请求 | M1 |
| M5 | 附件 `contentBytes` 下载与大小限制 | 真实附件 | M1 |
| M6 | 共享清单是否出现在 `/me/todo/lists` | 真实共享清单 | M1 |
| M7 | My Day 是否有未公开的扩展属性 | 检查 `singleValueExtendedProperties` | M1（低优先） |
| M8 | 日期型任务的 `dueDateTime` 实际值 | 对比 UI 与 API | M1 |
| M9 | 10 条重复规则的三方对照 | UI / Graph / 我们的 RRULE | M1 |

## 11. 事实与置信度

| 声明 | 依据 | 置信度 |
| --- | --- | --- |
| To Do 应用 2027-06-30 退役；服务 / API / 同步晚于 App，日期未公布 | 微软官方迁移指南 | 高 |
| Graph v1.0 To Do 支持个人 Microsoft 账户的 delegated `Tasks.Read` | 官方权限表 | 高 |
| 附件 `taskFileAttachment` 在 v1.0 可用，列表不返回 `contentBytes`，需 get | 官方文档 | 高 |
| `checklistItem` 无顺序字段 | 官方属性表 | 高 |
| `todoTask` 无手动排序字段 | 官方属性表 | 高 |
| `todoTaskList` 无分组 / 主题色字段 | 官方属性表 | 高 |
| 共享清单只有 `isShared`，无成员 / 角色 | 官方属性表 | 高 |
| My Day 不是列表，v1.0 文档未暴露 | 资源清单与 `wellknownListName` 取值 | 中高（缺席证据） |
| Graph API 支持 delta query（任务集合 / 清单） | 官方 overview | 高 |
| 任务移动到其他清单后 `id` 变化 | 官方 `todoTask` 属性说明 | 高 |
| 个人账号不能用 client credentials / app-only | Microsoft 身份平台通用限制 | 高 |
| 官方导出工具格式与限制未公布 | 官方迁移指南 | 高 |

## 12. 来源

- [Use the Microsoft To Do API (v1.0)](https://learn.microsoft.com/en-us/graph/api/resources/todo-overview?view=graph-rest-1.0)
- [todoTask resource](https://learn.microsoft.com/en-us/graph/api/resources/todotask?view=graph-rest-1.0)
- [todoTaskList resource](https://learn.microsoft.com/en-us/graph/api/resources/todotasklist?view=graph-rest-1.0)
- [checklistItem resource](https://learn.microsoft.com/en-us/graph/api/resources/checklistitem?view=graph-rest-1.0)
- [taskFileAttachment resource](https://learn.microsoft.com/en-us/graph/api/resources/taskfileattachment?view=graph-rest-1.0)
- [List Todo tasks（权限表）](https://learn.microsoft.com/en-us/graph/api/todotasklist-list-tasks?view=graph-rest-1.0)
- [List taskFileAttachments（权限表）](https://learn.microsoft.com/en-us/graph/api/todotask-list-attachments?view=graph-rest-1.0)
- [recurrencePattern](https://learn.microsoft.com/en-us/graph/api/resources/recurrencepattern?view=graph-rest-1.0)
- [recurrenceRange](https://learn.microsoft.com/en-us/graph/api/resources/recurrencerange?view=graph-rest-1.0)
- [Delta query](https://learn.microsoft.com/en-us/graph/delta-query-overview)
- [Graph throttling](https://learn.microsoft.com/en-us/graph/throttling)
- [JSON batching](https://learn.microsoft.com/en-us/graph/json-batching)
- [OAuth 2.0 device authorization grant](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-device-code)
- [Moving from Microsoft To Do to Microsoft Planner](https://support.microsoft.com/en-us/planner/to-do-to-planner)
