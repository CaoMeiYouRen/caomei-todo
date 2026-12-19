# M7 质量、发布与回归收口验收

> 日期：2026-12-19 │ 阶段：M7 │ 范围：[路线图 §10](../design/04-roadmap.md#10-m7-质量发布与回归收口)
> 正文与提交索引：[M7 归档](../plan/archive/todo-archive-phases-m7.md)。

## 1. 结论

**通过（有边界；2 项遗留待闭环）**：16 / 16 原子条目闭环；M7-A2–A7 有可复算证据；M7-A1 的发布机制与历史双架构发布已验证，但 2026-12-19 最新 master 的 `Publish Docker Image` 运行在 amd64 `Login to Docker Hub` 401 失败（arm64 成功、merge 跳过），最新镜像未发布，登记 [Backlog B42](../plan/backlog.md) 待用户复核凭据并复跑；M7-A8 的 CodeQL `#2 js/polynomial-redos`（`security_severity_level=high`）与 `#4 actions/missing-workflow-permissions`（medium）已在本轮本地修复并补测试，但按任务约束未 push、远端 CodeQL 尚未复扫关闭（GitHub alert 仍 open），故本验收不宣称“当前无未处置 high”，登记 [Backlog B43](../plan/backlog.md) 待推送后复扫；环境类验收（真机 / 跨机器 / soak / 外部通道 / 第三方 ICS）按 G-M7-5 保留 Backlog。

## 2. 验收矩阵

| 编号 | 验收点 | 证据 | 结论 |
| --- | --- | --- | --- |
| M7-A1 | 合并到 master 的代码改动会自动发布双架构镜像；冒烟失败不产出 latest | `.github/workflows/docker.yml`（test → build amd64/arm64 原生 runner → digest 冒烟 → merge）；2026-12-17 / 18 多次成功，如 run [50363229420](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50363229420)（Test / Build amd64 / Build arm64 / Publish merge 全成功）；2026-12-19 run [50478907058](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50478907058) 的 Build (amd64) 在 `Login to Docker Hub` 返回 401 失败、Build (arm64) 成功、Publish merge skipped | 通过（机制）；最新运行阻塞（待 B42 复跑） |
| M7-A2 | PR 必跑 unit / integration / Chromium e2e smoke；受影响视觉基线通过 | `.github/workflows/test.yml` 分层 quality / unit / integration / e2e-smoke / sharing-e2e；2026-12-19 master `Test` run [50478907029](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50478907029) 成功（含 E2E smoke、Unit、Integration），`E2E` run [50478907026](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50478907026) 成功；周回归 `Visual baselines` run [50291724357](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50291724357) 成功；本地 `pnpm test:visual` 5 passed | Pass |
| M7-A3 | 周回归连续 2 次通过并保留 artifacts；失败有人工可见结论 | 连续 3 次成功：run [48785427151](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/48785427151)（2026-12-11）、[48790697681](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/48790697681)（2026-12-11）、[50291724357](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50291724357)（2026-12-18，周五 schedule），所有 job 成功；最新 run artifacts 保留 `weekly-coverage`、`weekly-pnpm-audit` | Pass |
| M7-A4 | M6 审计 follow-up 全部有测试或书面豁免；无已知数据丢失竞态 | M7.2.1 `193265e`（metadata 剥离 / 孤儿对账，`tests/unit/list-backgrounds/{sanitize,orphans,backgrounds}.spec.ts`）；M7.2.2 `5c58b13`（复制上限 / 回滚注入，`tests/unit/lists/copy.spec.ts`）；M7.2.3 `1fe46ae`（恢复回滚 / 全量边界，`tests/unit/scripts/restore-database.spec.ts`）；M7.2.4 `d58fa26`（离线竞态 / 旧队列，`tests/unit/offline/rejection.spec.ts`、`tests/e2e/offline-rejection-ui.spec.ts`）；M7.2.5 `d90bb37`（Dockerfile `USER nodejs` + `scripts/docker-smoke.sh` 非 root 断言） | Pass |
| M7-A5 | E1 复评在 2026-12-21 前完成，结论与证据归档，用户确认继续 / 转向 | 用户 2026-12-19 决定继续自研并排除 Vikunja + CalDAV：`docs/design/14-e1-review.md:8-12`、`docs/design/03-decisions.md:47,310-316`（ADR-038）；截止 2026-12-21 前完成 | Pass |
| M7-A6 | 多库审计与 Postgres 演练方案完成；默认 SQLite 不变 | `docs/audits/2026-12-19-arch-multi-db.md`（10 findings、工作量估算）；`docs/design/15-postgres-rehearsal.md` + `.github/workflows/postgres-rehearsal.yml.draft`（未激活、不引入 `pg`、不改默认 SQLite） | Pass |
| M7-A7 | 真实环境 runbook 与证据模板可复跑；实际设备 / 凭据结果仍留在 Backlog | `docs/guides/real-environment-runbook.md`（覆盖 B03 / B15 / B17 / B18 / B19 / B25 / B27 的环境矩阵、步骤与判定）；`docs/guides/acceptance-evidence-template.md`（目录、命名、采集命令、执行记录模板）；`docs:links:check` 通过 | Pass |
| M7-A8 | `pnpm check` 全绿；无未处置 critical / high 安全告警；文档与审计同步 | `pnpm check` 通过；文档与审计同步；安全告警：Dependabot 唯一 open 为 `semver` **medium**（alert #1，已由 PR #3 自动修复，待用户决定合并）；Code Scanning #2 为 `js/polynomial-redos`、`security_severity_level=high`（`packages/mcp-server/src/api.ts:93`）、#4 为 `actions/missing-workflow-permissions`、medium；本轮已在本地修复两处（逐字符去尾斜杠替代回溯正则、补充 workflow 顶层 `permissions: contents: read`）并补测试，但未 push、远端 CodeQL alert 仍为 open，待推送复扫确认关闭 | 未完全满足（本地修复已落盘，待推送复扫；B43 跟踪） |

## 3. 最近 CI 与安全告警快照（2026-12-19）

- 推送 `52c150a` 的 `Test`、`E2E`、`CodeQL`、`Run TODO to Issue` 成功；`Publish Docker Image` run `50478907058` 失败：Build (amd64) `Login to Docker Hub` 401，Build (arm64) 成功，Publish multi-arch manifests skipped；最新 master 镜像待 B42 处理。
- `Dependabot Updates` run `50478917281` 失败：`semver` 当前可解析最高为 6.3.1，最低修复版本 6.3.2；仓库已存在修复 PR #3（`dependfix/auto-fix`，MERGEABLE，改动 `pnpm-workspace.yaml` / `pnpm-lock.yaml`），按项目规范留给用户决定合并。
- 安全告警：Dependabot open 唯一为 `semver` **medium**（alert #1 / `GHSA-rfgr-cjwv-66j6`，PR #3 已修复，待用户决定合并）；Code Scanning #2 `js/polynomial-redos`（`packages/mcp-server/src/api.ts:93`）`rule.severity=warning` 但 **`security_severity_level=high`**、state `open`；#4 `actions/missing-workflow-permissions`（`docker.yml`）`rule.severity=warning`、`security_severity_level=medium`、state `open`。本轮已本地修复 #2 / #4 并补单测，但未 push，远端 alert 需推送后由 CodeQL 复扫关闭（B43）。
- Open issue #1 / #2 为 `app/github-actions` bot 生成的非正常内容（Title 与代码片段），不阻塞 M7；保留待用户确认关闭。
- 周回归最新 run `50291724357` 保留 artifacts：`weekly-coverage`（922629 bytes）、`weekly-pnpm-audit`（189 bytes）。

## 4. 质量门与 Review Gate

- 本轮执行（2026-12-19）：`pnpm check` 通过——lint / css / md / typecheck 通过，Vitest 91 文件 / 519 测试通过，Nuxt build 与 MCP build 通过，`test:smoke` 通过，integration 2 文件 / 9 测试通过；`pnpm plan:check`、`pnpm audit:docs:check`、`pnpm docs:links:check`、`pnpm ai:check`、`pnpm deploy:check`、`pnpm i18n:check`、`pnpm api:errors:check` 均通过。
- 规划门禁补充：`scripts/check-plan-progress.mjs` 支持 `todo.md`「当前无进行中阶段」并补单测 `tests/unit/scripts/plan-progress.spec.ts`。
- 安全修复补充：`packages/mcp-server/src/api.ts` 用逐字符去尾斜杠替代 `/\/+$/` 回溯正则（CodeQL #2 high），`.github/workflows/docker.yml` 补顶层 `permissions: contents: read`（#4 medium），新增 `tests/unit/mcp/api.spec.ts`；因未 push，远端 CodeQL 复扫关闭待用户执行。
- 阶段收口 Review Gate：独立 reviewer 记录见 `artifacts/review-gate/2026-12-19-m7-closure.md`（gitignored）。

## 5. 未完成项、阻塞与遗留载体

| 项 | 状态 | 载体 / 说明 |
| --- | --- | --- |
| 2026-12-19 master 镜像发布（Docker Hub 登录 401） | 阻塞（运行环境） | [Backlog B42](../plan/backlog.md)；需复核 `DOCKER_USERNAME` / `DOCKER_PASSWORD` 后复跑 run 50478907058（不自动重试，避免未经授权发布） |
| semver `GHSA-rfgr-cjwv-66j6`（medium） | 待用户决定 | Dependabot alert #1 + PR #3；非 critical / high |
| CodeQL `actions/missing-workflow-permissions` #4（medium）/ `js/polynomial-redos` #2（**high**） | 本地修复待推送复扫 | [Backlog B43](../plan/backlog.md)；已移除尾斜杠回溯正则并补 `mcp/api.spec.ts`，`docker.yml` 补顶层 `permissions: contents: read`；未 push，远端 alert 仍 open，推送后由 CodeQL 复扫关闭 |
| 真机 / iOS / Android / 跨机器恢复 / 72h soak / 外部通道实发 / 第三方 ICS | 按门槛 G-M7-5 留 Backlog | B03 / B15 / B17 / B18 / B19 / B25 / B27，runbook 与证据模板已准备 |
| Postgres / MySQL / OIDC / S3 / 壳层 / CalDAV | 二期候选，未立项 | `docs/design/04-roadmap.md` §11；M8 需用户授权 |
| 下一阶段（M8 等） | 未授权 | `todo.md` 保持「当前无进行中阶段」占位，不自行立项 |

## 6. 相关文档

- [M7 归档](../plan/archive/todo-archive-phases-m7.md)
- [阶段索引](../plan/roadmap.md) · [待办归档](../plan/todo-archive.md)
- [E1 复评结论](../design/14-e1-review.md) · [ADR-038](../design/03-decisions.md)
- [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md) · [Postgres 演练方案](../design/15-postgres-rehearsal.md)
- [真实环境 runbook](../guides/real-environment-runbook.md) · [验收证据模板](../guides/acceptance-evidence-template.md)
