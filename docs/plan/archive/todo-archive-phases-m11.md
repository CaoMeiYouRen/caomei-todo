# M11 本地数据生命周期与备份恢复补强归档

> 阶段：M11 │ 状态：已归档（4 / 4） │ 日期：2026-12-30
> 规划：[路线图 §15](../../design/04-roadmap.md#15-m11-本地数据生命周期与备份恢复补强) · 验收：[M11 验收](../../audits/2026-12-30-m11-acceptance.md)

## 阶段结果

| 主线 | 结果 | 主要交付 |
| --- | --- | --- |
| M11.1 备份恢复与清理残余补完（K8.1） | 1 / 1 已闭环 | `148cbf9`：独立 `AVATARS_DIR` / `ARTIFACTS_DIR` sidecar 与 manifest 向后兼容、0600/0700 权限 fail-closed、恢复校验 / `--force` 回滚、`files.skipped` 告警退出码 2、目录空串回退 |
| M11.2 change_log 保留清理（K8.2） | 1 / 1 已闭环 | `cad71ce`、`75ceab6`：`CHANGE_LOG_RETENTION_DAYS` 90 天保留、分批单事务幂等清理、`truncated` 精确探测、tick 审计与日志、`idx_change_log_at` migration、410 契约回归 |
| M11.3 提醒投递记录分页（K8.3 / B26） | 2 / 2 已闭环 | `a07eb92`：双来源（`reminder_fires` + `reminder_test_logs`）UNION ALL 分页 API（page/limit 默认 1/20、最大 50、非法 400、跨用户隔离）、设置页加载更多 / 加载态 / 空态 / 错误态与 zh-CN / en-US 文案 |

## Review Gate 与质量门

- 批 1 K8.1（`148cbf9`）：Review Gate deep Pass（0 blocker）；`scripts/backup-database.mjs`、`scripts/restore-database.mjs`、维护者 CLI 与单测通过。
- 批 2 K8.2（`cad71ce` / `75ceab6`）：R1 规划载体同步问题 Reject（代码无 blocker）→ 修复后 R2 / R3 deep Pass；`tests/unit/sync/change-log-retention.spec.ts` 7 用例通过。
- 批 3 K8.3 / B26（`a07eb92`）：R1 因缺 UI V3 证据 Reject → 补齐 UI 审计与最终 E2E 后 R2 deep Pass；`tests/unit/reminders/test-reminder.spec.ts` 与 `tests/e2e/settings.spec.ts`（Chromium 5 passed）通过。
- 安全专项：`security-guardian` deep Pass，见 [安全摘要](../../audits/2026-12-30-security-m11-lifecycle.md)；UI 专项：`ui-validator` Pass，见 [UI 审计摘要](../../audits/2026-12-30-ui-m11-deliveries-pagination.md)。
- 最终质量门：实现阶段 `pnpm check` exit 0（108 单测文件 / 667 tests、integration 3 文件 / 14 tests、lint / css / md / typecheck / build / smoke / plan / audit / ai 全绿；日志 `artifacts/review-gate/2026-12-30-m11-final-check.log`）；收口文档树 `pnpm check` exit 0（`artifacts/review-gate/2026-12-30-m11-closure-check.log`）；Chromium settings E2E 5 passed。
- 收口为纯文档 / 规划归档（不改运行代码 / 依赖 / DB / `AGENTS.md`）；独立 code-reviewer 文档 Review Gate 复核记录见 `artifacts/review-gate/2026-12-30-m11-closure.md`（gitignored）。

## 遗留载体

| 遗留 | 载体 |
| --- | --- |
| K3–K7 / 外部环境 / 真机 / 凭据候选（B03 / B15 / B17 / B18 / B19 / B25 / B27 等） | [Backlog](../backlog.md)（未授权，不自动启动） |
| K1.3 残余：`target` 旧邮箱输出、同 owner 重复背景 key 计数偏差 | 后续评估（不在 M11 范围） |
| UI 审计 deferred：UI-W01（SSR 首帧加载态瞬态）、UI-S02（发送测试重载无 loading 反馈）、UI-S04（768 触摸按钮高度继承 caomei-ui 基线）与测试投递标题本地化 | [UI 审计摘要](../../audits/2026-12-30-ui-m11-deliveries-pagination.md) / 后续授权 |
| K8.1 / K8.2 / K8.3 / B26 | 随 M11 闭环归档，不再在 Backlog 复写 |

> 历史正文说明：下方原始阶段正文保留启动与执行期口径；最终结果以 [M11 验收](../../audits/2026-12-30-m11-acceptance.md) 为准。

---

# 当前阶段待办

> 版本：v19.1 │ 日期：2026-12-30
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../../standards/planning.md)。

## 当前状态

**M11 本地数据生命周期与备份恢复补强：进行中（4 / 4）。** 用户 2026-12-30 人工回答选择 **A + B26（K8 含提醒投递记录分页）**，授权按 [2026-12-30 下一阶段规划草案](../drafts/2026-12-30-next-stage-planning.md) 登记 M11；K3–K7、外部环境 / 真机 / AI / 多实例类候选仍未授权、不启动。M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收归档（6 / 6），见 [M10 验收](../../audits/2026-12-26-m10-acceptance.md) 与 [M10 归档](./todo-archive-phases-m10.md)。

- 授权与裁定（2026-12-30）：N1 选择 A + B26：K8.1 备份 / 恢复与自定义媒体目录补完、K8.2 `change_log` 90 天保留清理、K8.3 / B26 提醒投递记录分页；N3 未提供外部环境 / 真机 / 凭据（K3 / K4 留 Backlog）；N4 保持 SQLite 单实例；N5 暂缓 K5、K7；N6 小容量阶段 4 个原子切片、2–5 人日（计划 5 人日），单条目 ≤10 个代码文件 / ≤800 行新增。
- 当前进度（2026-12-30）：M11.1.1、M11.2.1、M11.3.1、M11.3.2 全部已完成并经独立 Review Gate Pass（批 1 `148cbf9`、批 2 `cad71ce` / `75ceab6`、批 3 `a07eb92`）；UI 专项审计与安全摘要已落盘（[UI 摘要](../../audits/2026-12-30-ui-m11-deliveries-pagination.md) · [安全摘要](../../audits/2026-12-30-security-m11-lifecycle.md)）；`pnpm check` 与 Chromium settings E2E 通过；阶段验收归档待用户确认。
- 安全 / 数据红线：备份 / 恢复与清理仅以合成 fixture 测试；不读取真实任务 / 邮件 / token；删除仍为软删除 + 可恢复；变更日志清理只按时间保留策略删除过期行，不新增服务端 cursor 状态；不自动发布，本轮不自动 `git push`。
- 范围边界：只做 K8.1 / K8.2 / K8.3（B26）；K3（跨机 / 72h soak）、K4（真机 / 外部凭据）、K5（AI / MCP 实用化）、K6（多实例 / Postgres）、K7（管理后台 / SMTP / 低优先 UI）与 K1.3 残余中明确的 `target` 旧邮箱输出、同 owner 重复背景 key 计数偏差不纳入本轮，继续留 [Backlog](../backlog.md) / 后续评估。

## 1. 阶段目标与边界

- **目标**：在无外部环境下补齐近期交付暴露的本地数据保留与备份恢复缺口，降低恢复失败与不可逆数据清理风险，并补齐提醒投递记录双来源分页。
- **范围内**：M11.1 K8.1 备份 / 恢复纳入独立 `AVATARS_DIR` / `ARTIFACTS_DIR`、manifest 向后兼容、备份 0600/0700 权限与 `chmod` 失败不静默、`user:delete --purge` 的 `files.skipped` 告警；M11.2 K8.2 `change_log` 90 天按时间保留清理与配置边界；M11.3 K8.3 / B26 提醒投递记录（`reminder_fires` + `reminder_test_logs`）双来源分页 API 与设置页 UI。
- **范围外**：K3–K7 与环境类 / 真机 / 外部凭据；K1.3 输出 `target` 保留旧邮箱与同 owner 重复背景 key 计数偏差（留待后续评估）；附件内容下载；多实例 / Postgres / MySQL / 原生壳层；自动发布或未经用户要求的 `git push`。
- **依赖**：现有 `scripts/backup-database.mjs` / `scripts/restore-database.mjs`、`server/services/users/cleanup.ts` / `purge.ts`、`scripts/user-maintenance.ts`、`server/services/reminders/tick.ts` / `maintenance.ts` / `test.ts`、`server/api/reminders/deliveries.get.ts`、`components/settings-notifications.vue`；无新增运行时依赖。
- **环境要求**：本地 Node / `tsx`；隔离临时 SQLite 与合成 fixture；真实 Chromium（既有 Playwright 环境）用于设置页分页验证；不读取真实数据 / token。
- **新增依赖**：无。

## 2. 启动门槛

| 编号 | 门槛 | 状态 | 约束 |
| --- | --- | --- | --- |
| G-M11-1 | 阶段范围 / 启动授权（N1） | 已确认（2026-12-30） | 用户人工回答选择 A + B26：K8.1 + K8.2 + K8.3 / B26；K3–K7 不授权 |
| G-M11-2 | 容量与切片上限（N6） | 已确认 | 4 个原子切片、2–5 人日（计划 5 人日）；单条目 ≤10 个代码文件 / ≤800 行新增；小容量阶段经用户确认 |
| G-M11-3 | 安全与隐私边界 | 已确认 | 仅合成 fixture；不读真实数据 / token；备份 / 恢复与清理改动须独立 Review Gate（含安全视角） |
| G-M11-4 | 架构与环境边界（N3 / N4 / N5） | 已确认 | 保持 SQLite 单实例；不启 Postgres / MySQL / 原生壳层；无外部设备 / 凭据；不启动 AI / MCP 实用化与无触发候选 |
| G-M11-5 | Git 与发布 | 已确认 | 本轮不自动 push / 发布；推送需用户明确授权；Conventional Commits + husky，禁止 `--no-verify` |

## 3. 进度表

> 容量列 = 计划人日 → 实际 commits；未开工时实际为 0。只有 Review Gate Pass 的条目计入完成数。

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
| M11.1 备份恢复与清理残余补完（K8.1） | 1 / 1 | 已完成 | `148cbf9` | Review Gate Pass | 计划 2 → 1 |
| M11.2 change_log 保留清理（K8.2） | 1 / 1 | 已完成 | `cad71ce`、`75ceab6` | Review Gate Pass | 计划 1 → 1 |
| M11.3 提醒投递记录分页（K8.3 / B26） | 2 / 2 | 已完成 | `a07eb92` | Review Gate Pass | 计划 2 → 1 |

- 容量门槛：4 条、2–5 人日（计划 5 人日；草案粗估含 B26 共 2–5 人日，单条目 ≤10 个代码文件 / ≤800 行新增）。

## 4. 主线与原子条目

### M11.1 备份恢复与清理残余补完（K8.1）

- **目标**：补齐本地备份 / 恢复对独立 `AVATARS_DIR` / `ARTIFACTS_DIR` 的覆盖、备份集权限与清理告警缺口，不改变向后兼容恢复能力。
- **优先级**：P1（K8.1 4/3；近期 K1.3 清理与 M6.3.1 本机恢复暴露的缺口）。
- **范围**：M11.1.1 备份 / 恢复纳入独立头像与产出物目录并保持旧 manifest 向后兼容、备份 0600/0700 权限与 `chmod` 失败不静默、`user:delete --purge` 的 `files.skipped` 告警。
- **验收标准**：
  1. 合成 fixture 在默认与自定义目录配置下生成备份集并能恢复到独立目录，数据库计数与附件 / 背景 / 头像 / 产出物文件数与 manifest 一致；旧格式 manifest 仍可恢复；
  2. 备份集与目录权限为 0600/0700，`chmod` 失败 fail-closed 不静默；`files.skipped > 0` 给出明确告警 / 非零退出；
  3. 目标已存在 / 恢复中途故障 / WAL sidecar 场景下失败不污染目标；`pnpm check` 全绿，独立 Review Gate（安全视角）Pass。
- **不做什么**：不做跨机器备份恢复（B15 / K3）；不清理 `target` 旧邮箱与重复背景 key 计数偏差；不触碰真实用户数据。
- **依赖**：`scripts/backup-database.mjs`、`scripts/restore-database.mjs`、`scripts/user-maintenance.ts`、`tests/unit/scripts/restore-database.spec.ts`、`tests/unit/attachments/cleanup-backup.spec.ts`、`tests/unit/scripts/user-maintenance-cleanup.spec.ts`。
- **交付物**：备份 / 恢复脚本与 CLI、清理告警调整、合成 fixture 单测、[备份与本机恢复](../../design/13-backup-restore.md) 与 [维护者 CLI 指南](../../guides/user-maintenance.md) 同步。
- **风险与缓解**：改变备份集布局破坏旧备份 → 新增字段保持可选，缺少字段时按旧格式恢复；权限失败阻断 → 在临时产物阶段收紧权限并失败回滚；误判 `files.skipped` 影响既有流程 → 现有用例回归 + 明确告警文案。

#### M11.1.1 备份 / 恢复与清理边界补完（K8.1）

- **状态**：已完成（2026-12-30 Review Gate Pass；提交 `148cbf9`）。
- **目标**：`backupDatabase` / `restoreDatabase` 覆盖独立配置的 `AVATARS_DIR` 与 `ARTIFACTS_DIR` `file` 产出物目录且兼容旧 manifest；备份脚本自行将数据库 / manifest 收紧为 0600、目录 0700 且 `chmod` 失败不静默；`user:delete --purge` / `--anonymize` 对 `files.skipped > 0` 给出明确告警 / 非零退出。
- **验收标准**：
  1. 自定义 `avatarsDir` / `artifactsDir` 备份生成独立产物目录并在恢复后重建，文件数与 manifest 一致且内容可读；默认头像位于 `ATTACHMENTS_DIR/avatars` 时不重复复制，缺少新字段的旧 manifest 仍可恢复；
  2. 备份产物权限实测为 0600 / 0700，失败注入 `chmod` 失败时整体失败且不留下半成品；`files.skipped > 0` 时 CLI 输出明确错误并返回非零退出码；
  3. 失败注入（rename 失败）回滚全部已提交产物，既有成功 / 回滚测试不回归；文档同步权限与文件跳过边界；`pnpm check` 全绿。
- **交付物**：`scripts/backup-database.mjs`、`scripts/restore-database.mjs`（含 `.d.mts`）、`scripts/user-maintenance.ts`、对应单测、`docs/design/13-backup-restore.md`、`docs/guides/user-maintenance.md`。
- **依赖**：现有备份 / 恢复脚本与单测；无新增依赖。

### M11.2 change_log 保留清理（K8.2）

- **目标**：在提醒 tick 维护路径按架构 §6.3 的 90 天保留策略清理过期 `change_log` 行，环境变量可配置保留天数与下限，失败只告警不阻塞 tick。
- **优先级**：P1（K8.2 4/2；M9 技术残余）。
- **范围**：M11.2.1 清理实现、配置边界、tick 接入、审计与测试。
- **验收标准**：
  1. 早于保留期 cutoff 的行物理清理、保留期内与新行保留；过期 cursor `pull` 返回 410 与 snapshot 恢复路径回归通过；
  2. 非法配置回退默认、低于下限按最短保留期处理，服务端时间注入单测覆盖；清理失败只记录告警、不阻塞 tick；
  3. 架构 / 部署 env 文档同步；`pnpm check` 全绿。
- **不做什么**：不新增服务端 cursor 状态；不改变同步协议 410 语义；不清理保留期内行。
- **依赖**：`server/services/sync/change-log.ts`、`server/services/reminders/tick.ts`、`shared/validation/env.ts`、`tests/unit/reminders/tick.spec.ts`、`tests/unit/sync/sync-service.spec.ts`。
- **交付物**：清理函数与 tick 接入、env schema、单测、文档同步。
- **风险与缓解**：误删未同步事件 → 最短保留期下限 + 时间注入单测 + 既有 410 契约回归；清理失败影响投递 → try/catch 仅告警，沿用既有清理模式。

#### M11.2.1 change_log 90 天保留清理与配置边界（K8.2）

- **状态**：已完成（2026-12-30 Review Gate Pass；提交 `cad71ce`、`75ceab6`）。
- **目标**：按时间保留策略清理过期 `change_log`，支持 `CHANGE_LOG_RETENTION_DAYS`（默认 90、最短 7 天），在 tick 中接入并写审计计数。
- **验收标准**：
  1. 过期行被删除、保留期内行保留，服务端时间注入单测可复算；
  2. 非法 env 值回退 90、低于 7 按 7 处理；清理失败只告警不阻塞 tick，其他清理与投递路径继续执行；
  3. `pull` 过期 cursor 410 契约回归通过；`pnpm check` 全绿。
- **交付物**：`server/services/sync/change-log.ts`、`server/services/reminders/tick.ts`、`shared/validation/env.ts`、单测、文档同步。
- **依赖**：现有同步日志表与维护测试；无新增依赖。

### M11.3 提醒投递记录分页（K8.3 / B26）

- **目标**：把提醒投递记录（`reminder_fires` 真实任务 + `reminder_test_logs` 测试日志合并）从固定 20 条改为可翻页 / 加载更多，双来源合并去重、稳定排序、非法参数 400。
- **优先级**：P2（B26 2/1，TBD 后续分页）。
- **范围**：M11.3.1 服务端双来源分页 API / 服务与测试；M11.3.2 设置页分页 / 加载更多 UI 与 Chromium 验证。
- **验收标准**：
  1. API 支持 `page` / `limit` 参数并校验（非法参数 400、最大每页上限、空页合法返回），双来源合并去重、排序稳定；
  2. 设置页可加载下一页 / 加载更多，空态与加载态清晰，现有投递记录展示不回归；
  3. 单测 / 集成测试与真实 Chromium 证据齐全；`pnpm check` 全绿，Review Gate Pass。
- **不做什么**：不改变投递记录数据结构与权限可见性；不引入新依赖；不扩大为投递记录筛选 / 搜索。
- **依赖**：`server/services/reminders/test.ts`、`server/api/reminders/deliveries.get.ts`、`components/settings-notifications.vue`、i18n 文案与单测 / E2E。
- **交付物**：分页服务与 API、设置页 UI 与文案、单测与 E2E / Chromium 证据。
- **风险与缓解**：双来源合并分页重复 / 漏项 → 稳定排序键（at desc + source + id）、去重与边界单测；API 返回结构变化影响旧调用 → 同步更新 UI 与测试；UI 长列表布局 → 保留限高滚动并加加载更多按钮，亮暗 / en-US 文案同步。

#### M11.3.1 提醒投递记录双来源分页 API（K8.3 / B26）

- **状态**：已完成（2026-12-30 Review Gate Pass；提交 `a07eb92`）。
- **目标**：新增提醒投递记录分页服务与 API（`page` / `limit`），双来源合并去重、稳定排序并校验参数。
- **验收标准**：
  1. 返回 `{ items, page, limit, total, hasMore }`（或兼容包装），`items` 顺序稳定且无重复，跨页不重不漏；
  2. `page` / `limit` 非法（非整数、越界）返回 400 且不泄露内容；空页返回空数组不报错；默认参数兼容现有 20 条上限；
  3. 服务层单测覆盖双来源合并、去重、排序、空页、最大页与默认参数；`pnpm check` 全绿。
- **交付物**：`server/services/reminders/test.ts`、`server/api/reminders/deliveries.get.ts`、`shared/validation/reminders.ts`（如需）、`tests/unit/reminders/test-reminder.spec.ts`。
- **依赖**：现有 `listReminderDeliveries` 与可见列表过滤；无新增依赖。

#### M11.3.2 设置页投递记录分页 UI（K8.3 / B26）

- **状态**：已完成（2026-12-30 Review Gate Pass；提交 `a07eb92`；UI 专项 [审计摘要](../../audits/2026-12-30-ui-m11-deliveries-pagination.md)）。
- **目标**：设置页通知区投递记录支持加载更多 / 翻页，提供加载态、空态与错误处理，同步 zh-CN / en-US 文案。
- **验收标准**：
  1. 首次加载 20 条，存在更多时可点击加载下一页并追加且无重复；加载中禁用 / 显示 loading，失败保留已加载内容并给出提示；
  2. 空记录显示空态；亮 / 暗主题、桌面与移动视口无溢出 / 截断，真实 Chromium 交互证据留存；
  3. 既有设置页 E2E / 投递记录展示断言通过；`pnpm check` 全绿。
- **交付物**：`components/settings-notifications.vue`、i18n 文案、E2E / Chromium 证据。
- **依赖**：M11.3.1 分页 API；无新增依赖。

## 5. 相关文档

- [阶段路线图索引](../roadmap.md)
- [Backlog](../backlog.md)
- [下一阶段规划草案（2026-12-30）](../drafts/2026-12-30-next-stage-planning.md)
- [规划规范](../../standards/planning.md)
- [M10 验收](../../audits/2026-12-26-m10-acceptance.md) · [M10 归档](./todo-archive-phases-m10.md)
- [M10 路线图](../../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)

## 6. 追加临时待办（2026-12-29 用户授权，已完成）

| 条目 | 状态 | 提交 | 审计 / 证据 |
| --- | --- | --- | --- |
| K1.3 匿名化 / 物理清理（两阶段清理） | 已完成 | `54a71ca`、`6628bfa` | security R2/R3 Pass、code-reviewer R2/R3 Pass；见 [安全摘要](../../audits/2026-12-29-security-user-maintenance-cleanup.md) |
| gotoHydrated 迁移（裸 goto 首次交互 + reload 等待） | 已完成 | `6f97874`、`555a2fb`、`d99fab1` | G1–G3 Review Gate Pass；Chromium 定向复跑；见 [E2E 清单](../../standards/e2e-known-skips.md#5-ssr-hydration-与交互时机) |

> 两项均为 [规划规范 §7 D](../../standards/planning.md#7-中途发现事项) 的用户授权追加，不占阶段编号。
