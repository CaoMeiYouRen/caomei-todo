# 下一阶段规划评估（2026-12-30）

> 版本：v0.3 │ 日期：2026-12-31 │ 状态：**M11 已验收归档（4 / 4，2026-12-30）；2026-12-31 用户裁定见[新草案](./2026-12-31-next-stage-planning.md)：K3 取消、K4 延后、K5 拆分独立设计、K6 多实例延后并先评估 PostgreSQL+MySQL 兼容、K7 三者关系待评估；本文件为历史评估快照**
> 后续裁定：[2026-12-31 下一阶段规划评估与用户裁定](./2026-12-31-next-stage-planning.md)
> 口径：本文基于 2026-12-30 仓库现状，重新盘点 2026-12-25 草案的 K3–K7、B26 后置、环境类残余与 2026-12-29 追加交付后的剩余项；**K1–K7 沿用草案代号，新增候选使用 K8 代号，均非正式阶段**。
> 历史快照说明：以下 §1–§7 为 2026-12-30 评估时口径（当时 M11 尚未登记）；M11（组合 A + B26）已按用户决策登记、实施并于 2026-12-30 验收归档（4 / 4），最终结果见 [M11 验收](../../audits/2026-12-30-m11-acceptance.md) 与 [M11 归档](../archive/todo-archive-phases-m11.md)；K3–K7 仍未授权。
> 关联：[规划规范](../../standards/planning.md) · [Backlog](../backlog.md) · [当前待办](../todo.md) · [M10 验收](../../audits/2026-12-26-m10-acceptance.md) · [M9 验收](../../audits/2026-12-25-m9-acceptance.md) · [K1.3 清理安全摘要](../../audits/2026-12-29-security-user-maintenance-cleanup.md) · [上一版草案](./2026-12-25-next-stage-planning.md)

## 1. 摘要与推荐

- **推荐组合（方案 A：本地可自动推进的数据生命周期与恢复收口）**：以 **K8 本地数据生命周期与备份恢复补强**为核心（K8.1 本地备份 / 恢复与自定义媒体目录边界、K8.2 `change_log` 90 天保留清理、K8.3 可选 B26 提醒投递记录分页），预计 **1.5–3.5 人日**（含 K8.3 / B26 0.5–1.5 人日为 2–5 人日），无外部设备 / 凭据 / 长期实例依赖；可在用户授权登记后按现有阶段规范自动推进。
- **条件方案（方案 B）**：用户提供环境后启动 **K3（B15 跨机器备份 / 恢复 + B17 72h soak）** 与 **K4（B03 / B18 / B25 / B27 / B19 真机与互操作验收）**；无环境时保持 Backlog，不伪造验收。
- **不推荐本轮启动**：K5（AI / MCP 实用化，缺真实宿主 / LLM 预算与密钥）、K6（多实例 / Postgres，需用户改变 N4 SQLite 单实例边界，13–23+ 人日）、K7（管理后台 / 邮件自助 / 低优先 UI，触发条件未出现）；B23 / B16 / B22 / B39 / B40 等维持未授权候选。
- **明确排除与保留**：不启动实现、不创建阶段编号、不修改 `todo.md` 当前阶段与 `backlog.md` 状态；B26 是否随 K8 一并纳入由用户决定；B09 / B10 能力已由 caomei-ui 1.8.0 / 1.9.0 覆盖，建议由用户决定关闭或留观察（本轮不改 Backlog 状态）。
- **需用户裁定**：范围组合（A / B / C / D / E）、K8 具体切片（含 B26 是否纳入）、是否提供 K3/K4 外部环境与凭据、是否维持 N4 SQLite 单实例、是否推迟 K5/K7、B09/B10 候选处置。裁定后再按 [规划规范](../../standards/planning.md) 登记阶段与容量。

## 2. 事实基线（可复算，2026-12-30）

| 项 | 当前事实 | 来源 / 备注 |
| --- | --- | --- |
| 仓库 / 分支 | `master`，除本草案外无未提交改动；HEAD = `origin/master` = `de40f6a`（2026-12-29 后合入 `921e994` / `de40f6a` 两个依赖 bump） | `git status` / `git log`（本次只读核验） |
| 已完成阶段 | M0–M10 全部验收归档；M10 6 / 6（K1 维护者 CLI + K2 测试基建与 B13 文案回归） | [M10 验收](../../audits/2026-12-26-m10-acceptance.md) · [M10 归档](../archive/todo-archive-phases-m10.md) |
| 2026-12-29 用户授权追加 | K1.3 匿名化 `54a71ca` + 物理清理 `6628bfa`（安全 / Review 均 Pass）；gotoHydrated 迁移 `6f97874` / `555a2fb` / `d99fab1`（Review Pass，裸 goto 首次交互及 reload 等待已迁移）；已推送并 CI 全绿 | [K1.3 清理安全摘要](../../audits/2026-12-29-security-user-maintenance-cleanup.md) · [待办 §3](../todo.md) · `git log` |
| 依赖与运行环境 | caomei-ui `^1.9.1`；Node engines `^22.13.0 \|\| >=24`；近期依赖 bump `tar 8.2.3` / `node-forge 1.5.0` 已合入 | `package.json`、`git log` |
| 最近质量门 | 2026-12-29 最终 `pnpm check` 通过（107 测试文件 / 651 单测、integration 3 文件 / 14 测试；build / smoke / 文档门禁全绿）；E2E 定向 G1–G3 17 / 17 / 16 passed | `artifacts/review-gate/2026-12-29-k13-final-check.log` |
| 2026-12-29 后残余 | K1.3 清理备份不覆盖独立 `AVATARS_DIR` / `ARTIFACTS_DIR` 文件产出物（文档化为人工前置）；`files.skipped` 不告警、`chmod` 失败静默、输出 `target` 保留旧邮箱、同 owner 重复背景 key 计数偏差；未做真实停机恢复演练 / Windows / WAL 并发压测。其中 `AVATARS_DIR` / `ARTIFACTS_DIR`、`files.skipped`、`chmod` 纳入 K8.1；`target` 保留旧邮箱与重复背景 key 计数偏差不在 K8.1 范围，留待后续评估 | [K1.3 安全摘要](../../audits/2026-12-29-security-user-maintenance-cleanup.md) §5 |
| M9 / M10 技术残余 | SSE 单实例内存事件总线；`change_log` 90 天自动清理未实现（架构已声明 90 天保留与 cursor 410 语义）；附件内容下载未实现；真机 / iOS 安全区 / 真实软键盘 / 触摸惯性未验收 | [M9 验收](../../audits/2026-12-25-m9-acceptance.md) §4 · [架构 §6.3](../../design/02-architecture.md) |
| Backlog 现状 | B03 / B08 / B09 / B10 / B15 / B16 / B17 / B18 / B19 / B21 / B22 / B23 / B25 / B26 / B27 / B39 / B40 维持未授权；B26 后置仍在表 | [Backlog](../backlog.md) |
| 既有裁定 | N4 保持 SQLite 单实例、不启 Postgres / MySQL / 原生壳层；N5 暂缓 K5；K3/K4 环境类未提供 | [2026-12-25 草案](./2026-12-25-next-stage-planning.md) §6 |

## 3. 候选池与优先级重排

> 重要 / 紧急与象限沿用 [规划规范 §4](../../standards/planning.md)；估算为业余时间口径，仅用于容量决策，不构成启动授权。

| 代号 | 候选（来源） | 重要 | 紧急 | 象限 / 建议 | 估算 | 外部依赖 | 状态 |
| --- | --- | :-: | :-: | --- | --- | --- | --- |
| **K8.1** | **备份 / 恢复与自定义媒体目录补完**（K1.3 残余 + B15 本地部分 + M6.3.1 备份恢复） | 4 | 3 | 计划 | 1.0–2.0 人日 | 无（合成 fixture；跨机仍归 B15/K3） | 新增候选 |
| **K8.2** | **`change_log` 90 天保留清理**（M9 技术残余 / 架构 §6.3 声明） | 4 | 2 | 计划 | 0.5–1.5 人日 | 无 | 新增候选 |
| **K8.3** | **B26 提醒投递记录分页**（现有 Backlog，后置） | 2 | 1 | 暂缓（可选并入 K8） | 0.5–1.5 人日 | 无 | 后置候选 |
| K3.1 | B15 跨机器备份 / 恢复演练 | 4 | 2 | 计划（条件） | 0.5–1.5 人日 + 环境 | 两台机器 / 目标实例 | 未授权 / 阻塞环境 |
| K3.2 | B17 72 小时提醒 soak 与部署观测 | 4 | 2 | 计划（条件） | 0.5–1 人日 + 72h 等待 | 长期实例 / `CRON_SECRET` | 未授权 / 阻塞环境 |
| K4.1 | B03 真机验收（iOS `dvh` / 软键盘 / Android 触摸惯性 / 拖拽 / 捏合） | 4 | 3 | 计划（条件） | 0.5–1 人日 | iPhone / Android 真机 | 未授权 / 阻塞环境 |
| K4.2 | B25 iOS 主屏验收与通知能力 | 4 | 2 | 计划（条件） | 0.5–1 人日 | iPhone + HTTPS | 未授权 / 阻塞环境 |
| K4.3 | B18 真实 Web Push / 桌面 Chrome / 锁屏到达 | 4 | 2 | 计划（条件） | 0.5–1 人日 | HTTPS / VAPID / 设备 | 未授权 / 阻塞环境 |
| K4.4 | B27 第三方 ICS 验收（Thunderbird / Apple 提醒） | 4 | 2 | 计划（条件） | 0.5 人日 | 第三方客户端 | 未授权 / 阻塞环境 |
| K4.5 | B19 外部通道实发（可选） | 3 | 2 | 暂缓 | 0.25–0.5 人日 | 通道凭据 | 未授权 / 暂缓 |
| K5.1 | B21 真实 MCP 宿主联调（Claude Desktop / Cursor） | 3 | 2 | 计划（条件） | 1–2 人日 | 真实宿主 | 未授权 / 暂缓 K5 |
| K5.2 | B22 真实 LLM 运行时与多模型路由 | 3 | 2 | 暂缓 | 4–8 人日 | provider / 预算 / 密钥 | 未授权 / 暂缓 K5 |
| K6.1 | K6 Postgres 可移植路径（+ B23 多实例） | 3 | 1 | 暂缓 | 13–23+ 人日 | 多实例需求 / DB 服务 / 改动 N4 | 未授权 / 需架构变更 |
| K6.2 | K6 MySQL / OIDC / S3 / 壳层 / CalDAV 评估 | 2 | 1 | 暂缓 | 4–7（MySQL 条件）+ 1–3 评估 | 条件 / 单独授权 | 未授权 |
| K7 | B39 管理后台 / B40 邮件自助 / B16 CalDAV / B08–B10 UI | 2–3 | 1–2 | 暂缓 | 5–14+ 人日 | SMTP / 开放注册 / 用户重提 / 上游 | 未授权 / 触发未出现 |

## 4. 候选详情（目标 / 范围 / 验收 / 依赖 / 风险与停止条件）

### K8 本地数据生命周期与备份恢复补强（推荐核心）

- **目标**：在无外部环境下补齐近期交付暴露的本地数据保留与备份恢复缺口，降低恢复失败和不可逆数据清理风险；不改变「默认软删除 + 可恢复」与 SQLite 单实例边界。
- **优先级 / 容量**：K8.1 + K8.2 合计 1.5–3.5 人日；含 K8.3/B26 0.5–1.5 人日则 2–5 人日；建议 3–5 个原子切片，每片 ≤10 文件 / ≤800 行新增。
- **K8.1 备份 / 恢复与自定义媒体目录补完**
  - **已有基线（不重复实现）**：`restore-database.spec.ts` 已覆盖独立目录恢复、manifest / 表计数（`dbRows.steps`）、附件与背景文件恢复、路径越界拒绝、目标存在拒绝且字节不变、`--force` 保留旧目标、WAL sidecar、换入失败回滚；`cleanup-backup.spec.ts` 已覆盖 K1.3 备份集生成与失败注入回滚。manifest 的 `attachments` / `backgrounds` 计数不一致与目录缺失拒绝、独立 `AVATARS_DIR` / `ARTIFACTS_DIR` 仍属缺口。
  - **真实缺口（范围）**：`backupDatabase` / `restoreDatabase` 对独立 `AVATARS_DIR`（位于 `ATTACHMENTS_DIR` 外）与 `ARTIFACTS_DIR` `file` 产出物给出可验证方案（扩展 manifest 并保持向后兼容，或显式 fail-closed + 文档前置）；备份脚本自身的 0600/0700 权限收紧（当前仅在 `scripts/user-maintenance.ts` 的 `tightenBackupPermissions` 处理）；`user:delete --purge` 清理残余的 `files.skipped` 告警（当前 `files.skipped > 0` 不计失败）与真实路径说明；补齐上述缺口的合成 fixture 与回归测试。
  - **可证伪验收**：
    1. 合成 fixture 在默认与自定义目录配置下生成备份集并恢复到独立目录，数据库计数与附件 / 背景 / 头像（及声明纳入的产出物）文件数量与 manifest 一致；未使用 `--force` 时拒绝覆盖且原目标字节不变；
    2. 备份集文件与目录权限在支持平台为 0600/0700，`chmod` 失败不再静默；`user:delete --purge` 在 `files.skipped > 0` 时给出明确告警 / 失败判定，原有测试回归通过；
    3. 备份集 / manifest 向后兼容边界与文档说明清晰，`pnpm check` 通过，独立 Review Gate（安全视角）Pass。
  - **依赖**：`scripts/backup-database.mjs`、`scripts/restore-database.mjs`、现有 `restore-database.spec.ts`、K1.3 备份/清理测试；无外部依赖。
  - **风险 / 停止条件**：改变备份集布局可能破坏旧备份恢复 → 必须向后兼容或增加版本字段，旧格式失败 fail-closed；如要求实际跨机 / 真实用户数据演练 → 停止并转 B15/K3 等用户环境，不能用合成测试冒充。
- **K8.2 `change_log` 90 天保留清理**
  - **范围**：在提醒 tick 维护路径按架构 §6.3 的 90 天保留策略，按时间清理早于保留期 cutoff 的 `change_log` 行（环境变量可配置保留天数与下限），记录清理计数 / 审计告警；保留期内行不清理；不新增服务端 cursor 状态，维持现有「cursor 早于最老记录时 `pull` 返回 `410` → 客户端 snapshot」契约（已有 `server/services/sync`、`tests/unit/sync/sync-service.spec.ts` 与 `tests/e2e/sync-recovery.spec.ts` 覆盖，需回归不破坏）。
  - **可证伪验收**：
    1. 早于保留期 cutoff 的行被物理清理、保留期内行与新行保留；现有过期 cursor 410 与 snapshot 恢复路径回归通过；
    2. 配置边界（非法值回退默认、最短保留期）与服务端时间注入单测覆盖；清理失败只记录告警、不阻塞 tick；
    3. 架构 §6.3 / 部署 env 文档同步；`pnpm check` 与集成测试通过，Review Gate Pass。
  - **依赖**：`server/services/reminders/tick.ts`、`server/services/sync`、`shared/validation/env.ts`、测试；无外部依赖。
  - **风险 / 停止条件**：误删未同步事件会破坏增量同步 → 保留期下限与 dry-run 计数测试先行；若客户端需要超过 90 天离线续传，先由用户调整保留策略再实现。
- **K8.3 B26 提醒投递记录分页（可选并入）**
  - **范围**：提醒投递记录 API（`reminder_fires` 真实任务提醒 + `reminder_test_logs` 测试日志两个来源合并排序后取前 20 条）增加 `page` / `limit`（或跨源 cursor）分页与边界校验（去重、稳定排序、空页 / 非法参数 400 / 最大每页上限）；UI 列表分页或加载更多，保留现有 20 条上限兼容或迁移说明。
  - **可证伪验收**：双来源合并分页边界单测 / 集成测试（去重、稳定排序、空页、非法参数 400 且不泄露内容）；真实 Chromium 列表交互 + 空态 / 加载态；`pnpm check` 与 Review Gate Pass。
  - **依赖**：现有 `server/api/reminders/deliveries.get.ts` / `listReminderDeliveries` 与 UI；无外部依赖；若用户不要求可继续后置；若纳入建议按 0.5–1.5 人日重估（双来源跨源分页复杂度高于单表）。

### K3 跨机器备份 / 恢复与 72h soak（B15 + B17，条件候选）

- **目标**：在用户提供第二台机器 / 长期运行实例与 `CRON_SECRET` 时关闭环境类验收；无环境不启动、不伪造。范围与 2026-12-25 草案一致（K3.1 B15 跨机备份恢复；K3.2 B17 72h soak）；估算 1–2.5 人日 + 72 小时等待。
- **验收**：跨机恢复后核心表计数与附件 / 背景文件数与 manifest 一致，未 `--force` 拒绝覆盖，失败不污染目标；72h 证据连续、无重复 `fireId`、失败升级到 `awaiting_human` 可查；证据脱敏、`security-guardian` / 运维审查通过（沿用 [真实环境 runbook](../../guides/real-environment-runbook.md)）。
- **依赖 / 阻塞**：两台机器、长期实例、`CRON_SECRET`、操作时间窗；当前无环境 → 保持 Backlog。**风险 / 停止**：出现不一致先停机回滚；只有一台机器时最多做本地恢复回归，不标记跨机完成。

### K4 真机与互操作验收包（B03 + B18 + B25 + B27 + B19，条件候选）

- **目标**：在用户提供真机、HTTPS / VAPID、第三方客户端 / 外部通道凭据时，按 runbook 完成真机与互操作验收（真机不靠视口模拟替代）；估算 2–3.5 人日（不含可选 B19；B19 另 0.25–0.5 人日）+ 等待。
- **范围 / 验收**：B03 iOS `dvh` / 软键盘 / Android 触摸惯性 / 拖拽 / 捏合；B25 iOS 主屏与通知；B18 真实 Web Push / 桌面上门 / 锁屏到达；B27 Thunderbird / Apple ICS 导入；B19（可选）外部通道实发。每项给出 Pass / Fail、设备 / 浏览器版本、复现步骤与脱敏证据；无设备 / 凭据项标 blocked；token 不入库。
- **依赖 / 阻塞**：iPhone / Android / Windows、HTTPS + VAPID、Thunderbird / Apple、外部凭据；当前均未提供 → 保持 Backlog。**风险 / 停止**：无环境不启动；发现缺陷另估 1–3 人日，不夹带大改。

### K5 AI / MCP 实用化（B21 + B22，暂缓）

- **目标 / 范围**：仅在用户提供真实 MCP 宿主及可选 LLM provider / 预算 / 密钥时验证宿主工具发现与调用、scope 越权拒绝、幂等 / 审计、预算超限与失败转 `awaiting_human`；估算 5–10 人日（K5.1 1–2；K5.2 4–8）。
- **验收 / 依赖**：真实宿主可发现调用 7 工具、越权拒绝、审计可查；provider 可替换且密钥不入库 / 日志；无宿主 / provider 时仅有文档 / mock 不等于完成 B21/B22；当前无外部条件 → 暂缓、不启动。

### K6 多实例 / Postgres 路径（需架构变更，当前不做）

- **目标 / 范围**：仅在用户明确改变 N4（SQLite 单实例）并需要真实多实例 / 跨主机时做 Postgres P0–P3、MySQL 条件适配、B23 共享限流 / 审计分页；OIDC / S3 / 壳层 / CalDAV 仅评估。估算 13–23+ 人日（MySQL 另 4–7；评估 1–3；B23 另 1–3）。
- **验收 / 依赖 / 风险**：空库迁移 / 重启幂等、跨库核心流程集成、SQLite 默认零回归、并发 / 唯一冲突 / 备份恢复证据；需 DB 服务 / CI 与用户架构授权；与现有默认边界冲突，未明确需求不启动、不为“兼容”牺牲 SQLite 默认。

### K7 管理后台 / 邮件自助 / 低优先 UI（触发未出现，暂缓）

- **范围**：B39 最小管理后台（仅在开放注册 / 多人托管时评估，1–2 人日评估）、B40 邮件服务与账户自助（需 SMTP，2–4 人日）、B16 CalDAV（用户另行提出，1–3 人日评估）、B08 分组虚拟列表 + 拖拽（上游组合保证）、B09 ActionSheet 多档高度（1.8.0 已具备 `size` / `height`）、B10 全屏 Dialog（1.9.0 已提供 `maximizable`）。不纳入本轮容量；B09 / B10 建议由用户决定标记已具备能力或保留观察；B08 继续观察上游。
- **依赖 / 停止**：SMTP、开放注册 / 多用户、用户重提 CalDAV、caomei-ui 上游能力与三条刚需判据；未满足不启动，不因容量填充扩大范围。

## 5. 组合方案与推荐

| 组合 | 内容 | 粗估容量 | 外部依赖 | 价值 / 风险 | 推荐度 |
| --- | --- | --- | --- | --- | --- |
| **A（推荐）** | **K8 本地数据生命周期与备份恢复补强（K8.1 + K8.2；可选 K8.3/B26）** | 1.5–3.5 人日（含 B26 2–5） | 无设备 / 凭据 / 长期实例 | 补齐近期 K1.3 清理与 M9 技术残余；全部可自动推进、可用合成 fixture 验证；主要风险是备份格式兼容与 `change_log` 清理误删 | **推荐** |
| B（环境就绪优先） | K3（B15 + B17）+ K4（B03 / B18 / B25 / B27，可选 B19） | 3–6 人日 + 72h 等待（含 B19 另 0.25–0.5） | 两台机器 / 长期实例 / `CRON_SECRET` / 真机 / HTTPS / VAPID / 第三方 / 凭据 | 关闭真机与外部验收遗留；无环境即阻塞，不能伪造 | 条件推荐（用户提供环境后） |
| C（架构升级） | K6（Postgres / 多实例 + B23；按需评估 MySQL / OIDC / S3 / 壳层 / CalDAV） | 13–23+ 人日 | DB 服务 / 多实例需求 / 改动 N4 | 回报取决于真实多实例需求；与 SQLite 单实例默认冲突 | 不推荐现在启动 |
| D（AI / 管理后台） | K5（B21 + B22）+ K7（B39 / B40 / B16 / B08–B10） | 5–14+ 人日 | 真实 MCP 宿主 / LLM 预算密钥 / SMTP / 产品触发 | 外部依赖重或触发未出现 | 不推荐；保持暂缓 |
| E（最小增量） | 仅 K8.2 `change_log` 清理 + K1.3 备份边界小修 / B26 可选 | 1–2.5 人日 | 无 | 容量最小、降低数据风险；不解决 K3/K4 环境验收 | 次选（容量有限时） |

**推荐理由**：K1/K2/K1.3 与 gotoHydrated 已于 2026-12-26–29 完成并推送，当前无外部环境、无待处理的已确认缺陷或安全告警；继续推进 K3/K4 需外部资源、K5/K6 需产品 / 架构授权、K7 触发未出现。K8 只涉及仓库内代码 / 脚本 / 测试 / 文档，能在不触碰真实数据前提下关闭已有的备份恢复与日志保留声明差距，风险可控、验收可证伪，且为未来 B15 跨机演练与 K1.3 清理提供可靠本地基线。

## 6. 待用户拍板项（≤6）与前置阻塞

| 编号 | 决策点 | 建议默认 | 需要用户明确 |
| --- | --- | --- | --- |
| N1 | 下一阶段范围 / 组合 | **方案 A：K8 本地数据生命周期与备份恢复补强**（K8.1 + K8.2；K8.3/B26 可选） | 选择 A / B / C / D / E 或自定义组合；授权后先在 `backlog.md` 登记 K8.1 / K8.2（并同步 B26 状态），再按规划规范登记阶段与容量 |
| N2 | K8 范围与 B26 | 纳入 K8.1 + K8.2；B26 按容量可选后置 | 是否将 B26 纳入同阶段，或维持 Backlog 后置 |
| N3 | 外部环境 / 凭据 / 设备 | 暂无则 K3/K4 留 Backlog，不影响方案 A | 是否提供第二台机器、长期实例 + `CRON_SECRET`、真机、HTTPS + VAPID、Thunderbird / Apple、外部通道凭据中的任意项 |
| N4 | 架构边界 N4（SQLite 单实例） | 保持 SQLite 单实例；不启 Postgres / MySQL / 原生壳层；B23 / K6 不启动 | 如要启动 K6 / 多实例，需明确改变 N4 并授权 K6（13–23+ 人日起）重新评估容量 |
| N5 | K5 / K7 与 B09–B10 | 暂缓 K5；K7 不启动；B09/B10 能力已具备可待用户决定关闭或保留观察 | 是否提供 MCP 宿主 / LLM 预算密钥；是否授权 SMTP / 管理后台 / 上游 UI；B09/B10 是否关闭或留档 |
| N6 | 容量与切片 | K8 核心 3–5 个原子切片（每片 ≤10 文件 / ≤800 行）；若含 B26 另 1 片；计划 1.5–3.5 人日（含 B26 2–5 人日）；属小容量阶段（2–3 条主线、低于规划规范 3–6 条主线 / 10–15 个原子条目建议区间的方案需用户确认） | 确认容量、是否接受小阶段范围、是否允许 B26 依余量调整 |

**前置阻塞清单**：

- **无外部阻塞（方案 A / K8）**：仅需用户授权登记阶段并确认 K8 范围；需遵守不读取真实数据 / 不触碰生产、合成 fixture、每片独立 Review Gate。
- **K3**：第二台机器、长期运行实例、`CRON_SECRET`、操作时间窗。
- **K4**：iPhone / Android / Windows 真机、HTTPS + VAPID、Thunderbird / Apple 提醒、外部通道凭据。
- **K5**：真实 MCP 宿主（Claude Desktop / Cursor）、LLM provider / 预算 / API 密钥与网络授权。
- **K6 / B23**：用户明确多实例 / 跨主机需求与数据库运维条件，并修改 N4 架构边界。
- **K7 / B39 / B40 / B16 / B08**：SMTP、开放注册 / 多人托管、用户重新提出 CalDAV、caomei-ui 上游能力或单独产品决定。

## 7. 执行前置与不做

- 本文仅为规划评估，**不创建阶段编号、不修改 `todo.md` 当前阶段、不修改 `backlog.md` 状态、不启动实现、不写代码 / 配置 / 依赖 / `AGENTS.md`**；后续若用户选择组合，先在 `backlog.md` 登记 K8.1 / K8.2（若含 B26 同步 B26 状态），再另按 [规划规范](../../standards/planning.md) 登记阶段、原子条目、容量与门槛。
- 若选择 K8，下一步进入登记轮：拆分原子条目、确认验收标准与测试矩阵、明确每片 ≤10 文件 / ≤800 行，再进入实现；跨机 / 真机 / AI / 多实例类未获环境与授权前不启动、不伪造证据。
- 不重开已归档 M0–M10 与 2026-12-29 临时待办；不将 B26 默认上收；不将 B09 / B10 已具备能力误写为未实现；B08 继续观察上游组合能力。

## 8. 证据与参考

- 现状与阶段：[M10 验收](../../audits/2026-12-26-m10-acceptance.md) · [M10 归档](../archive/todo-archive-phases-m10.md) · [M9 验收](../../audits/2026-12-25-m9-acceptance.md) · [M9 归档](../archive/todo-archive-phases-m9.md)
- 2026-12-29 追加交付：[K1.3 清理安全摘要](../../audits/2026-12-29-security-user-maintenance-cleanup.md) · [维护者 CLI 指南](../../guides/user-maintenance.md) · [E2E hydration 清单](../../standards/e2e-known-skips.md#5-ssr-hydration-与交互时机) · [待办 §3](../todo.md)
- 规划与候选：[规划规范](../../standards/planning.md) · [Backlog](../backlog.md) · [阶段索引](../roadmap.md) · [上一版草案（2026-12-25）](./2026-12-25-next-stage-planning.md)
- 备份 / 环境：[备份与本机恢复](../../design/13-backup-restore.md) · [真实环境 runbook](../../guides/real-environment-runbook.md) · [多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md) · [Postgres 演练方案](../../design/15-postgres-rehearsal.md)
- 代码基线：`scripts/backup-database.mjs`、`scripts/restore-database.mjs`、`tests/unit/scripts/restore-database.spec.ts`、`server/services/users/`、`server/services/reminders/tick.ts`、`server/services/sync/`
