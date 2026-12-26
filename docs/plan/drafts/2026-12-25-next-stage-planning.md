# 下一阶段候选规划评估草案（2026-12-25）

> 版本：v0.3 │ 日期：2026-12-26 │ 状态：**M10 已验收归档（6 / 6，2026-12-26）；K3–K7 仍为未授权候选**
> 依据：[规划规范](../../standards/planning.md)、[M10 验收](../../audits/2026-12-26-m10-acceptance.md)、[M10 归档](../archive/todo-archive-phases-m10.md)、[M9 验收](../../audits/2026-12-25-m9-acceptance.md)、[M9 归档](../archive/todo-archive-phases-m9.md)、[Backlog](../backlog.md)、[阶段索引](../roadmap.md)、[真实环境 runbook](../../guides/real-environment-runbook.md)、[多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md)、[Postgres 演练方案](../../design/15-postgres-rehearsal.md)。
> 口径：本文保留 M9 归档后的下一阶段候选评估与决策记录；文中的 **K1–K7 是草案代号，已登记切片映射到 M10.1 / M10.2（K3–K7 仍非正式阶段）。**
> 决策结果（2026-12-25）：N1 选择组合 A（K1.1–K1.3 + K2.1–K2.3；B26 后置）；N2 按草案推荐默认登记 6 个原子切片、容量 4–10 人日（计划 9 人日）；N3 未提供外部设备 / 凭据（K3 / K4 留 Backlog）；N4 保持 SQLite 单实例；N5 暂缓 K5；N6 不额外启动依赖升级与无触发候选。M9 已闭环条目（M9.1.1–M9.1.5、M9.2.1–M9.2.3、M9.3.1–M9.3.2）不得重开；既有裁定 N4 / N5（旧稿 D4 / D5）：SQLite 单实例默认与环境类留 Backlog 不变，待用户另案拍板。**M10 组合 A 已于 2026-12-26 验收归档（6 / 6，见 [M10 验收](../../audits/2026-12-26-m10-acceptance.md)），K1.3 匿名化 / 物理清理未授权、仍未实现；K3–K7 仍未授权。**
> 事实快照：2026-12-25（HEAD `ef9fb55`，`origin/master` 同步；闭门文档提交 / 发布状态见 §1）。未读取或打印 `migration/` 真实数据 / 样本 / token，本草案为纯文档评估。

## 0. 摘要

- **M9 已收口**：M9 于 2026-12-25 验收归档 **10 / 10**（M9.1 5 / 5 + M9.2 3 / 3 + M9.3 2 / 2），见 [M9 验收](../../audits/2026-12-25-m9-acceptance.md) 与 [M9 归档](../archive/todo-archive-phases-m9.md)。C1-R.4 依据用户 2026-12-25 本机确认完成并可用；仓库 / AI 未独立复核真实计数、备份 / 回滚细节或幂等重跑次数。
- **推荐主组合（组合 A）**：**K1 维护者 CLI（B38） + K2 测试基建与文案回归包（B36 + B37 + B13；B26 可选后置）**，核心估算约 **4–9.5 人日**（含 B26 另加 0.5–1 人日），不依赖真机 / 外部凭据 / 长期实例，可在用户授权登记后自动推进。首切片建议 **K1.1 维护者 CLI 只读盘点与安全确认契约**，随后 K1.2 / K1.3，再并行 K2.1 → K2.2 → K2.3。
- **原 C4–C7 重排**：原 C4 拆成 **K1（B38，可自动）** 与 **K3（B15+B17，依赖机器 / 长期实例）**；原 C5 → **K4（真机与互操作，外部设备 / 凭据）**；原 C6 → **K6（多实例 / Postgres 路径，当前不推荐启动）**；原 C7 → **K5（AI / MCP 实用化，依赖真实宿主与付费 provider / 预算）**。不照搬旧编号，不自动启动。
- **不推荐现在启动**：K6（13–23 人日起且无多实例信号）、K5（缺真实宿主 / LLM provider / 预算）、K4（缺设备 / HTTPS / VAPID / 第三方客户端 / 凭据）、K3（缺两台机器 / 长期实例 / `CRON_SECRET`）、K7（B39/B40/B16/B08–B10 触发条件未出现）。无环境不得伪造设备 / 凭据 / soak 证据。
- **待用户拍板 6 项**：见 §6（组合与范围、容量与切片、外部环境 / 凭据 / 设备、SQLite 单实例与多实例、AI/MCP 宿主与 LLM、依赖升级与其他低优先候选）。

## 1. 事实基线（可复算）

| 事实 | 当前值 / 证据 |
| --- | --- |
| 仓库状态 | `git rev-parse HEAD` = `ef9fb55`（`docs(plan): 归档 M9 并同步阶段与候选记录`）；`git status -sb` 干净；`origin/master` 同 `ef9fb55`。此前功能提交 `76e872c`（`fix(tasks): 避免快速添加与同步刷新并发产生重复任务`）。 |
| 当前阶段 | 评估时事实快照：`docs/plan/todo.md` 明示当前无进行中阶段；登记后当前阶段为 M10（组合 A，见 §0 决策结果与 [M10 归档](../archive/todo-archive-phases-m10.md)）；M10 已于 2026-12-26 验收归档（6 / 6），当前无进行中阶段；M9 正文已归档到 `docs/plan/archive/todo-archive-phases-m9.md`，M9 验收见 `docs/audits/2026-12-25-m9-acceptance.md`。 |
| M9 结果 / 残余 | M9 10 / 10；M9.1.5 / C1-R.4 由用户 2026-12-25 本机确认完成可用（仓库未独立复核真实计数 / 备份回滚 / 幂等重跑细节，未编造脱敏计数）。残余：SSE 单实例内存事件总线、`change_log` 90 天自动清理未实现、真机 / iOS 安全区 / 真实软键盘 / 触摸惯性未验收、附件内容默认不下载；见 [M9 验收](../../audits/2026-12-25-m9-acceptance.md) §4。 |
| CI 快照 | 最新文档提交 `ef9fb55`：run `51786963124` Test success、run `51786962276` CodeQL success；功能提交 `76e872c`：run `51722642984` Test、`51722642983` E2E、`51722643085` Publish Docker Image、`51722641946` CodeQL 均 success；周回归 run `51782376323` success（`gh run list`，2026-12-25）。 |
| 发布 / 告警 | `git ls-remote --tags origin` 无标签、`gh release list` 无 release；`gh api .../dependabot/alerts?state=open` 与 `.../code-scanning/alerts?state=open` 在检查时均返回空；未自动发布 / 发包。 |
| 可用工具与缺口 | `package.json` scripts 已有 `user:create`、`db:backup`、`db:restore`、`reminder:soak`、`test:e2e`、`test:visual`、`check`、`fixtures:boundary` 等；`scripts/` 仅有 `create-user.ts` 用于账号创建，**没有用户列表 / 禁用 / 重置密码 / 删除 / 撤销会话的维护 CLI**（对应 Backlog B38）；没有管理后台（B39）、SMTP 邮件服务（B40）、CalDAV（B16）。 |
| M9 已闭环不重开 | B44 与 B41 / B24（M9.3）、C1-R / C2 主体（M9.1 / M9.2）已完成并归档；B13、B03 / B15 / B17 / B18 / B19 / B25 / B27、B36 / B37 / B38 / B39 / B40、B21 / B22 / B23 / B26 / B16 / B08 / B09 / B10 仍在 [Backlog](../backlog.md)，状态未提升。 |

**可复算命令（只读，不触碰真实数据 / token）**：

```bash
git rev-parse HEAD && git status -sb && git log --oneline -6
gh run list --repo CaoMeiYouRen/caomei-todo --limit 8 \
  --json databaseId,workflowName,event,status,conclusion,headSha \
  --jq '.[] | [.databaseId,.workflowName,.event,.status,.conclusion,.headSha[0:7]] | @tsv'
git ls-remote --tags origin | tail -5
gh release list --repo CaoMeiYouRen/caomei-todo --limit 5
gh api repos/CaoMeiYouRen/caomei-todo/dependabot/alerts?state=open --jq 'length'
gh api repos/CaoMeiYouRen/caomei-todo/code-scanning/alerts?state=open --jq 'length'
sed -n '1,90p' docs/plan/backlog.md
```

## 2. 约束、估算口径与不做什么

- **本轮边界**：仅产出评估草案与指针；不创建阶段编号、不改 `docs/plan/todo.md` 当前阶段、不把任何 Backlog 行升级为已登记、不改运行代码 / 依赖 / 数据库 / `AGENTS.md`、不读取真实数据或 token、不自动发布。
- **红线继承**：真实 To Do 导出 / 样本 / 任务 / 邮件 / token 永不入库、日志、CI、会话或 AI；Graph 不作为运行时依赖；不自动写生产库 / 不自动删除既有数据；用户数据写入或安全边界变更须 `security-guardian` 与独立 Review Gate；测试只用合成 fixture；真机 / 外部环境验收不得以视口模拟冒充。
- **既有裁定**：N4 / 旧稿 D4 默认保持 **SQLite 单实例**、不启 Postgres / MySQL / 原生壳层；N5 / 旧稿 D5 环境类验收与外部凭据留 Backlog；B13 / B25 等未上收；M9 归档正文与验收不重写。
- **估算口径**：业余时间粗略人日，含实现与常规测试，不含用户外部等待（设备采购 / 凭据审批 / 72h soak 等待 / 真实数据整理）；不构成工期承诺。每个候选必须给出可证伪验收、依赖、风险与放弃 / 降级条件。
- **自动推进定义**：仅指“不依赖用户提供设备 / 外部凭据 / 付费账号 / 第二台机器，且不触碰真实数据”的仓库内实现与测试；仍需用户先授权范围 / 容量，并过质量门与 Review Gate。

## 3. 候选总览与旧候选重排

### 3.1 原 C4–C7 到新草案代号的映射

| 旧草案项 | 原内容 | 2026-12-25 处理 | 理由（事实依据） |
| --- | --- | --- | --- |
| 原 C4 | B38 + B15 + B17 合并为实例运维与数据安全 | 拆为 **K1（B38）** 与 **K3（B15+B17）**；不建议一开始合并登记 | B38 可仓库内自动推进（[Backlog](../backlog.md) B38 4/3；`package.json` 仅 `user:create`）；B15/B17 需跨机 / 长期实例 / `CRON_SECRET`（Backlog B15、B17） |
| 原 C5 | B03 / B18 / B25 / B27（附 B19）真机与互操作 | **K4** 保持单列、不启动 | 依赖真机、HTTPS / VAPID、Thunderbird / Apple、外部通道凭据；现有 [真实环境 runbook](../../guides/real-environment-runbook.md) 仅可准备，不伪造结果 |
| 原 C6 | Postgres 先行（含 MySQL / OIDC / S3 / 壳层 / CalDAV 仅评估） | **K6**（并把 B23 多实例限流归入依赖链） | N4（旧稿 D4）已确认 SQLite 单实例默认；多库 / 多实例无当前需求信号，审计与演练方案见 [多库审计](../../audits/2026-12-19-arch-multi-db.md)、[Postgres 演练](../../design/15-postgres-rehearsal.md) |
| 原 C7 | B21 真实 MCP 宿主 + B22 真实 LLM 运行时 | **K5** | 依赖真实宿主环境、provider / 预算 / 密钥；无这些前置时不得付费调用或伪造宿主结果 |
| 新增 | B36 + B37 + B13（+ 可选 B26） | **K2 测试基建与文案回归包** | M9 新增大量 E2E / PWA / 同步测试与 hydration 等待（`54591e8`、`7060ce8`、`76e872c`），Backlog B36 / B37 / B13 均标注计划且无外部依赖，适合作为低成本质量包 |
| 原低优先 | B39 / B40 / B16 / B08 / B09 / B10 | **K7** 暂缓评估 | B39 仅开放注册 / 多人托管触发；B40 需 SMTP；B16 为 2026-12-07 暂缓；B08–B10 依赖 caomei-ui 上游 / 未达三条标准 |

### 3.2 候选总览

| 代号 | 候选（含 Backlog 编号） | 是否可自动推进 | 粗估（人日） | 外部 / 前置依赖 | 建议 |
| --- | --- | --- | --- | --- | --- |
| K1 | 实例维护者 CLI（B38） | **是**（授权阶段后） | 2–4 | 现有 better-auth 表、`scripts/create-user.ts`、备份脚本；无 SMTP / 无设备 | **推荐优先** |
| K2 | 测试基建与文案回归包（B36 + B37 + B13；B26 可选后置） | **是** | 2–5.5（含 B26 加 0.5–1） | 现有 E2E / 视觉 / boundary fixture / 文档；无外部 | **推荐并行 / 紧随 K1** |
| K3 | 跨机器备份恢复 + 72h soak（B15 + B17） | 否（仅可准备） | 1–2.5 + 72h 等待 | 两台机器、长期实例、`CRON_SECRET`、源 / 目标环境 | 条件候选，环境到位再做 |
| K4 | 真机与互操作验收包（B03 + B18 + B25 + B27 + B19） | 否 | 2–4 + 环境等待 | iPhone / Android / Windows、HTTPS / VAPID、Thunderbird / Apple、外部凭据 | 条件候选，无环境留 Backlog |
| K5 | AI / MCP 实用化（B21 + B22） | 否 | 5–10 | 真实 MCP 宿主、LLM provider / 预算 / 密钥 | 不推荐主动启动 |
| K6 | 多实例 / Postgres 路径（原 C6 + B23；OIDC / S3 / 壳层 / CalDAV 仅评估） | 否 | 13–23（MySQL 另 4–7 条件；B23 另 1–3；评估 1–3） | 用户明确多实例 / 跨主机需求；多库审计 / 演练方案 | 不推荐现在启动 |
| K7 | 管理后台 / 邮件自助 / 低优先 UI（B39 + B40 + B16 + B08 / B09 / B10） | 否 | 5–14+（评估 / 暂缓） | SMTP、开放注册 / 多用户、caomei-ui 上游、单独产品决定 | 暂缓，不纳入本轮 |

> 所有估算是草案初估，正式立项时须拆分到单条目 ≤10 文件 / ≤800 行新增并重估容量；不因本表而升级任何 Backlog 状态。

## 4. 候选详情（目标、切片、验收、依赖、风险与放弃条件）

### K1 实例维护者 CLI（B38）

- **目标**：解决无 SMTP / 无管理后台时自托管实例的账号维护问题；在 CLI 内提供可审计、可回滚 / 可确认的用户管理能力，不读取任务正文。
- **范围 / 建议切片**：
  - **K1.1 只读盘点与安全契约**：用户列表 / 单用户信息（仅 id、email、显示名、禁用状态、会话数量等元数据；不输出密码哈希 / token / 任务内容），dry-run / 确认参数约定与退出码；单测与 CLI 冒烟。
  - **K1.2 禁用 / 启用与撤销会话**：禁用用户后无法登录；撤销会话后既有 cookie / session 失效；支持 dry-run 预览影响；不修改任务数据。
  - **K1.3 重置密码与删除 / 匿名化边界**：重置密码使旧会话失效；删除用户必须遵守“[不删除用户数据：删除一律软删除 + 可恢复](../../../AGENTS.md)”红线：默认不物理级联删除任务 / 附件等用户数据，优先以禁用 / 匿名化 / 保留数据策略替代；只有在用户单独授权且先备份、明确数据保留策略时才设计物理清理流程，且必须显式确认与 dry-run；单测覆盖错误 / 不存在 / 重复操作。
- **可证伪验收标准**：
  1. 只读命令在所有测试场景不写出密码哈希、token、任务 / 邮件正文；日志仅含用户标识与计数；
  2. 禁用用户登录返回失败，已存在会话在撤销 / 禁用后不可继续访问受保护 API；启用 / 重置后旧凭据失效且可重新登录；
  3. 重置 / 删除或匿名化等破坏性操作无显式确认不执行，dry-run 不改 DB；默认路径不物理删除任务 / 附件数据，失败不产生半成品；
  4. 合成 SQLite fixture 单测 / CLI 冒烟通过；`pnpm check`、文档门禁、独立 Review Gate 与 `security-guardian` 审查通过；不自动发布。
- **依赖 / 外部条件**：既有 `user` / better-auth session 表与迁移；`scripts/create-user.ts` 模式；`db:backup` / `db:restore` 说明；无需 SMTP、设备或外部凭据。可自动推进（需先获阶段授权）。
- **风险与放弃 / 降级条件**：若“删除用户”需要物理级联删除任务 / 附件，与项目「不删除用户数据：删除一律软删除 + 可恢复」红线冲突 → 暂停该子项，降级为禁用 / 匿名化或等用户单独授权清理策略；若需要 impersonation、读取任务正文或 Web 管理后台 → 不属于 K1，转 B39 / 另案；若 better-auth 版本无法可靠撤销会话 → 先停该切片并记录阻塞，只交付只读 + 禁用；若用户不自托管 / 无账号维护需求 → 留 Backlog 不启动。
- **粗估**：2–4 人日（K1.1 约 0.5–1；K1.2 约 1–1.5；K1.3 约 0.5–1.5）。

### K2 测试基建与文案回归包（B36 + B37 + B13；B26 可选）

- **目标**：收敛 M9 新增 E2E / hydration 等待后的测试基建脆弱点，并补齐 en-US 长文案真实浏览器回归；低成本、无外部环境。
- **范围 / 建议切片**：
  - **K2.1 B36 E2E 工作流漂移机检**：脚本校验 `.github/workflows` 与实际 `package.json` / 浏览器安装 / 字体 / 性能预算 env 的一致性；负例 fixture 必须失败；CI 接入后漂移可见。
  - **K2.2 B37 hydration 等待推广**：提供 `gotoHydrated` / fixture 封装，仅迁移满足判据的用例（完整文档加载 + 首个动作依赖客户端监听 / `onMounted` 状态且无同步屏障），不大面积盲改；对已迁移用例加可复现失败 / 通过断言。
  - **K2.3 B13 en-US 长文案回归**：真实 Chromium 覆盖关键页面（列表 / 设置 / 任务创建 / AI 验收等）在 en-US 与长文案、亮暗、目标视口下无截断 / 横向溢出；截图 / metrics 留存 artifacts；不扩大为全站 i18n 重写。
  - **K2.4（可选后置）B26 提醒投递记录分页**：仅在其他切片完成后按容量决定；API 分页边界（page / limit / 空页 / 非法参数）与 UI 列表测试；当前默认不纳入核心包，避免扩大范围。
- **可证伪验收标准**：
  1. K2.1 注入工作流漂移负例脚本返回非零并给出具体漂移项，修复后返回零；除修复已识别的 B36 漂移（如 `test.yml` e2e-smoke 字体）外，不改变 workflow 触发 / 权限 / 任务语义；
  2. K2.2 迁移清单可复算（仅判据满足的用例），新增用例在无 hydration 等待时能稳定复现失败、套用后稳定通过；未修改无关断言；
  3. K2.3 目标页面 en-US 亮 / 暗与视口矩阵无横向溢出、无文案截断（关键文案可见），真实 Chromium 证据与摘要注明视口 / 浏览器边界；
  4. K2.4（如启用）分页接口有单测 / E2E，非法参数 400 且不泄露内容；
  5. 全部切片 `pnpm check` 与相关 E2E / 视觉门禁通过、独立 Review Gate Pass。
- **依赖 / 外部条件**：`package.json` scripts、`.github/workflows`、现有 Playwright 配置、`docs/audits/2026-12-24-ui-c2-sync-mobile.md` / `2026-12-24-ui-u1.md` 证据、已有 boundary fixture；无需设备 / 凭据 / 外部账号。
- **风险与放弃 / 降级条件**：B36 规则过严导致正常 workflow 改动反复失败 → 只校验稳定契约并允许显式豁免文档；B37 大面积迁移导致 diff 膨胀或掩盖真实问题 → 仅迁移判据满足用例，超出即停；B13 发现需要组件库 / 全站改版 → 转独立 Backlog，不扩大；B26 若容量不足不纳入核心 K2。
- **粗估**：K2.1 0.5–1.5；K2.2 1–2.5；K2.3 0.5–1.5；核心 K2 合计 2–5.5 人日；B26 可选 0.5–1 人日。

### K3 跨机器备份 / 恢复与 72h soak（B15 + B17）

- **目标**：在用户提供第二台机器 / 长期运行实例时，通过真实跨机器备份恢复与 72 小时提醒 soak 关闭环境类遗留；无环境时不伪造结果。
- **范围 / 建议切片**：
  - **K3.1 B15 跨机器备份 / 恢复演练**：源机按 `db:backup`（禁止裸拷 WAL / 数据库文件）产出备份集，目标机按 `db:restore` 恢复；核对核心表 / 附件 / 背景文件计数与 manifest 一致；无 `--force` 拒绝覆盖、换入失败回滚；贴脱敏计数与命令记录。
  - **K3.2 B17 72h soak / 部署观测**：长期实例设置 `CRON_SECRET`，执行 `reminder:soak` / 运行观测；记录 72 小时 `lastTickAt` 连续、无重复 `fireId`、失败按配置升级到 `awaiting_human`、清理任务正常；按 [真实环境 runbook](../../guides/real-environment-runbook.md) 与证据模板归档。
- **可证伪验收标准**：
  1. 跨机恢复后抽样记录可解析、核心表计数与附件 / 背景文件数量和 manifest 一致；未使用 `--force` 时拒绝覆盖；恢复失败不污染目标实例；
  2. 72 小时观测证据包含连续时间窗口与计数、无重复 `fireId`、失败升级路径可查；不允许用缩短时间 / 伪造日志替代；
  3. 证据不含真实任务 / 邮件 / token、密钥仅环境变量；`security-guardian` / 运维审查通过。
- **依赖 / 外部条件**：源 / 目标机器、可长期运行实例、`CRON_SECRET`、操作时间窗；需要用户提供环境并确认演练时间。**当前无环境：仅可准备检查表 / 文档，不执行、不伪造；可自动推进=否。**
- **风险与放弃 / 降级条件**：无机器 / 无长期实例 / 无 `CRON_SECRET` → 留在 Backlog，不启动；仅有一台机器时可只做本地恢复回归（不标记跨机完成）；出现数据不一致先停并回滚，不继续 soak。
- **粗估**：K3.1 0.5–1.5 人日；K3.2 0.5–1 人日 + 72 小时等待；合计 1–2.5 人日 + 环境等待。

### K4 真机与互操作验收包（B03 + B18 + B25 + B27 + B19）

- **目标**：在用户提供真机、HTTPS / VAPID 与第三方客户端 / 外部凭据后，按 runbook 完成真机与互操作验收并如实记录 Pass / Fail；不以移动视口模拟替代真机。
- **范围 / 建议切片**：
  - **K4.1 B03 真机验收**：iPhone Safari / Android Chrome 的 `dvh`、软键盘、触摸惯性、拖拽、捏合、安全区逐项判定。
  - **K4.2 B25 iOS 主屏**：主屏安装、standalone、通知权限 / 锁屏到达与离线恢复；iOS 门禁按产品边界降级为提示，不承诺必达。
  - **K4.3 B18 真实 Web Push**：桌面 Chrome / HTTPS 与 Android 锁屏到达、权限重置恢复入口与延迟边界；记录真实延迟不夸大为必达。
  - **K4.4 B27 第三方 ICS**：Thunderbird Lightning / Apple 提醒导入计数、时间、中文 / emoji / 换行与 RRULE 降级记录。
  - **K4.5 B19 外部通道（可选）**：有凭据时发送测试提醒并记录；无凭据只保留 runbook，不写密钥。
- **可证伪验收标准**：按 [真实环境 runbook](../../guides/real-environment-runbook.md) 每项给出 Pass / Fail、设备 / 浏览器版本、复现步骤与脱敏证据；无设备 / 凭据项标记 blocked，禁止用 Playwright 视口截图代替真机结果；token / 凭据不入库、不打印。
- **依赖 / 外部条件**：iPhone / Android / Windows、HTTPS 站点与 VAPID、Thunderbird / Apple 提醒、外部通道凭据；均需用户明确提供。**可自动推进=否**（仅可准备 runbook / 证据模板，runbook 已存在）。
- **风险与放弃 / 降级条件**：无设备 / 无凭据 / 无 HTTPS 站点 → 保持 Backlog；发现缺陷另估 1–3 人日并单列，不能夹带大改；用户仅要求单一设备时按设备子项单独验收，不宣称全矩阵。
- **粗估**：2–4 人日 + 环境等待（按可用子项递减）。

### K5 AI / MCP 实用化（B21 + B22）

- **目标**：仅在用户提供真实 MCP 宿主及可选真实 LLM provider / 预算 / 密钥时，验证宿主工具发现与调用、真实 LLM 运行时 MVP；不改变“AI 不直接完成、转人工验收”红线。
- **范围 / 建议切片**：
  - **K5.1 B21 真实 MCP 宿主联调**：Claude Desktop / Cursor 等宿主发现并调用 7 工具；scope 越权拒绝、写操作幂等与审计可查；无宿主仅保留契约 / 录制验证。
  - **K5.2 B22 真实 LLM 运行时 MVP**：provider / 模型仅环境变量，密钥不落日志 / 仓库；预算超限拦截、失败转 `awaiting_human`；mock / 录制响应单测不依赖付费调用。
  - **K5.3 运行与安全审计**：说明文档、密钥 / 成本 / 失败语义、审计摘要。
- **可证伪验收标准**：真实宿主可完成工具发现与调用；scope 越权被拒；幂等 / 审计记录可查；LLM provider 可替换且密钥不出现在日志 / 仓库；预算超限与失败转人工有测试；不自动确认完成任务。
- **依赖 / 外部条件**：真实 MCP 宿主（桌面客户端）、LLM provider / 预算 / 密钥 / 网络；均需用户单独授权。**可自动推进=否**（无宿主 / provider 时仅有文档 / mock 单测，不等于完成 B21/B22）。
- **风险与放弃 / 降级条件**：无宿主或无预算 / 密钥 → 不启动、不留半成品；成本 / 输出不可靠 → 先停下补审计与预算控制；如果需求只是外部 MCP 接入而非内置 LLM，不启动 K5.2。
- **粗估**：K5.1 1–2 人日；K5.2 4–8 人日；合计 5–10 人日（不含外部等待）。

### K6 多实例 / Postgres 路径（原 C6 + B23；OIDC / S3 / 壳层 / CalDAV 仅评估）

- **目标**：仅在用户明确改变既有 N4（旧稿 D4，SQLite 单实例默认）并确认真实多实例 / 跨主机 / 跨库需求时，提供 Postgres 可移植路径；当前不启动。
- **范围 / 建议切片**：
  - **K6.1 Postgres P0–P3**：空库顺序迁移与幂等重启、跨库核心集成 / e2e、SQLite 默认路径零回归、事务并发 / 唯一冲突；CI service 与备份 / 恢复演练证据；依赖 [多库审计](../../audits/2026-12-19-arch-multi-db.md) 与 [Postgres 演练方案](../../design/15-postgres-rehearsal.md)。
  - **K6.2 MySQL（条件）**：仅在 Postgres 通过后按审计追加适配；不早于 K6.1。
  - **K6.3 OIDC / S3 / 原生壳层 / CalDAV（仅评估）**：各写 ADR / 触发条件，不实现；壳层需另估并处理签名 / 发布成本。
  - **B23 多实例限流与审计分页**：与多实例目标绑定，需共享计数（如 Redis）与审计分页；当前单实例不启动。
- **可证伪验收标准**：Postgres 空库迁移 / 重启幂等、跨库核心流程集成通过、SQLite 默认回归零失败、并发 / 唯一冲突 / 备份恢复证据可复算；MySQL 仅在 K6.1 通过后评估；未触发多实例需求时不允许为了“兼容”牺牲 SQLite 默认路径。
- **依赖 / 外部条件**：用户明确多实例 / 跨主机需求与数据库运维护持；Postgres / MySQL 服务 / CI；本项与既有 N4（SQLite 单实例）默认冲突，须先获架构变更授权。**可自动推进=否**。
- **风险与放弃 / 降级条件**：仅单实例多端使用 → 保持 SQLite，不启动；超过 13–23 人日或迁移改动横跨 >10 文件 / >800 行 → 必须拆分并重新向用户确认容量；多库需求不明确 → 留评估文档，不启动实现；MySQL / OIDC / S3 / 壳层 / CalDAV 不随 Postgres 附带实现。
- **粗估**：K6.1 13–23 人日；K6.2 4–7 人日（条件）；K6.3 1–3 人日仅评估；B23 另估 1–3 人日（与多实例一起）；不纳入当前推荐容量。

### K7 管理后台 / 邮件自助 / 低优先 UI（B39 + B40 + B16 + B08 / B09 / B10）

- **目标**：登记产品触发型与上游依赖候选项，避免长期无触发挂在待办；当前不启动。
- **范围**：B39 最小管理后台（仅在开放注册 / 多人托管时评估）、B40 邮件服务与账户自助（需 SMTP / 非技术用户自助恢复触发）、B16 CalDAV（2026-12-07 已暂缓）、B08 分组虚拟列表 + 拖拽（上游无组合保证）、B09 ActionSheet 多档高度、B10 全屏 Dialog（caomei-ui 能力缺口，未满足三条标准）。
- **范围 / 暂缓子项评估**（全部不纳入本轮容量）：

| 子项 | 触发条件 | 若未来启动的最小验收 | 粗估 |
| --- | --- | --- | --- |
| B39 最小管理后台 | 开放注册或多人托管 | 只读用户 / 实例元数据与状态操作，不读任务正文、不做 impersonation；真实浏览器 + `security-guardian` | 1–2 人日（评估） |
| B40 邮件服务 / 账户自助 | 用户提供 SMTP / 非技术用户自助恢复 | 邮箱验证 / 改邮箱 / 找回密码流程与安全测试；无 SMTP 不启动 | 2–4 人日 + SMTP 环境 |
| B16 CalDAV VTODO | 用户重新提出需求 | ADR 与兼容性验证；未提出保持 Backlog | 1–3 人日（评估） |
| B08 / B09 / B10 caomei-ui 组合缺口 | 上游能力就绪或满足三条刚需判据 | 仅在 caomei-ui 提供或用户明确授权后做 UI 验证；不在应用层复制组件 | 1–5 人日（上游依赖） |

- **可证伪验收标准**：当前不满足启动触发条件（无开放注册 / 无 SMTP / 无上游组件支持 / 无用户明确特化需求），本轮不给出可执行验收承诺；任一子项未来启动前须按上表重新评估，并写清安全边界、API 合同、真实浏览器 / 上游依赖证据，通过 `security-guardian` / UI 验证 / Review Gate。
- **依赖 / 外部条件**：B39 需开放注册或多人托管需求；B40 需 SMTP 与账户自助恢复需求；B16 需用户重新提出 CalDAV 需求；B08 / B09 / B10 需 caomei-ui 上游能力与三条刚需判据成立。
- **放弃 / 降级条件**：保持 Backlog，不因容量填充而启动；上游能力就绪或用户明确要求时再另立评估；不得把这些候选项混入 K1 / K2 自动推进包。
- **是否可自动推进**：**否**（依赖产品触发 / 上游 / 外部 SMTP 条件）。
- **粗估**：仅作粗略上限参考 5–14+ 人日（若全做），**不纳入当前推荐容量**；是否纳入由用户拍板。

## 5. 组合方案与推荐

| 组合 | 内容 | 粗估容量 | 外部依赖 | 价值 / 风险 | 推荐度 |
| --- | --- | --- | --- | --- | --- |
| **A（推荐主方案）** | **K1（B38 维护者 CLI）+ K2 核心（B36 + B37 + B13；B26 可选后置）** | 4–9.5 人日（含 B26 4.5–10.5） | 无设备 / 无凭据 / 无长期实例；仅需用户授权阶段与容量 | 直接解决无 SMTP 账号维护痛点，并补测试基建与 en-US 文案回归；风险低、全部可自动推进；不触碰真实数据与架构边界 | **推荐** |
| B（最小运维起步） | 仅 K1（B38） | 2–4 人日 | 无 | 容量最省，先补账号安全/运维；测试基建延后 | 次选（容量有限时） |
| C（运维 + 条件环境包） | K1 + K3（B15+B17）+ K2 可选 | 3–6.5 人日 + 72h 等待 + 外部机器（不含可选 K2；含 K2 另加 2–5.5 人日） | 需两台机器 / 长期实例 / `CRON_SECRET` | 可一次关掉运维 + 环境遗留；无环境则 K3 阻塞 | 条件次选（用户提供环境后） |
| D（真机 / 多实例 / AI 投资包） | K4 + K5 + K6（按需） | 20–37+ 人日 + 大量外部等待 | 设备 / HTTPS / VAPID / 第三方客户端 / MCP 宿主 / LLM 密钥 / 多实例架构 | 回报不确定、外部依赖重、与 SQLite 单实例默认冲突；不推荐现在启动 | 不推荐（除非用户明确改变优先级） |

- **首切片顺序（组合 A 若获授权）**：**K1.1 只读盘点与安全确认契约 → K1.2 禁用 / 撤销会话 → K1.3 重置密码 / 删除**；**K2.1 B36 工作流漂移机检 → K2.2 B37 hydration 等待推广（限量）→ K2.3 B13 en-US 长文案回归**；K2.4 B26 仅在容量余量且用户同意时后置。
- **不推荐项及理由**：
  - **K6（Postgres / 多实例）**：当前单实例默认且没有多实例信号，13–23 人日起，改动面横跨多库迁移 / 并发 / 备份；先保持 SQLite。
  - **K5（AI / MCP 实用化）**：缺真实 MCP 宿主与 LLM 预算 / 密钥，真实调用成本与安全边界未授权；不自动启动。
  - **K4（真机与互操作）**：缺设备 / HTTPS / VAPID / 第三方客户端 / 外部通道凭据；当前只能保留 runbook，不准用视口模拟替代。
  - **K3（跨机器 / 72h soak）**：缺第二台机器 / 长期实例 / `CRON_SECRET`；无环境不伪造。
  - **K7 / B26**：触发条件未出现或收益低，避免为凑容量扩大范围；M9 已完成的 B41 / B24 / B44 与 C1-R / C2 不得重开。

## 6. 待用户拍板项（≤6 项）

| 编号 | 决策点 | 建议默认 | 需要用户明确 |
| --- | --- | --- | --- |
| N1 | 下一阶段范围 / 组合 | **组合 A：K1 维护者 CLI + K2 核心测试基建与 B13 文案回归**（B26 后置）；预算有限时选组合 B（仅 K1）；提供环境后可加 K3 | 明确选择组合 A / B / C / 其他，授权另行登记阶段；未授权前不立项 |
| N2 | 容量与切片上限 | 建议核心 6 个原子切片（K1.1–K1.3、K2.1–K2.3），粗估 4–9.5 人日；按仓库规范单切片 ≤10 文件 / ≤800 行新增 | 确认是否按 8–10 人日规划容量、是否允许 B26 / B13 依余量调整 |
| N3 | 外部环境 / 凭据 / 设备 | B15/B17 需两台机器 + 长期实例 + `CRON_SECRET`；B18/B25/B03 需真机 + HTTPS / VAPID；B27 需 Thunderbird / Apple 提醒；B19 需外部通道凭据 | 当前是否提供任意一项；无则 K3 / K4 留 Backlog、不阻塞组合 A |
| N4 | 架构边界 N4（旧稿 D4）/ 多实例 | **保持 SQLite 单实例、不启 Postgres / MySQL / 原生壳层**；B23 多实例限流与 K6 不启动 | 如明确要多实例 / 跨主机，再单独授权 K6（13–23 人日起）并重新评估容量 |
| N5 | AI / MCP 实用化 | 暂缓 K5（B21 / B22）；不调用付费 LLM、不要求真实 MCP 宿主 | 若要启动，需提供真实宿主、LLM provider、预算与密钥授权，并另行安全审查 |
| N6 | 依赖升级与其他候选 | 当前 open Code Scanning / Dependabot 告警为 0（2026-12-25 检查）；是否安排主动依赖升级 / pnpm 工具链维护另立评估；B26、B39、B40、B16、B08–B10 默认留 Backlog | 是否把“主动依赖升级 / 安全告警清理”作为独立切片，及是否启用任一无触发候选 |

## 7. 执行前置与不做

- 本草案不创建阶段编号、不写入 `todo.md`、不改变任何 Backlog 状态；用户选择组合并授权后，由后续任务按 [规划规范](../../standards/planning.md) 正式登记阶段（含容量、原子条目、门槛与 Review Gate）。
- 启动前检查：`git status` 干净、文档门禁 / `pnpm check` 通过、用户明确范围 / 容量；若选择 K3/K4/K5/K6，须先确认对应外部条件与安全 / 架构顾问，未到位不得开工或伪造证据。
- 不把 M9 已归档内容重新包装成新候选；不修改 M8 / M9 归档正文；不将 B13 / B25 / 环境类候选悄悄上收或删除；不修改真实数据 / token / `migration/`；不自动发布 / 发包。
- M9 技术残余（SSE 单实例内存总线、`change_log` 90 天自动清理、附件内容默认不下载）记录在 [M9 验收](../../audits/2026-12-25-m9-acceptance.md) §4，不新增 Backlog 行、不伪装成新候选；如后续处理，SSE 多实例与日志清理归 K6 或另案评估，附件下载须单独授权且默认不做。
- 评估轮按任务边界未修改 `docs/plan/todo.md`（当时无进行中阶段保持）；2026-12-25 用户选择组合 A 后，登记轮已按 [规划规范](../../standards/planning.md) 同步 todo / roadmap / backlog 与 [路线图 §14](../../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)；M10 已于 2026-12-26 验收归档（6 / 6，见 [M10 验收](../../audits/2026-12-26-m10-acceptance.md) 与 [M10 归档](../archive/todo-archive-phases-m10.md)），K3–K7 仍为未授权候选。

## 8. 证据与参考

- [M10 验收](../../audits/2026-12-26-m10-acceptance.md)、[M10 归档](../archive/todo-archive-phases-m10.md)、[M9 收口](../../audits/2026-12-25-m9-acceptance.md) · [M9 归档](../archive/todo-archive-phases-m9.md) · [M9 规划依据（已归档）](./2026-12-24-next-stage-planning.md)。
- 规划与候选：[规划规范](../../standards/planning.md)、[Backlog](../backlog.md)、[阶段索引](../roadmap.md)、[待办归档](../todo-archive.md)、[M8 归档](../archive/todo-archive-phases-m8.md)。
- 外部环境 / 架构：[真实环境 runbook](../../guides/real-environment-runbook.md)、[验收证据模板](../../guides/acceptance-evidence-template.md)、[多库可移植性审计](../../audits/2026-12-19-arch-multi-db.md)、[Postgres 演练方案](../../design/15-postgres-rehearsal.md)、[E1 复评结论](../../design/14-e1-review.md)。
- 代码 / 工具基线：`package.json` scripts（`user:create`、`db:backup`、`db:restore`、`reminder:soak`、`test:e2e`、`test:visual`、`check`、`fixtures:boundary`）；`scripts/create-user.ts`、`scripts/backup-database.mjs`、`scripts/restore-database.mjs`、`scripts/reminder-soak.mjs`。
- 最近审计摘要：[C2 同步 / 移动审计](../../audits/2026-12-24-ui-c2-sync-mobile.md)、[同步恢复安全摘要](../../audits/2026-12-24-security-sync-recovery.md)、[U1 UI 审计](../../audits/2026-12-24-ui-u1.md)、[B44 安全摘要](../../audits/2026-12-24-security-boundary-fixture.md)、[C1-R 写入安全摘要](../../audits/2026-12-24-security-mstodo-apply-write.md)。
- 事实检查快照：HEAD `ef9fb55`（2026-12-25）；CI run `51786963124`（Test）/ `51786962276`（CodeQL）success；功能提交 `76e872c` 的 Test / E2E / Publish Docker Image / CodeQL 与周回归 `51782376323` success；无 Git tag / GitHub Release；open Dependabot / Code Scanning 告警为 0；任何后续变化以实时 `gh run list` / `git log` 为准。
