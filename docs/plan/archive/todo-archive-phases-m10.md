# M10 实例维护者 CLI 与测试基建归档

> 阶段：M10 │ 状态：已归档（6 / 6） │ 日期：2026-12-26
> 规划：[路线图 §14](../../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建) · 验收：[M10 验收](../../audits/2026-12-26-m10-acceptance.md)

## 阶段结果

| 主线 | 结果 | 主要交付 |
| --- | --- | --- |
| M10.1 实例维护者 CLI（K1 / B38） | 3 / 3 已闭环 | K1.1 只读盘点与安全确认契约（625ae7f）；K1.2 禁用状态持久化、禁用 / 启用与撤销会话（297ccd4 / 8f029da / d8bf55d）；K1.3 重置密码、软删除边界与 `--purge` / `--anonymize` 拒绝（815aa45 / 3f33e75 / 2fb209c） |
| M10.2 测试基建与文案回归（K2：B36 + B37 + B13） | 3 / 3 已闭环 | K2.1 E2E 工作流漂移机检及负例（12fe3df）；K2.2 `gotoHydrated` 与 5 个 spec / 8 处导航限额迁移、延迟资源复现（1ea8c14）；K2.3 en-US 长文案 5 页 × 2 视口 × 2 主题真实 Chromium 20 格回归（814c01b / 2ba38ee） |

## Review Gate 与质量门

- M10.1.1 K1.1（Review Gate 第 2 轮 Pass，audit-depth=deep）与安全摘要 [K1.1 安全摘要](../../audits/2026-12-25-security-user-maintenance-cli.md)；记录 `artifacts/review-gate/2026-12-25-m10-k1-1.md`（gitignored）。
- M10.1.2 K1.2（Review Gate 第 3 轮 Pass，audit-depth=deep）与安全摘要 [K1.2 安全摘要](../../audits/2026-12-26-security-user-maintenance-disable.md)；记录 `artifacts/review-gate/2026-12-26-m10-k1-2.md`（gitignored）。
- M10.1.3 K1.3（Review Gate 第 2 轮 Pass，audit-depth=deep）与安全摘要 [K1.3 安全摘要](../../audits/2026-12-26-security-user-maintenance-password-delete.md)；记录 `artifacts/review-gate/2026-12-26-m10-k1-3.md`（gitignored）。
- M10.2.1 K2.1（Review Gate 第 1 轮 Pass，audit-depth=standard）记录 `artifacts/review-gate/2026-12-26-m10-k2-1.md`；M10.2.2 K2.2（Review Gate 第 2 轮 Pass，audit-depth=standard）记录 `artifacts/review-gate/2026-12-26-m10-k2-2.md`；M10.2.3 K2.3（Review Gate 第 1 轮 Pass，audit-depth=standard）记录 `artifacts/review-gate/2026-12-26-m10-k2-3.md` 与 [B13 UI 审计摘要](../../audits/2026-12-26-ui-b13-en-us-long-copy.md)。
- 2026-12-26 收口为纯文档 / 规划归档；`pnpm check` 全绿（106 文件 / 646 单测、integration 3 文件 / 13 测试、build / smoke 与全部门禁），文档门禁与 `git diff --check` 通过；独立 code-reviewer 文档 Review Gate 记录 `artifacts/review-gate/2026-12-26-m10-closure.md`（gitignored）。
- 收口时 `origin/master` 为 `b6ec8cc`（Test / E2E / CodeQL / Sharing E2E 历史 run success），M10 本地提交（`65c1ba7`..`3186a86`）待按任务授权推送；未触发 Release / 自动发布。详见 [M10 验收](../../audits/2026-12-26-m10-acceptance.md) §3。

## 遗留载体

| 遗留 | 载体 |
| --- | --- |
| K1.3 匿名化 / 物理清理未授权 | `user:delete` 仅软删除（禁用 + 撤销会话），`--purge` / `--anonymize` 明确拒绝；后续需用户单独授权、先备份并明确保留策略，见 [维护者 CLI 指南](../../guides/user-maintenance.md) §4.1 |
| B26 提醒投递记录分页 | [Backlog](../backlog.md)（后置，未纳入 M10） |
| K3–K7 / 外部环境 / 真机 / 凭据候选 | [2026-12-25 下一阶段规划草案](../drafts/2026-12-25-next-stage-planning.md) / [Backlog](../backlog.md)（未授权，不自动启动） |
| B13 / B36 / B37 / B38 | 随 M10 闭环归档，不再在 Backlog 复写 |

> 历史正文说明：下方原始阶段正文保留启动与执行期口径；最终结果以 [M10 验收](../../audits/2026-12-26-m10-acceptance.md) 为准。

---

# 当前阶段待办

> 版本：v18.6 │ 日期：2026-12-26
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../../standards/planning.md)。

## 当前状态

**M10 实例维护者 CLI 与测试基建：进行中（6 / 6）。** 用户 2026-12-25 通过收件箱决策卡（`dig_9712b09b` / `dec_453ed19a`）选择**组合 A（K1 维护者 CLI + K2 测试基建与文案回归核心，B26 后置）**，授权按 [2026-12-25 下一阶段候选规划草案](../drafts/2026-12-25-next-stage-planning.md) 登记 M10；K3–K7 与环境类候选未授权、不启动。M9 导入落地与多端体验收尾已于 2026-12-25 验收归档（10 / 10），见 [M9 验收](../../audits/2026-12-25-m9-acceptance.md) 与 [M9 归档](../archive/todo-archive-phases-m9.md)。

- 授权与裁定（2026-12-25）：N1 选择组合 A（K1 + K2 核心；B26 后置、不纳入本轮）；N2 按草案推荐默认登记 6 个原子切片、容量 4–10 人日（计划 9 人日，草案粗估 4–9.5 人日），单切片 ≤10 个代码文件 / ≤800 行新增；N3 未提供外部设备 / 凭据，K3 / K4 留 Backlog；N4 保持 SQLite 单实例、不启 Postgres / MySQL / 原生壳层；N5 不启动 K5（AI / MCP 实用化）；N6 不额外启动依赖升级或 B26 / B39 / B40 / B16 / B08–B10 等无触发候选。
- 当前进度：M10.1.1 K1.1、M10.1.2 K1.2、M10.1.3 K1.3、M10.2.1 K2.1、M10.2.2 K2.2 与 M10.2.3 K2.3 全部已完成（Review Gate Pass），M10 授权范围内 6 / 6 原子条目闭环。待用户项：K1.3 匿名化 / 物理清理未授权（仅拒绝与边界说明）；B26 后置未纳入；K3–K7 / 外部环境 / 真机 / 凭据继续未授权；M10 收口归档与 push / 发布待用户确认。
- 安全 / 数据红线：维护者 CLI 仅与合成 fixture 测试；不读取真实任务 / 邮件 / token；不输出密码哈希、会话 token、任务正文；删除一律软删除 + 可恢复，默认不物理级联删除任务 / 附件；用户 / 会话相关改动须 `security-guardian` 专项与独立 Review Gate；不自动发布，本轮不自动 `git push`。
- 范围边界：只做组合 A 的 6 个原子切片；K3（跨机器 / 72h soak）、K4（真机 / 外部凭据）、K5（AI / MCP 实用化）、K6（多实例 / Postgres）、K7（管理后台 / SMTP / 低优先 UI）与 B26 均不纳入本轮；未授权候选继续留 [Backlog](../backlog.md)。

## 1. 阶段目标与边界

- **目标**：在无 SMTP / 无管理后台的前提下补齐实例维护者 CLI 的只读盘点、账号状态操作与安全确认边界；同时收敛 E2E 工作流漂移、hydration 等待与 en-US 长文案回归测试基建，全部在仓库内以合成 fixture 完成。
- **范围内**：K1（B38）M10.1.1 只读盘点与安全确认契约、M10.1.2 禁用 / 启用与撤销会话、M10.1.3 重置密码与删除 / 匿名化边界；K2 核心 M10.2.1 B36 工作流漂移机检、M10.2.2 B37 hydration 等待推广（限额）、M10.2.3 B13 en-US 长文案回归。
- **范围外**：B26 提醒投递记录分页（后置、不纳入本轮）；K3–K7 与 B03 / B15 / B17 / B18 / B19 / B25 / B27 / B39 / B40 / B16 / B08–B10；应用内管理后台 / impersonation / 读取任务正文；新增 SMTP / 邮件自助；多实例 / Postgres / MySQL / 原生壳层；真实设备 / 外部凭据 / 付费 LLM；物理级联删除任务或附件；自动发布或未经用户要求的 `git push`。
- **依赖**：现有 better-auth 表结构（`user` / `session` / `account` / `verification`）、`scripts/create-user.ts`、`scripts/backup-database.mjs` / `scripts/restore-database.mjs`；现有 Playwright / E2E / 视觉基线与 `.github/workflows`；`package.json` scripts 与 boundary fixture；无新增外部服务依赖。
- **环境要求**：本地 Node / `tsx`；隔离临时 SQLite 与合成 fixture；真实 Chromium（既有 Playwright 环境）用于 B13；不读取 `migration/` 真实数据 / 样本 / token，不需要设备 / SMTP / 外部凭据。
- **新增依赖**：预计无新增运行时依赖（CLI 复用 better-sqlite3 / tsx；测试复用 Vitest / Playwright）。

## 2. 启动门槛

| 编号 | 门槛 | 状态 | 约束 |
| --- | --- | --- | --- |
| G-M10-1 | 阶段范围 / 启动授权（N1） | 已确认（2026-12-25） | 用户决策卡 `dig_9712b09b` / `dec_453ed19a` 选择组合 A：K1 + K2 核心；B26 后置；K3–K7 不授权 |
| G-M10-2 | 容量与切片上限（N2） | 已确认（按草案默认） | 6 个原子切片、容量 4–10 人日（计划 9 人日）；单条目 ≤10 个代码文件 / ≤800 行新增 |
| G-M10-3 | 安全与隐私边界 | 已确认 | 仅合成 fixture；不读真实数据 / token；用户 / 会话改动须 `security-guardian` 专项与独立 Review Gate；不物理删除用户数据 |
| G-M10-4 | 架构与环境边界（N3 / N4 / N5 / N6） | 已确认（按草案默认） | 保持 SQLite 单实例；不启 Postgres / MySQL / 原生壳层；无外部设备 / 凭据，环境类留 Backlog；不启动 AI / MCP 实用化与无触发候选 |
| G-M10-5 | Git 与发布 | 已确认 | 本轮不自动 push / 发布；推送需用户明确授权；Conventional Commits + husky，禁止 `--no-verify` / force |

## 3. 进度表

> 容量列 = 计划人日 → 实际 commits；未开工时实际为 0。只有 Review Gate Pass 的条目计入完成数。

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
| M10.1 实例维护者 CLI（K1 / B38） | 3 / 3 | 已完成 | M10.1.1 · K1.2（297ccd4 / 8f029da / d8bf55d）· K1.3（815aa45 / 3f33e75 / 2fb209c） | Review Gate Pass | 计划 4 → 3 |
| M10.2 测试基建与文案回归（K2：B36 + B37 + B13） | 3 / 3 | 已完成 | K2.1（12fe3df）· K2.2（1ea8c14）· K2.3（814c01b / 2ba38ee） | Review Gate Pass | 计划 5 → 3 |

- 容量门槛：6 条、4–10 人日（计划 9 人日；草案粗估 4–9.5 人日，按 N2 推荐默认取整上限登记，单条目 ≤10 个代码文件 / ≤800 行新增）。

## 4. 主线与原子条目

### M10.1 实例维护者 CLI（K1 / B38）

- **目标**：解决无 SMTP / 无管理后台时自托管实例的账号维护问题；在本地 CLI 内提供可审计、可确认的用户盘点与账号状态维护能力，不读取或输出任务正文。
- **优先级**：P0（B38 4/3，FR-DATA-05 要求无 SMTP 时提供 CLI 重置密码；当前只有 `user:create`）。
- **范围**：M10.1.1 只读盘点与安全确认契约；M10.1.2 禁用 / 启用与撤销会话；M10.1.3 重置密码与删除 / 匿名化边界。
- **验收标准**：
  1. 只读命令在全部测试场景不输出密码哈希、会话 token、验证值、任务 / 邮件正文；输出仅白名单用户元数据与会话计数，日志仅用户标识与计数；
  2. 禁用用户后无法登录；撤销会话 / 禁用后既有 cookie / session 不能继续访问受保护 API；启用 / 重置密码后旧凭据失效且可重新登录；
  3. 重置 / 删除 / 匿名化等破坏性操作无显式确认不执行，dry-run 不改数据库；默认路径不物理删除任务 / 附件数据；失败不产生半成品；
  4. 合成 SQLite fixture 单测 / CLI 冒烟通过；`security-guardian` 专项与独立 Review Gate Pass；`pnpm check` 全绿；不自动发布。
- **不做什么**：不做应用内管理后台（B39 留 Backlog）；不做 impersonation；不读取任务正文 / 附件内容；不新增 SMTP / 邮件自助（B40）；不物理级联删除任务 / 附件；不新增运行时依赖；不读取真实数据 / 凭据。
- **依赖**：better-auth 基础表（`user` / `session` / `account` / `verification`）；`scripts/create-user.ts`；`scripts/backup-database.mjs` / `scripts/restore-database.mjs`；`tsx` / better-sqlite3；`security-guardian` 审查。
- **交付物**：`server/services/users/maintenance.ts`、`scripts/user-maintenance.ts`、`package.json` scripts（`user:list` / `user:show`）、单测与 CLI 冒烟、`docs/guides/user-maintenance.md`、安全审计摘要与 Review Gate 记录。
- **风险与缓解**：误操作 / 误删 → dry-run 默认 + 显式 `--apply` / `--confirm` + 后续切片备份先行、失败回滚；敏感字段泄露 → 列白名单查询、输出脱敏断言、不调用返回 token 的 auth API；只读打开改写 sidecar → WAL / sidecar 场景临时快照只读打开并清理；better-auth 基础表无禁用列 → K1.2 增加持久化字段并保持 K1.1 读取契约兼容。

#### M10.1.1 维护者 CLI 只读盘点与安全确认契约（K1.1）

- **状态**：已完成（2026-12-25 Review Gate Pass）。
- **目标**：新增维护者 CLI 的只读盘点命令（用户列表 / 单用户元数据 + 会话计数）与可复用的安全确认契约、稳定退出码；严格只读，不输出密码哈希 / token / 任务正文。
- **验收标准**：
  1. `user:list` / `user:show` 仅输出白名单元数据（id、email、显示名、邮箱验证、禁用状态、时间戳、活跃 / 总会话数），文本与 `--json` 输出均不包含密码哈希、会话 token、验证值、任务 / 邮件正文；
  2. 只读打开不改数据库与 sidecar（哈希 / mtime / 新增 sidecar 不变）；WAL / sidecar 场景走权限受限临时快照并在结束后清理；缺少 `user` / `session` 表或必要列、数据库缺失 / 损坏时 fail-closed；
  3. 退出码契约（0 成功、1 参数 / 确认 / 命令拒绝、2 数据源错误、3 目标用户不存在）与确认契约有单测：只读命令拒绝 `--apply` / `--confirm`；通用确认契约要求破坏性操作显式 `--apply` 且 `--confirm` 匹配目标 ID / 邮箱，缺确认 / 不匹配 / 与 `--dry-run` 冲突均拒绝；`show` 按 ID 或邮箱（大小写不敏感）参数化查询，未找到不回显输入；
  4. `pnpm check` 全绿；`security-guardian` 专项与独立 Review Gate Pass；文档给出命令、输出字段、退出码、确认契约与边界。
- **交付物**：`server/services/users/maintenance.ts`、`scripts/user-maintenance.ts`、`package.json` scripts、`tests/unit/scripts/user-maintenance.spec.ts`、`docs/guides/user-maintenance.md`、部署指南指针、安全审计摘要。
- **依赖**：better-auth 基础表（`user` / `session`，可选 `disabled` 列）、better-sqlite3、`tsx`；无新增依赖、网络、SMTP 或外部凭据。

#### M10.1.2 禁用 / 启用与撤销会话（K1.2）

- **状态**：已完成（2026-12-26 Review Gate Pass）。
- **目标**：支持禁用 / 启用用户与撤销会话；禁用后无法登录，撤销 / 禁用后既有会话立即失效；支持 dry-run 预览影响，不修改任务数据。
- **验收标准**：
  1. 禁用用户登录返回失败；撤销会话 / 禁用后既有 cookie / session 访问受保护 API 返回 401；启用后可重新登录；
  2. 命令默认 dry-run 不写库；写入必须显式 `--apply` 与匹配目标的 `--confirm`；目标不存在 / 重复操作 / 失败不产生半成品；
  3. 不修改任务 / 附件数据；合成 SQLite fixture 单测 / CLI 冒烟与 `security-guardian` / Review Gate Pass；文档含回滚说明。
- **交付物**：必要的禁用状态持久化 migration / 持久化逻辑、服务层与 CLI 子命令（禁用 / 启用 / 撤销会话）、单测、文档与安全审计摘要。
- **依赖**：M10.1.1；better-auth session 表与登录路径；若新增禁用列或表，须同步 K1.1 读取契约并保持旧库迁移可用。

#### M10.1.3 重置密码与删除 / 匿名化边界（K1.3）

- **状态**：已完成（2026-12-26 Review Gate Pass；软删除边界已实现，匿名化 / 物理清理按授权边界拒绝并记录待用户确认）。
- **目标**：支持重置密码使旧会话失效；设计删除 / 匿名化边界并严格遵守“不删除用户数据：删除一律软删除 + 可恢复”红线：默认不物理级联删除任务 / 附件等用户数据，优先禁用 / 匿名化 / 保留策略；仅在用户单独授权且先备份、明确保留策略时才设计物理清理。
- **验收标准**：
  1. 重置密码后旧会话失效且新密码可登录；密码不进入日志 / 历史输出；错误 / 不存在 / 重复操作有单测；
  2. 破坏性操作无显式确认不执行，dry-run 不改 DB；默认删除路径不物理删除任务 / 附件（删除前后计数一致）；仅在单独授权、先备份、明确保留策略时才允许清理且必须显式确认与 dry-run；
  3. 备份 / 回滚说明与失败回滚测试齐全；合成 fixture 单测 / CLI 冒烟、`security-guardian` 专项与 Review Gate Pass。
- **交付物**：重置密码 CLI / 服务层、删除 / 匿名化边界实现与迁移说明、备份与回滚文档、单测与安全审计摘要。
- **依赖**：M10.1.2；`scripts/backup-database.mjs` / `scripts/restore-database.mjs`；物理清理路径需用户单独授权。

### M10.2 测试基建与文案回归（K2：B36 + B37 + B13）

- **目标**：收敛 E2E 工作流漂移、hydration 等待与 en-US 长文案回归的测试基建脆弱点，全部在仓库内以现有 Playwright / 视觉环境完成，不引入外部环境。
- **优先级**：P1（质量基建；B36 3/2、B37 3/2、B13 3/2）。
- **范围**：M10.2.1 B36 工作流漂移机检；M10.2.2 B37 hydration 等待推广（限额）；M10.2.3 B13 en-US 长文案回归。
- **验收标准**：
  1. 工作流漂移检查脚本可复算：注入漂移负例返回非零并指出具体漂移项，修复后返回零；除已识别 B36 漂移外不改变 workflow 触发 / 权限 / 任务语义；
  2. hydration 等待迁移清单可复算（仅判据满足的用例）；新增 / 迁移用例在无等待时能稳定复现失败、套用封装后稳定通过；不修改无关断言；
  3. en-US 长文案回归用真实 Chromium 覆盖关键页面在亮 / 暗与目标视口下无横向溢出、无关键文案截断，证据留存 artifacts；不扩大为全站 i18n 重写；
  4. 各切片 `pnpm check` 与相关 E2E / 视觉门禁通过、独立 Review Gate Pass；不纳入 B26。
- **不做什么**：不盲目全库替换 `goto`；不改写 workflow 触发 / 权限 / 总裁剪语义；不做全站 i18n 改版；不实现 B26 分页；不使用真实设备 / 外部凭据；不自动发布。
- **依赖**：`package.json` scripts、`.github/workflows`、现有 Playwright / E2E / 视觉配置、`docs/audits/2026-12-24-ui-c2-sync-mobile.md` / `2026-12-24-ui-u1.md` 证据、boundary fixture。
- **交付物**：工作流漂移检查脚本与负例测试；hydration 等待封装 / 迁移与测试；en-US 长文案回归测试与 UI 审计摘要；Review Gate 记录。
- **风险与缓解**：漂移规则过严导致正常 workflow 改动反复失败 → 只校验稳定契约并提供显式豁免文档；B37 大面积迁移导致 diff 膨胀或掩盖真实问题 → 仅迁移判据满足用例，超出即停；B13 需要组件库 / 全站改版 → 转独立 Backlog，不扩大范围；B26 容量不足不纳入核心包。

#### M10.2.1 E2E 工作流漂移机检（K2.1 / B36）

- **状态**：已完成（2026-12-26 Review Gate Pass）。
- **目标**：脚本校验 `.github/workflows` 与实际 `package.json` / 浏览器安装 / 字体 / 性能预算 env 的一致性；负例 fixture 必须失败；CI 接入后漂移可见。
- **验收标准**：
  1. 正常仓库返回零；注入漂移负例返回非零并列出具体漂移项；
  2. 覆盖 `pnpm exec`、单项目过滤、CJK 字体与性能预算 env，并识别 `test.yml` e2e-smoke 字体缺口；除该漂移修复外不改变 workflow 触发 / 权限 / 任务语义；
  3. 单测 + `pnpm check` + Review Gate Pass。
- **交付物**：漂移检查脚本、负例 / 正例测试、必要的 workflow 字体修复与文档说明。
- **依赖**：`package.json` scripts、`.github/workflows`、现有周回归与 `e2e.yml` / `test.yml`。

#### M10.2.2 hydration 等待推广（K2.2 / B37）

- **状态**：已完成（2026-12-26 Review Gate Pass）。
- **目标**：提供 `gotoHydrated` 或 fixture 封装，仅迁移满足判据的 E2E 用例（完整文档加载 + 首个动作依赖客户端监听 / `onMounted` 状态 + 无同步屏障），不全库盲改。
- **验收标准**：
  1. 迁移清单可复算并记录判据；未修改无关断言；
  2. 迁移用例在移除等待时能稳定复现失败，套用封装后稳定通过；
  3. 定向 E2E 与 `pnpm check` 通过、Review Gate Pass。
- **交付物**：hydration 等待辅助函数 / fixture、限量迁移用例、回归说明与测试证据。
- **依赖**：现有 Playwright 配置与 E2E 用例；M9 已落地的 hydration 等待修复（`54591e8` / `7060ce8` / `76e872c`）。

#### M10.2.3 en-US 长文案回归（K2.3 / B13）

- **状态**：已完成（2026-12-26 Review Gate Pass）。
- **目标**：用真实 Chromium 覆盖关键页面（列表 / 设置 / 任务创建 / AI 验收等）在 en-US 与长文案、亮 / 暗、目标视口下无截断与横向溢出；证据留存 artifacts；不扩大为全站 i18n 重写。
- **验收标准**：
  1. en-US 长文案在目标视口与亮 / 暗模式下无横向溢出、关键文案可见无截断；
  2. 真实 Chromium 证据（截图 / metrics）留存 `artifacts/` 并写 UI 审计摘要，注明浏览器 / 视口边界；
  3. 定向视觉 / E2E 与 `pnpm check` 通过、Review Gate Pass。
- **交付物**：en-US 长文案视觉 / E2E 用例、必要样式修复、UI 审计摘要与 artifacts 证据。
- **依赖**：现有 Playwright / 视觉基线、i18n 文案与 `docs/audits/2026-12-24-ui-c2-sync-mobile.md` / `2026-12-24-ui-u1.md`；无外部环境。

## 5. 相关文档

- [阶段路线图索引](../roadmap.md)
- [Backlog](../backlog.md)
- [待办归档](../todo-archive.md)
- [M9 验收](../../audits/2026-12-25-m9-acceptance.md) · [M9 归档](../archive/todo-archive-phases-m9.md)
- [2026-12-25 下一阶段规划草案](../drafts/2026-12-25-next-stage-planning.md)
- [规划规范](../../standards/planning.md) · [路线图 §14](../../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)
- [维护者 CLI 指南](../../guides/user-maintenance.md) · [部署指南 §1.4](../../guides/deployment.md#14-创建首用户)
