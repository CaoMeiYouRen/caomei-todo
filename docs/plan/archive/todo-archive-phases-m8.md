# M8 数据迁入与边界收口归档

> 阶段：M8 │ 状态：已归档（12 / 12） │ 日期：2026-12-24
> 规划：[路线图 §12](../../design/04-roadmap.md#12-m8-数据迁入与边界收口) · 验收：[M8 验收](../../audits/2026-12-24-m8-acceptance.md)

## 阶段结果

| 主线 | 结果 | 主要交付 |
| --- | --- | --- |
| M8.1 M7 遗留收尾 | 5 / 5 已闭环 | B42 / B43 闭环、Docker 双架构发布成功、PR #3 合并 `dda50ae`、issue #1/#2 关闭 |
| M8.2 Microsoft To Do 只读迁入 | 7 / 7 已闭环 | CLI / 映射 / recurrence / 幂等 import-map / 测试与文档；M8.2.7 真实设备码登录与人工样本核对 2026-12-24 用户验收通过（脱敏计数：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0） |

## Review Gate 与质量门

- M8 本地实现与后续进度 / 容错改进均通过 `pnpm check` 与独立 Review Gate；记录见 `artifacts/review-gate/2026-12-20-m8-execution.md`、`artifacts/review-gate/2026-12-23-mstodo-progress.md`（gitignored）。
- 验收与隐私边界：[M8 验收](../../audits/2026-12-24-m8-acceptance.md) 明确仅记录用户确认结论与脱敏统计；未读取 / 写入真实样本内容或 token。
- 外部收尾（2026-12-20）：`master` 推送至 `1238cea`、PR #3 合并 `dda50ae`、issue #1/#2 关闭、Docker 双架构发布 run `50587346076` 成功、Code Scanning / Dependabot open 0；未修改 Docker secrets。

## 遗留载体

| 遗留 | 载体 |
| --- | --- |
| Microsoft To Do 导入落地收尾（apply / reminders / import-map / 附件引用 / 回滚报告） | Backlog B45 · [下一阶段草案](../drafts/2026-12-24-next-stage-planning.md) N2 |
| C2 多端同步与体验强化 | Backlog B46 · 下一阶段草案 N3 |
| D4 架构边界 / D5 环境验收与凭据 | 下一阶段草案 N4 / N5 |
| 真机 / 跨机器 / 72h soak / 外部推送 / ICS / 外部通道 | Backlog B03 / B15 / B17 / B18 / B19 / B25 / B27 |
| 范围外既有 moderate `semver` 告警 | 另案依赖维护跟踪（不阻塞 M8 归档） |

> 历史正文说明：下方原始阶段正文保留启动时口径（如 M8.2.7 当时待 D2、10 条样本表述、当时未完成状态）；最终结果以 M8.2.7 完成记录与 [M8 验收](../../audits/2026-12-24-m8-acceptance.md) 为准（用户 2026-12-24 确认真实设备码登录与人工样本核对通过，实际样本数 ≥10）。

---

# 当前阶段待办

> 版本：v16.0 │ 日期：2026-12-24
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../../standards/planning.md)。

## 当前状态

**M8 数据迁入与边界收口：已闭环并归档（12 / 12）。** 2 条主线、12 个原子条目，按方案 A 登记：C3 M7 遗留收尾 + C1 Microsoft To Do 一次性只读迁入；C2 多端体验未纳入本阶段范围与容量。M8.1 已完成 5 / 5，M8.2 已完成 7 / 7；M8.2.7（真实 Graph 联调与样本核对）已按用户 2026-12-24 确认验收通过（真实设备码登录完成、人工样本核对完成且样本数 ≥10，用户裁定通过；仅保留脱敏计数：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0；未记录真实样本内容或 token）。阶段验收与归档已于 2026-12-24 完成，验收见 [M8 验收](../../audits/2026-12-24-m8-acceptance.md)。

- 用户授权（2026-12-20）：在 [下一阶段候选规划草案](../drafts/2026-12-20-m8-candidate-planning.md) v0.2（现 v0.3）中选定方案 A（C3 前置 + C1 主方向，C2 可并入）；本轮按方案 A 正式登记 M8，先执行 C3 本地可验证部分与 C1 不依赖外部凭据部分。
- 外部收尾完成（2026-12-20，用户授权 M8.1.5）：push 至 `1238cea`、合并 PR #3（`dda50ae`）、关闭 issue #1/#2、Docker 双架构发布 run `50587346076` 成功、Code Scanning open 0 / Dependabot open 0；未修改 Docker secrets。
- 范围边界：C4 / C5 / C6 / C7 不自动启动；C2 仅保留待确认候选，不写入 M8 进度表。
- 外部输入与遗留：M8.2.7 已在 2026-12-24 验收通过；个人账号设备码授权与首次真实导出（2026-12-23）与进度 / 容错 / 失败保护改进见 [迁移进度与容错安全摘要](../../audits/2026-12-23-security-mstodo-progress.md)；D4 / D5 / C2 仍为下一阶段待裁定项；B19 外部通道实发未做。
- M7 已于 2026-12-19 归档（16 / 16；2 项遗留 B42 / B43 已随 M8.1.5 于 2026-12-20 闭环），正文见 [M7 归档](./todo-archive-phases-m7.md)，验收见 [M7 验收](../../audits/2026-12-19-m7-acceptance.md)。

## 1. 阶段目标与边界

- **目标**：闭合 M7 遗留的发布 / 安全 / PR / issue 边界中可本地完成的部分；落地 Microsoft To Do 一次性只读迁入 CLI、字段映射、保真限制、幂等映射、dry-run、测试与文档，为真实 Graph 账号迁移做准备。
- **范围内**：C3 本地复核与只读审查准备（B42/B43 本地验证、PR #3 只读审查、issue #1/#2 分诊）；C1 的 CLI 骨架、Graph 只读导出骨架、字段映射、重复规则转换、幂等 import-map、dry-run、测试与迁移文档。
- **范围外**：C2 多端同步体验实现（待确认）；C4-C7 候选；真实 Microsoft 账号 Graph 授权与导出（D2，外部）；Docker secrets 修改（D3 已完成 push / PR 合并 / issue 关闭，secrets 未修改）；附件内容下载与应用内自动写库（后续条目）；运行时 delta / 双向同步；Graph 成为应用运行时依赖。
- **依赖**：M7 已归档；已有 JSON 导入契约 `shared/validation/export.ts`、重复规则引擎 `shared/recurrence`、CLI 脚本模式、`docs/design/05-migration-microsoft-todo.md`。
- **环境要求**：本地 Node / tsx；单元测试与 `pnpm check` 可跑；真实 Graph 联调需用户提供 Entra 应用与临时 access token（不落盘）。M8.2.7 真实设备码登录与人工样本核对已于 2026-12-24 验收通过（本阶段未记录真实样本内容或 token）。

## 2. 启动门槛

| 编号 | 门槛 | 状态 | 约束 |
| --- | --- | --- | --- |
| G-M8-1 | 阶段范围 | 已确认 | 用户 2026-12-20 选定方案 A：C3 前置 + C1 主方向；C2 待确认不纳入 |
| G-M8-2 | C2 是否并入 | 待确认 | 本轮不写入进度/容量；用户确认后再决定是否作为第二主线 |
| G-M8-3 | C3 外部动作 | 已授权并完成（2026-12-20） | push、CodeQL 复扫、PR #3 合并、issue #1–#2 关闭已按授权执行；Docker secrets 未修改；发布由新 push 触发成功 |
| G-M8-4 | C1 外部凭据 | 已满足（2026-12-24 验收） | Entra 应用支持个人账户 / 公共客户端 / `Tasks.Read`；真实设备码授权、只读导出（2026-12-23，脱敏计数：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0）与人工样本核对（样本数 ≥10，2026-12-24 用户裁定通过）完成 |
| G-M8-5 | 容量 | 已确认（按方案 A 草案） | 12 条、4–8 人日；单条目 ≤10 代码文件 / ≤800 行新增（生成物与截图不计） |
| G-M8-6 | 外部/人工边界 | 已确认 | 未授权时涉及外部动作只完成本地可验证部分并汇报，不伪造远端结果；授权后按 D3 执行并回填实际结果 |

## 3. 进度表

> 容量列 = 计划人日 → 实际 commits；未开工时实际为 0。只有 Review Gate Pass 的条目计入完成数。

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
| M8.1 M7 遗留收尾 | 5 / 5 | 已闭环 | M8.1.1–M8.1.5；外部收尾 2026-12-20 闭环（PR #3 `dda50ae`、安全修复 `1238cea`） | Review Gate Pass | 计划 2 → 1 |
| M8.2 Microsoft To Do 迁入 | 7 / 7 | 已闭环 | M8.2.1–M8.2.7；真实账号验收 2026-12-24 | Review Gate Pass | 计划 5 → 2 |

## 4. 主线与原子条目

### M8.1 M7 遗留收尾（C3）

- **目标**：在用户授权与不擅自执行外部动作的边界内，完成 B42/B43/PR #3/issue #1–#2 的复核、只读审查与外部收尾，使 M7 边界真正闭环。
- **优先级**：P0；M7 归档边界闭环与发布/安全基线清晰。
- **范围**：B42 发布故障复核与恢复清单；B43 本地安全修复核验与复扫准备；PR #3 只读审查；issue #1/#2 只读分诊；外部动作跟踪与授权后执行。
- **验收标准**：
  1. B42 失败步骤、历史成功发布与恢复步骤有记录；本地 workflow / smoke / deploy 门禁通过，不修改 secrets；授权后新发布 run 双架构与 merge 成功。
  2. B43 本地修复（MCP ReDoS、workflow permissions）与测试可复算；远端 CodeQL 复扫关闭告警，不宣称未验证状态。
  3. PR #3 审查有 diff / CI / 风险结论；授权后按用户决定合并或保留。
  4. issue #1/#2 有内容与来源判断；授权后按用户决定关闭或保留。
- **不做什么**：未经授权不 push、不合并 PR、不关闭 issue、不触发 Docker 发布或修改 GitHub secrets；M8.1.5 授权后仍不修改 Docker secrets，不执行 B19 外部通道实发。
- **依赖**：M7 验收 §3–§5；本地提交 `93c23bb` / `7798a46` / `46f6881`；GitHub 只读访问与 2026-12-20 授权写操作。
- **交付物**：M8 进度记录 / 复核清单 / PR 只读审查建议。
- **风险与缓解**：Docker Hub 凭据失效无法本地修复 → 保持阻塞记录并给用户恢复清单；CodeQL 未复扫 → 明确不伪装关闭；外部依赖无法在本地验证 → 以只读 API 与本地测试分组记录。

#### M8.1.1 B42 发布故障复核与恢复清单

- **目标**：复核 2026-12-19 `Publish Docker Image` 失败与 `docker.yml` / 镜像冒烟配置，产出用户恢复步骤。
- **验收标准**：
  1. 记录 run `50478907058` 的 amd64 `Login to Docker Hub` 401 失败、arm64 成功、merge skipped，以及历史成功 run `50363229420`；
  2. 核对 `docker.yml` 触发、权限、双架构 digest / smoke / merge 步骤，`pnpm deploy:check` 与相关单测通过；
  3. 恢复清单写明 `DOCKER_USERNAME` / `DOCKER_PASSWORD` 复核、新 master push 触发新 run、需观察的 job 与成功判据。
- **交付物**：M8 进度记录 B42 复核段、恢复清单。
- **依赖**：M7 验收与 Backlog B42；只读 `gh run view`。

#### M8.1.2 B43 本地安全修复核验与复扫准备

- **目标**：核验已提交的 MCP ReDoS 与 workflow permissions 本地修复，准备推送后 CodeQL 复扫清单。
- **验收标准**：
  1. 核对 `packages/mcp-server/src/api.ts` 去尾斜杠逻辑与 `tests/unit/mcp/api.spec.ts`；
  2. 核对 `.github/workflows/docker.yml` 顶层 `permissions: contents: read` 与 build / merge job 级权限不冲突；
  3. 运行相关单测 / lint / typecheck 通过；记录当时 GitHub #2 high / #4 medium 仍 open，需 push 后复扫，不提前宣称关闭（外部闭环见 M8.1.5）。
- **交付物**：M8 进度记录 B43 复核段、推送后复扫检查清单。
- **依赖**：本地提交 `93c23bb`；`gh api code-scanning/alerts` 只读。

#### M8.1.3 PR #3 只读审查与合并建议

- **目标**：只读审查 dependfix semver medium 自动修复 PR，给出风险与合并建议。
- **验收标准**：
  1. 核对 PR #3 diff 仅改 `pnpm-workspace.yaml` 的 `semver@6: ^6.3.2` 与 `pnpm-lock.yaml`；
  2. 核对 PR checks（Quality / Unit / Integration / E2E smoke / Sharing E2E / CodeQL）与 mergeable 状态；
  3. 记录风险（仅约束 semver 6、与 master 当前变更的合并关系）与建议；本地审查阶段不合并（外部合并见 M8.1.5）。
- **交付物**：M8 进度记录 PR #3 只读审查段。
- **依赖**：PR #3 只读访问；本地阶段不执行 `gh pr merge`（外部合并见 M8.1.5）。

#### M8.1.4 issue #1 / #2 只读分诊与关闭建议

- **目标**：只读核对 bot 生成 issue #1 / #2 的内容、来源与处理建议。
- **验收标准**：
  1. 记录 issue 标题 / 正文片段 / author / 状态，判断为 `Run TODO to Issue` bot 产生的异常/噪声；
  2. 给出用户关闭建议与后续避免误触的注意点（本地阶段不修改 workflow / 不关闭 issue；外部关闭见 M8.1.5）；
  3. 记录本地阶段未执行任何 GitHub 写操作（外部关闭见 M8.1.5）。
- **交付物**：M8 进度记录 issue 分诊段。
- **依赖**：`.github/workflows/todo.yml`、`gh issue view` 只读。

#### M8.1.5 外部收尾执行（push / secrets / 复跑 / PR / issue）

- **状态**：已完成（2026-12-20；用户授权）。
- **目标**：在用户授权后执行 M7 遗留的远端收尾，使 B42/B43/PR #3/issue #1–#2 真正闭环。
- **验收标准**：
  1. 用户授权 push 后 CodeQL 复扫关闭 #2 / #4；B43 更新为 verified；
  2. Docker Hub 凭据复核或更新后发布新 run 的 amd64 / arm64 / merge / smoke 全成功；B42 关闭；
  3. 按用户决定合并或保留 PR #3、关闭或保留 issue #1/#2，并回填 M7 验收 / Backlog。
- **完成记录**：
  1. push `master` 至 `1238cea`；`Test` / `E2E` / `CodeQL`（run `50587345551`）/ `Run TODO to Issue` 成功；
  2. CodeQL `#2`（`js/polynomial-redos`）、`#4`（`actions/missing-workflow-permissions`）已 fixed；新迁移代码触发的 `#5–#8` 已由 `1238cea` 修复（Review Gate 第 4 轮 Reject → 第 5 轮 Pass）并 fixed；当前 Code Scanning open 0、Dependabot open 0；
  3. PR #3 已按用户授权 squash 合并为 `dda50ae`，远端分支 `dependfix/auto-fix` 已删除；issue #1/#2 已关闭并说明为 bot 噪声；
  4. `Publish Docker Image` run `50580354286`（`dda50ae`）与 `50587346076`（`1238cea`）成功，`Test` / `Build (amd64)` / `Build (arm64)` / `Publish multi-arch manifests` 全成功；`Verify multi-arch manifests` 确认 Docker Hub / GHCR / Alibaba Cloud ACR 的 `latest`、`2026-12-20`、`sha-1238cea` 均为 `linux/amd64 linux/arm64`；未修改 Docker secrets，未发生 401；
  5. 证据：[M8 进度记录](../../audits/2026-12-20-m8-progress.md) §2、[M7 验收](../../audits/2026-12-19-m7-acceptance.md) §7。
- **交付物**：远端运行与状态更新记录。
- **依赖**：D3 用户授权与外部凭据；已按 2026-12-20 授权完成。

### M8.2 Microsoft To Do 一次性只读迁入（C1）

- **目标**：交付不依赖外部凭据可运行的 Graph To Do 原始数据转换 CLI、字段映射、保真限制、重复规则转换、幂等 import-map、dry-run、测试与文档；真实账号授权与最终联调作为外部条目跟踪。
- **优先级**：P0；用户数据迁入主方向。
- **范围**：CLI 骨架与 raw 读写；Graph 只读导出客户端骨架；字段映射与限制警告；recurrence→RRULE；import-map 幂等、dry-run、导入计划；测试与迁移文档。
- **验收标准**：
  1. CLI 可从 raw 目录 / JSON 或 `--from-graph` 读取数据，输出 `normalized/import.json`（符合导出 schema）、`normalized/reminders.json`、`warnings.json`、`manifest.json`、`import-map.json`；`--dry-run` 不写文件；
  2. 映射覆盖清单 / 任务 / 状态 / 重要度 / 到期与计划时间 / 步骤 / 标签 / 提醒 / 重复规则 / HTML 备注，并对不可得项与降级写明确警告，不静默丢失；
  3. 同一 raw 重复运行复用 import-map ID、计划显示 create 0 / update 0 / unchanged N；源变更标记 update；重复源键与重复步骤跳过并告警；
  4. 单测覆盖映射、时区 / DST 与无效 recurrence、幂等 / 变更、Graph 分页 / 429 / 同源校验、CLI dry-run 与 raw 往返；`pnpm check` 全绿。
- **不做什么**：不把 Graph 加入应用运行时依赖；不做运行时 delta / 双向同步；不实现 OAuth 登录流程；不自动下载附件；不直接把导入包写入生产数据库。
- **依赖**：`shared/validation/export.ts` 导出契约、`shared/recurrence`、`dayjs` / `rrule`、`tsx`、`node:util.parseArgs`；真实 Graph 需 D2。
- **交付物**：`shared/migration/*`、`scripts/migrate-mstodo.ts`、`package.json` 脚本、单元测试、迁移指南。
- **风险与缓解**：Graph 时区 Windows 名 / recurrence 语义差异 → 映射表 + 警告 + 测试；幂等源键冲突 → 以 `(listId, taskId)` / step id 映射并拒绝损坏 map；token / 原始数据泄露 → token 只读环境变量 / 内存，`migration/` 已在 gitignore；附件未下载 → 警告并在文档声明边界。

#### M8.2.1 CLI 骨架与 raw 导入 / 输出

- **目标**：建立 `pnpm migrate:mstodo` 命令入口、参数解析、raw 目录 / 单 JSON 读写及 `--dry-run` / `--account` / `--import-map` 行为。
- **验收标准**：
  1. 无参数 / 非法参数给出 usage 并失败；`--raw` 与 `--from-graph` 互斥；`--dry-run` 不创建输出目录或文件；
  2. raw 目录按 `lists.json` + `tasks/<id>.json` + `checklists/<id>.json` 对称读写，单个 JSON（数组或 `{ lists }`）可读；
  3. 正式运行写出 `normalized/import.json`、`normalized/reminders.json`、`warnings.json`、`manifest.json`、`import-map.json`，且 `import.json` 通过 `exportPackageSchema`。
- **交付物**：`scripts/migrate-mstodo.ts`、CLI 单测、package script。
- **依赖**：node:util parseArgs、node:fs、`tsx`。

#### M8.2.2 Graph To Do 只读导出客户端骨架

- **目标**：提供可注入 fetch / token 的只读 Graph To Do 拉取骨架，覆盖清单、任务、checklistItems 与分页。
- **验收标准**：
  1. 使用 Bearer token 只读调用 `/me/todo/lists`、`/tasks`、`/checklistItems`，支持 `@odata.nextLink` 分页；
  2. 对 429 / 503 按 `Retry-After` 或指数退避重试并限制重试次数；跨源 nextLink 被拒绝；
  3. 无 token 明确报错；不实现 OAuth 登录、不把 token 写盘或打印；单测用 mock fetch 覆盖分页、429、同源校验。
- **交付物**：`shared/migration/microsoft-todo-graph.ts`、测试。
- **依赖**：全局 fetch；D2 用户提供的 access token。

#### M8.2.3 字段映射与保真限制

- **目标**：将 Graph 清单 / 任务 / 步骤 / 分类 / 状态 / 重要度 / 到期与计划时间 / 提醒 / HTML 备注映射为项目导入契约，并显式报告不可得项。
- **验收标准**：
  1. `high` → 重要、low/normal → 0，low 写警告；`notStarted` / `inProgress` / `completed` / `waitingOnOthers` / `deferred` 映射正确并加对应标签 / 警告；
  2. `dueDateTime` 与 `startDateTime` 分离，按 Graph 时区转 UTC；HTML 备注净化并限制长度；步骤按 `createdDateTime` 排序；分类生成标签；
  3. 共享清单、flaggedEmails、附件引用、linkedResources、My Day / 分组 / 手动排序 / 主题 / 回收站等限制写入 `warnings.json` / `manifest.limitations`，不静默丢失。
- **交付物**：`shared/migration/microsoft-todo.ts` 映射逻辑与测试。
- **依赖**：`shared/validation/export.ts`、Graph 类型定义、dayjs。

#### M8.2.4 Graph recurrence → RRULE 转换

- **目标**：将 Graph `patternedRecurrence`（daily / weekly / absoluteMonthly / relativeMonthly / absoluteYearly / relativeYearly + noEnd / numbered / endDate）转换为项目 RRULE 三件套。
- **验收标准**：
  1. 各 pattern / range 输出正确 `rrule` / `rruleDtstart` / `tz`；`endDate` 按 recurrenceTimeZone 当地日终转 UTC；
  2. multiple daysOfWeek 的 relative 规则取第一个并告警；未知 / 缺失必填字段返回 null 与告警，不猜测；
  3. Windows 时区映射与无法识别时区回退告警；单测含 Asia/Shanghai、UTC、DST 边界样本。
- **交付物**：`shared/migration/microsoft-todo-recurrence.ts`、测试。
- **依赖**：dayjs + timezone、`shared/recurrence`。

#### M8.2.5 幂等 import-map、dry-run 与去重

- **目标**：用 `(listId, taskId)` / 步骤源键持久化映射与指纹，使重复运行不产生重复实体，并在 dry-run 中输出 create / update / unchanged 计划。
- **验收标准**：
  1. 首次运行生成映射与 create 计划；使用同一 import-map 再次运行 create 0 / update 0 / unchanged N，实体 ID 不变；
  2. 源内容变化时对应条目只标 update，ID 不变；重复清单 / 任务 / 步骤源键跳过并告警；
  3. 损坏的 import-map（版本 / source / 字段类型错误）拒绝读取，不静默重建；dry-run 不写入或修改任何文件。
- **交付物**：`MicrosoftTodoImportMap` / 指纹逻辑、CLI dry-run 与测试。
- **依赖**：M8.2.1、M8.2.3、M8.2.4。

#### M8.2.6 测试与迁移文档

- **目标**：补全单元测试与迁移操作文档，明确本地能力与外部边界。
- **验收标准**：
  1. 单测覆盖时区 / recurrence、映射与限制警告、幂等 / 变更、Graph 分页 / 429 / 同源、CLI raw 往返与 dry-run；
  2. 文档写明前置条件（Entra 应用 / `Tasks.Read` / 临时 token / raw 输入）、命令、输出目录、字段映射、限制、幂等机制与安全边界；
  3. 文档链接与 lint-md / docs 门禁通过。
- **交付物**：`docs/guides/microsoft-todo-migration.md`、单元测试、迁移进度记录。
- **依赖**：M8.2.1–M8.2.5。

#### M8.2.7 真实账号 Entra / Graph 联调与样本核对

- **状态**：已完成并验收（2026-12-24 用户确认）。
- **目标**：在用户提供 Entra 应用与真实账号授权后完成 Graph 导出、人工样本核对，并决定导入应用方式。
- **验收标准**：
  1. 个人账号授权成功且 scope 仅 `Tasks.Read`（可选 `offline_access`）；真实清单 / 任务 / 步骤 / 附件计数与 To Do UI 对照一致；
  2. 10 条重复规则、10 条提醒抽查通过；My Day / 分组 / 排序 / 共享 / 低重要度等不可得项进入警告；
  3. 原始导出目录不进入 Git，token 不落盘；根据真实样本决定导入包落地方式（现有 JSON 导入或后续本地 apply 条目）。
- **交付物**：真实账号 spike 记录、样本人工作核对结果、后续导入操作决定。
- **依赖**：D2 用户 Entra 应用 / client_id / 个人账号授权与真实数据样本；不在本轮自动执行。
- **完成记录（2026-12-24）**：
  1. 用户 2026-12-23 已完成真实个人账号设备码登录与首次只读导出，脱敏统计为清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0（未记录 / 传播真实内容或 token）；
  2. 用户 2026-12-24 确认人工样本核对完成（样本数 ≥10，不限于 10 条；重复规则与提醒语义已对照），并裁定 M8.2.7 验收通过；
  3. 原始导出保留在本机 `migration/`（gitignored），未入库、未提交；导入包落地方式作为下一步待裁定项进入 [下一阶段规划草案](../drafts/2026-12-24-next-stage-planning.md)（N2），不在 M8 内直接写入数据库；
  4. 验收记录见 [M8 验收](../../audits/2026-12-24-m8-acceptance.md)，过程安全摘要见 [设备码授权](../../audits/2026-12-22-security-mstodo-device-code.md) 与 [迁移进度与容错](../../audits/2026-12-23-security-mstodo-progress.md)。

## 5. 验收

| 编号 | 验收点 |
| --- | --- |
| M8-A1 | C3 本地复核与 PR / issue 只读审查完成；外部动作未被擅自执行 |
| M8-A2 | C1 CLI 骨架、raw 读取 / 输出、dry-run 与 import.json 契约可用 |
| M8-A3 | 字段映射、HTML 备注、提醒、重复规则与保真限制有测试与警告 |
| M8-A4 | 重复运行幂等且源变更只标 update；损坏 import-map 拒绝 |
| M8-A5 | `pnpm check` 全绿；独立 Review Gate Pass；文档与规划同步 |

**容量**：12 个原子条目，计划 7 人日（区间 4–8），单条目 ≤10 代码文件 / ≤800 行新增（测试、截图与生成物不计）。

**风险与缓解**：外部凭据/授权未到位 → 仅完成本地部分并登记阻塞；Graph 规则语义差异 → 警告不猜测、真实样本核对；幂等映射损坏 → 拒绝读取；附件未下载 → 明确警告并保留 raw；不在本轮引入 Graph 运行时依赖。

## 6. 阻塞与外部依赖

M8.1.5 已于 2026-12-20 闭环；M8.2.7 已于 2026-12-24 验收通过；本阶段无剩余阻塞：

| 项 | 状态 | 结果 |
| --- | --- | --- |
| M8.2.7 真实 Graph 联调与样本核对 | 已验收（2026-12-24） | 真实设备码登录与导出完成（2026-12-23，脱敏计数：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0）；人工样本核对完成（样本数 ≥10）经用户裁定通过；验收见 [M8 验收](../../audits/2026-12-24-m8-acceptance.md) |

## 7. 追加临时待办

- 无。

## 8. 相关文档

- [候选规划草案（方案 A）](../drafts/2026-12-20-m8-candidate-planning.md)
- [M8 进度记录](../../audits/2026-12-20-m8-progress.md)
- [M8 验收（2026-12-24）](../../audits/2026-12-24-m8-acceptance.md)
- [下一阶段规划草案](../drafts/2026-12-24-next-stage-planning.md)
- [M7 验收](../../audits/2026-12-19-m7-acceptance.md)
- [Microsoft To Do 迁移调研](../../design/05-migration-microsoft-todo.md)
- [Microsoft To Do 迁入指南](../../guides/microsoft-todo-migration.md)
- [阶段索引](../roadmap.md)
