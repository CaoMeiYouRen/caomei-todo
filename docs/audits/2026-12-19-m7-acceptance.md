# M7 质量、发布与回归收口验收

> 日期：2026-12-19 │ 阶段：M7 │ 范围：[路线图 §10](../design/04-roadmap.md#10-m7-质量发布与回归收口)
> 正文与提交索引：[M7 归档](../plan/archive/todo-archive-phases-m7.md)。

## 1. 结论

**通过（有边界；2 项遗留已于 2026-12-20 由 M8.1.5 闭环，见 §7）**：16 / 16 原子条目闭环；M7-A2–A7 有可复算证据；M7-A1 的发布机制与历史双架构发布已验证，2026-12-19 最新 master 的 `Publish Docker Image` 运行曾因 amd64 `Login to Docker Hub` 401 失败（arm64 成功、merge 跳过，当时登记 [Backlog B42](../plan/backlog.md)），已于 2026-12-20 新 run 成功闭环；M7-A8 的 CodeQL `#2 js/polynomial-redos`（`security_severity_level=high`）与 `#4 actions/missing-workflow-permissions`（medium）已在本轮本地修复并补测试，已于 2026-12-20 复扫关闭；期间新增的 `#5–#8` 已由 `1238cea` 修复并关闭，当前 Code Scanning open 0、Dependabot open 0；环境类验收（真机 / 跨机器 / soak / 外部通道 / 第三方 ICS）按 G-M7-5 保留 Backlog。

## 2. 验收矩阵

| 编号 | 验收点 | 证据 | 结论 |
| --- | --- | --- | --- |
| M7-A1 | 合并到 master 的代码改动会自动发布双架构镜像；冒烟失败不产出 latest | `.github/workflows/docker.yml`（test → build amd64/arm64 原生 runner → digest 冒烟 → merge）；2026-12-17 / 18 多次成功，如 run [50363229420](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50363229420)（Test / Build amd64 / Build arm64 / Publish merge 全成功）；2026-12-19 run [50478907058](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50478907058) 的 Build (amd64) 在 `Login to Docker Hub` 返回 401 失败、Build (arm64) 成功、Publish merge skipped；2026-12-20 run [50580354286](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50580354286)（`dda50ae`）与 run [50587346076](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50587346076)（`1238cea`）全成功，后者 `Verify multi-arch manifests` 确认 Docker Hub / GHCR / ACR 的 `latest`、`2026-12-20`、`sha-1238cea` 均为 `linux/amd64 linux/arm64` | Pass（2026-12-20 闭环） |
| M7-A2 | PR 必跑 unit / integration / Chromium e2e smoke；受影响视觉基线通过 | `.github/workflows/test.yml` 分层 quality / unit / integration / e2e-smoke / sharing-e2e；2026-12-19 master `Test` run [50478907029](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50478907029) 成功（含 E2E smoke、Unit、Integration），`E2E` run [50478907026](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50478907026) 成功；周回归 `Visual baselines` run [50291724357](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50291724357) 成功；本地 `pnpm test:visual` 5 passed | Pass |
| M7-A3 | 周回归连续 2 次通过并保留 artifacts；失败有人工可见结论 | 连续 3 次成功：run [48785427151](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/48785427151)（2026-12-11）、[48790697681](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/48790697681)（2026-12-11）、[50291724357](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50291724357)（2026-12-18，周五 schedule），所有 job 成功；最新 run artifacts 保留 `weekly-coverage`、`weekly-pnpm-audit` | Pass |
| M7-A4 | M6 审计 follow-up 全部有测试或书面豁免；无已知数据丢失竞态 | M7.2.1 `193265e`（metadata 剥离 / 孤儿对账，`tests/unit/list-backgrounds/{sanitize,orphans,backgrounds}.spec.ts`）；M7.2.2 `5c58b13`（复制上限 / 回滚注入，`tests/unit/lists/copy.spec.ts`）；M7.2.3 `1fe46ae`（恢复回滚 / 全量边界，`tests/unit/scripts/restore-database.spec.ts`）；M7.2.4 `d58fa26`（离线竞态 / 旧队列，`tests/unit/offline/rejection.spec.ts`、`tests/e2e/offline-rejection-ui.spec.ts`）；M7.2.5 `d90bb37`（Dockerfile `USER nodejs` + `scripts/docker-smoke.sh` 非 root 断言） | Pass |
| M7-A5 | E1 复评在 2026-12-21 前完成，结论与证据归档，用户确认继续 / 转向 | 用户 2026-12-19 决定继续自研并排除 Vikunja + CalDAV：`docs/design/14-e1-review.md:8-12`、`docs/design/03-decisions.md:47,310-316`（ADR-038）；截止 2026-12-21 前完成 | Pass |
| M7-A6 | 多库审计与 Postgres 演练方案完成；默认 SQLite 不变 | `docs/audits/2026-12-19-arch-multi-db.md`（10 findings、工作量估算）；`docs/design/15-postgres-rehearsal.md` + `.github/workflows/postgres-rehearsal.yml.draft`（未激活、不引入 `pg`、不改默认 SQLite） | Pass |
| M7-A7 | 真实环境 runbook 与证据模板可复跑；实际设备 / 凭据结果仍留在 Backlog | `docs/guides/real-environment-runbook.md`（覆盖 B03 / B15 / B17 / B18 / B19 / B25 / B27 的环境矩阵、步骤与判定）；`docs/guides/acceptance-evidence-template.md`（目录、命名、采集命令、执行记录模板）；`docs:links:check` 通过 | Pass |
| M7-A8 | `pnpm check` 全绿；无未处置 critical / high 安全告警；文档与审计同步 | `pnpm check` 通过；文档与审计同步；初始安全告警：Dependabot `semver` **medium**（alert #1）、Code Scanning #2 `js/polynomial-redos`（`security_severity_level=high`）与 #4 `actions/missing-workflow-permissions`（medium）。2026-12-20：PR #3 合并为 `dda50ae`，Dependabot open 0；CodeQL 复扫确认 #2 / #4 fixed；迁移代码新增的 #5–#8 由 `1238cea` 修复后在 CodeQL run [50587345551](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50587345551) 复扫 fixed；当前 Code Scanning open 0 | Pass（2026-12-20 闭环） |

## 3. 最近 CI 与安全告警快照（2026-12-19，历史快照；2026-12-20 闭环见 §7）

- 推送 `52c150a` 的 `Test`、`E2E`、`CodeQL`、`Run TODO to Issue` 成功；`Publish Docker Image` run `50478907058` 失败：Build (amd64) `Login to Docker Hub` 401，Build (arm64) 成功，Publish multi-arch manifests skipped；最新 master 镜像待 B42 处理。
- `Dependabot Updates` run `50478917281` 失败：`semver` 当前可解析最高为 6.3.1，最低修复版本 6.3.2；仓库已存在修复 PR #3（`dependfix/auto-fix`，MERGEABLE，改动 `pnpm-workspace.yaml` / `pnpm-lock.yaml`），按项目规范留给用户决定合并。
- 安全告警：Dependabot open 唯一为 `semver` **medium**（alert #1 / `GHSA-rfgr-cjwv-66j6`，PR #3 已修复，待用户决定合并）；Code Scanning #2 `js/polynomial-redos`（`packages/mcp-server/src/api.ts:93`）`rule.severity=warning` 但 **`security_severity_level=high`**、state `open`；#4 `actions/missing-workflow-permissions`（`docker.yml`）`rule.severity=warning`、`security_severity_level=medium`、state `open`。本轮已本地修复 #2 / #4 并补单测，但未 push，远端 alert 需推送后由 CodeQL 复扫关闭（B43）。
- Open issue #1 / #2 为 `app/github-actions` bot 生成的非正常内容（Title 与代码片段），不阻塞 M7；保留待用户确认关闭。
- 周回归最新 run `50291724357` 保留 artifacts：`weekly-coverage`（922629 bytes）、`weekly-pnpm-audit`（189 bytes）。

## 4. 质量门与 Review Gate（2026-12-19 执行快照；外部闭环见 §7）

- 本轮执行（2026-12-19）：`pnpm check` 通过——lint / css / md / typecheck 通过，Vitest 91 文件 / 519 测试通过，Nuxt build 与 MCP build 通过，`test:smoke` 通过，integration 2 文件 / 9 测试通过；`pnpm plan:check`、`pnpm audit:docs:check`、`pnpm docs:links:check`、`pnpm ai:check`、`pnpm deploy:check`、`pnpm i18n:check`、`pnpm api:errors:check` 均通过。
- 规划门禁补充：`scripts/check-plan-progress.mjs` 支持 `todo.md`「当前无进行中阶段」并补单测 `tests/unit/scripts/plan-progress.spec.ts`。
- 安全修复补充：`packages/mcp-server/src/api.ts` 用逐字符去尾斜杠替代 `/\/+$/` 回溯正则（CodeQL #2 high），`.github/workflows/docker.yml` 补顶层 `permissions: contents: read`（#4 medium），新增 `tests/unit/mcp/api.spec.ts`；当时因未 push，远端 CodeQL 复扫关闭待用户执行（2026-12-20 已闭环，见 §7）。
- 阶段收口 Review Gate：独立 reviewer 记录见 `artifacts/review-gate/2026-12-19-m7-closure.md`（gitignored）。

## 5. 未完成项、阻塞与遗留载体

| 项 | 状态 | 载体 / 说明 |
| --- | --- | --- |
| 2026-12-19 master 镜像发布（Docker Hub 登录 401） | 已闭环（2026-12-20） | M8.1.5：新发布 run [50580354286](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50580354286) 与 [50587346076](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/50587346076) 成功，双架构与 merge 通过；未修改 Docker secrets |
| semver `GHSA-rfgr-cjwv-66j6`（medium） | 已闭环（2026-12-20） | PR #3 合并为 `dda50ae`；Dependabot open 0 |
| CodeQL `actions/missing-workflow-permissions` #4（medium）/ `js/polynomial-redos` #2（**high**） | 已闭环（2026-12-20） | M8.1.5：CodeQL 复扫确认 #2 / #4 fixed；迁移代码新增 #5–#8 经 `1238cea` 修复后 fixed；当前 Code Scanning open 0 |
| 真机 / iOS / Android / 跨机器恢复 / 72h soak / 外部通道实发 / 第三方 ICS | 按门槛 G-M7-5 留 Backlog | B03 / B15 / B17 / B18 / B19 / B25 / B27，runbook 与证据模板已准备 |
| Postgres / MySQL / OIDC / S3 / 壳层 / CalDAV | 二期候选，未立项 | `docs/design/04-roadmap.md` §11 |
| 下一阶段（M8） | 已授权并启动 | M8 进行中（11 / 12），见 [M8 待办](../plan/todo.md) |

## 6. 相关文档

- [M7 归档](../plan/archive/todo-archive-phases-m7.md)
- [阶段索引](../plan/roadmap.md) · [待办归档](../plan/todo-archive.md)
- [E1 复评结论](../design/14-e1-review.md) · [ADR-038](../design/03-decisions.md)
- [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md) · [Postgres 演练方案](../design/15-postgres-rehearsal.md)
- [真实环境 runbook](../guides/real-environment-runbook.md) · [验收证据模板](../guides/acceptance-evidence-template.md)
- [M8 进度记录](2026-12-20-m8-progress.md)

## 7. 后续闭环（2026-12-20，M8.1.5）

- **发布 / B42**：用户授权后 `master` 推送至 `1238cea`；`Publish Docker Image` run `50580354286`（`dda50ae`）与 `50587346076`（`1238cea`）成功，`Test` / `Build (amd64)` / `Build (arm64)` / `Publish multi-arch manifests` 全成功；`Verify multi-arch manifests` 确认 Docker Hub / GHCR / Alibaba Cloud ACR 的 `latest`、`2026-12-20`、`sha-1238cea` 均为 `linux/amd64 linux/arm64`。未修改 Docker secrets。
- **安全 / B43**：PR #3 合并为 `dda50ae`（Dependabot open 0）；CodeQL 复扫确认 #2 / #4 fixed；新迁移代码触发的 #5–#8 经 `1238cea` 逐字符扫描器修复（独立 Review Gate 第 4 轮 Reject → 第 5 轮 Pass）后在 run `50587345551` 复扫 fixed；当前 Code Scanning open 0。
- **PR / issue**：PR #3 squash 合并并删除远端分支 `dependfix/auto-fix`；issue #1/#2 已评论说明为 bot 噪声并关闭；未修改 `.github/workflows/todo.yml`。
- **CI**：`1238cea` 的 `Test` run `50587346090`、`E2E` run `50587346109`、`CodeQL`（run `50587345551`，run 名 `Push on master`）均成功。
- 详细记录见 [M8 进度记录](2026-12-20-m8-progress.md)。
