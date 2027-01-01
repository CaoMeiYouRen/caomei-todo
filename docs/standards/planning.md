# 规划规范

> 版本：v2.15 │ 日期：2026-12-31
> 参考 momei / dependfix / caomei-auth / caomei-ui 的规划载体与准入规则；本文件是 caomei-todo 的规划单一事实源。

## 1. 规划载体

| 载体 | 文件 | 职责 |
| --- | --- | --- |
| 路线图 | [docs/design/04-roadmap.md](../design/04-roadmap.md) | M0–M11 的范围、依赖、验收与停止点；长期方向的唯一事实源 |
| 阶段索引 | [docs/plan/roadmap.md](../plan/roadmap.md) | 只做阶段状态索引与链接，不复制范围 / 验收正文 |
| 待办 | [docs/plan/todo.md](../plan/todo.md) | 当前已授权阶段的进度表与原子条目 |
| Backlog | [docs/plan/backlog.md](../plan/backlog.md) | 已评估但未授权的候选、长期主线与冻结项 |
| 归档索引 | [docs/plan/todo-archive.md](../plan/todo-archive.md) | 已收口阶段的索引；阶段正文后续按需分片到 `archive/` |

> 不新增与上表职责重叠的规划文件。设计 / 决策文档仍在 `docs/design/0*-*.md`，规划文档只回答“现在做什么、接下来做什么、什么不做”。

## 2. 流转

```text
新需求 → 评估 → backlog.md → 用户明确决策 → todo.md 当前阶段 → 实施 + 提交 + 审计
                                                    ↓
                                    阶段收口 → todo-archive.md 索引
                                                    ↓
                                      roadmap 状态更新 / 下一阶段评估
```

## 3. 准入规则（hard requirement）

1. **Backlog 优先**：新功能、重构、体验优化、集成、监控等先评估并登记 `backlog.md`，不得直接写入 `todo.md`。
2. **不自动升级**：未经用户明确授权，backlog 候选不得进入 `todo.md`；AI 不得推断某条应作为最高优先级并默认启动。
3. **不擅自规划下一阶段**：当前阶段未收口前，不把下一阶段范围登记为 `todo.md` 当前阶段；候选只留在 backlog。
4. **不默认最高优先级**：阶段内条目组合由用户决策；同分时安全 / 已确认回归优先，其余按双轴建议排序。
5. **插队例外（仅三类）**：
   - 已确认的安全漏洞 / 依赖 CVE；
   - 破坏构建、发布或下游兼容的 blocker；
   - 直接影响可用性的生产故障 / 已确认回归。
6. **范围冻结**：一期范围以 [立项文件](../design/00-charter.md) 与 M0–M11 里程碑为准（M11 已于 2026-12-30 验收归档，当前无进行中阶段；M10 已于 2026-12-26 验收归档；2026-12-31 用户裁定 K3 取消、K4 延后，K5 拆分为 K5-A / K5-B 独立设计、K6 多实例延后并先评估 PostgreSQL+MySQL 兼容、K7 管理后台 / SMTP / 开放注册关系待评估，均未授权实现；后续阶段需另行授权登记）；未登记的功能默认不做。
7. **合规核验**：`code-reviewer` 在 Review Gate 检查准入与载体同步；违规即 Reject。

## 4. Backlog 双轴优先级

候选行必须给出 **重要度 1–5**、**紧急度 1–5** 与建议象限，并保留至少一项可复算依据（issue / PR / 文档 / 快照日期）。

| 轴 | 锚点 |
| --- | --- |
| 重要度 | 5 安全 / 数据正确性 / 阻断发布；4 主要用户路径或明确方向；3 有替代路径的收益；2 等价替代；1 可选增强 |
| 紧急度 | 5 已发生故障 / 告警；4 明确时间窗；3 下游等待或 workaround 有成本；2 条件触发；1 无时间压力 |

象限：重要 ≥4 且紧急 ≥4 → **立即**；重要 ≥4、紧急 ≤3 → **计划**；重要 ≤3、紧急 ≥4 → **补位**；其余 → **暂缓**。象限只影响顺序，不构成启动授权。

## 5. 阶段与条目

- 阶段聚焦 **3–6 条主线**，上限 8 条；单阶段建议 **10–15 个原子条目**，上限 20 条。
- 原子条目 = 一个可独立验收、可独立提交的逻辑变更；建议不超过 **10 个文件 / 800 行新增**（生成物不计）。超过必须拆分。
- 主线条目写 8 要素：目标、优先级、范围、验收标准（≥3 条可证伪）、不做什么、依赖、交付物、风险与缓解。
- 原子条目写 4 要素：目标、验收标准、交付物、依赖；其余继承主线。
- 禁止模糊口径：「优化一下」「先做最小版本」「后续完善」不构成验收。
- 状态只取：**未开始 / 进行中 / 已闭环 / 已阻塞**。

## 6. 进度表与状态同步

`todo.md` 当前阶段段首维护 6 列进度表，行 = 主线：

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |

- `小条目` 写「已闭环 / 总数」；`容量` 写「计划 → 实际 commits」。
- 分子只统计审计列为 `Review Gate Pass` 的条目；复审中 / Reject 不计入完成数。
- 开发前对齐 `todo.md` 与 `roadmap`；开发后回填状态、提交与审计结果。
- 禁止“代码完成但规划未同步”。

### 6.1 机器校验（`pnpm plan:check`）

`scripts/check-plan-progress.mjs` 在 `pnpm check` 与 CI `quality` job 中执行，规则编号如下：

| 编号 | 检查内容 |
| --- | --- |
| `phase-total` | 段首「进行中（x / N）」的 N = 进度表分母之和 = §4 原子条目数 |
| `phase-done` | 段首 x = 进度表分子之和 |
| `row-audit` | 分子 > 0 的行审计列必须是 `Review Gate Pass`；分子 = 0 的行审计列必须是 `—` |
| `row-commit` | 分子 > 0 的行提交列不得为空 |
| `row-status` | 状态只能是「未开始 / 进行中 / 已完成 / 已闭环 / 已阻塞」；满额行必须已完成；零分子行只能是未开始 / 进行中 / 已阻塞 |
| `capacity` | 每行容量必须是「计划 X → Y」且 Y ≤ X；门槛行声明的条目数与总人日区间要和进度表一致 |
| `archive-link` | `roadmap.md` 中已归档 / 已闭环阶段必须带 `archive` 或 `audits` 链接，且目标文件存在 |

**例外方式**：确有需要（如跨会话文档合并期）时，在 `todo.md` 写一行
`<!-- plan-progress: allow <规则编号> <原因> -->`，脚本会跳过该规则并把例外列进输出；
例外不删除，作为 Review Gate 的复核线索。例外只能用于文档同步期，不允许用来绕开审计列。

## 7. 中途发现事项

| 类 | 判定 | 落点 |
| --- | --- | --- |
| A 当前范围内 | 补足当前验收的配套工作 | 继续执行并补充说明 |
| B 允许插队 | 仅限 §3 第 5 条三类 | 写入 `todo.md`，标注原因与授权 |
| C 延期 | 体验优化、非阻塞重构、探索性能力 | `backlog.md` |
| D 用户授权追加 | 清单外但用户明确要求 | `todo.md` 末尾「追加临时待办」，不占编号 |

禁止静默把原子任务扩成新功能包。

## 8. 归档

- 阶段收口后，把阶段正文迁入 `todo-archive.md`（后续按需拆 `archive/todo-archive-phases-*.md`），`todo.md` 只保留“当前无进行中阶段”或下一阶段。
- `todo.md` 为「当前无进行中阶段」时，`pnpm plan:check` 只校验归档链接，不要求进度表。
- 已闭环 / 已归档内容不得在 `todo.md` 与 `backlog.md` 保留交付摘要。
- 归档时同步：`roadmap` 状态、ADR / 架构文档、`docs/plan/todo.md`、审计记录。
- 未闭环项必须有载体（issue / backlog / 待办），不能只留在会话里。

## 9. 本项目当前映射

- M0–M11 的范围与验收：`docs/design/04-roadmap.md`。
- 当前无进行中阶段；M11 本地数据生命周期与备份恢复补强已于 2026-12-30 验收归档（4 / 4；用户选择 A + B26：K8.1 / K8.2 / K8.3 / B26），见 `docs/audits/2026-12-30-m11-acceptance.md`、`docs/plan/archive/todo-archive-phases-m11.md` 与 `docs/plan/drafts/2026-12-30-next-stage-planning.md`。2026-12-31 用户裁定：K3 取消（不提供跨机备份 / 72h soak）；K4 延后（仅保留未来 Android / Windows 有限评估，不启动）；K5 必须做并拆分为 K5-A 应用内 AI / K5-B 外部 AI MCP/API 两条独立设计（未授权实现）；K6 多实例延后，若做多实例需先完成 PostgreSQL+MySQL 兼容路径（B47 评估 / 规划）；K7 管理后台 / SMTP / 开放注册关系待评估；后续用户指示「全部进行规划，然后排期」，全轨道规划与 §8 统一排期见 `docs/plan/drafts/2026-12-31-next-stage-planning.md`，仍未授权实现、未创建阶段。M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收归档（6 / 6），见 `docs/audits/2026-12-26-m10-acceptance.md` 与 `docs/plan/archive/todo-archive-phases-m10.md`；2026-12-29 用户明确授权追加的两项临时待办（不占阶段编号、不重开 M10）已完成：K1.3 匿名化 / 物理清理（`54a71ca`、`6628bfa`；`docs/audits/2026-12-29-security-user-maintenance-cleanup.md`）与 gotoHydrated 迁移（`6f97874`、`555a2fb`、`d99fab1`；`docs/standards/e2e-known-skips.md` §5）；2026-12-31 用户授权追加四项界面 / 体验修补（不占阶段编号）已完成：侧栏双高亮、图标与对齐统一、桌面完整创建入口、完成任务提示音（`2dcc6bf`、`e8bc0a1`、`b652f60`、`53faa29`；`docs/audits/2026-12-31-ui-sidebar-create-sound.md`）。
- M9 导入落地与多端体验收尾已于 2026-12-25 验收归档（10 / 10），见 `docs/audits/2026-12-25-m9-acceptance.md` 与 `docs/plan/archive/todo-archive-phases-m9.md`。
- 规划依据：`docs/plan/drafts/2026-12-24-next-stage-planning.md`（历史草案；M9 已归档）；`docs/plan/drafts/2026-12-25-next-stage-planning.md`（M10 已验收归档）；`docs/plan/drafts/2026-12-30-next-stage-planning.md`（M11 已验收归档）；`docs/plan/drafts/2026-12-31-next-stage-planning.md`（2026-12-31 用户裁定与 K5 / K6 / K7 评估，K3 取消、K4 延后；含 §8 全轨道统一排期；其余候选未授权，不自动启动）。
- 未授权候选：`docs/plan/backlog.md`。
- 已归档阶段：`docs/plan/todo-archive.md`；M0–M11 正文见 `docs/plan/archive/`。
- 阶段索引：`docs/plan/roadmap.md`。
