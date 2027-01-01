# ws High 告警（GHSA-w7p6-25gg-jppr / GHSA-rx28-c24h-x234）专项安全审计摘要

> 日期：2027-01-01 │ 范围：Dependabot alert #15 / #16 / `ws` 传递链定向 override 与 Dependabot Updates 失败 run
> 审计依据：[安全规范](../standards/security.md)、[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。

## 1. 结论

- **审计结论：Pass（无未处置 finding）；安全处置状态：已修复并复验（verified）**（本地 lockfile / 依赖图已解析 `ws@8.23.4`；push `d00f59f` 后 GitHub Dependabot 告警 #15 / #16 均转为 `state=fixed`，`fixed_at=2027-01-01T04:13:37Z`；该次 push 的 Test / E2E / Publish Docker Image / CodeQL 运行均成功）。
- audit-depth：`standard`（依赖安全修复，覆盖 C 类告警研判、D 类修复复验、供应链与 lockfile 生效性）。
- 告警研判（C 类）：`GHSA-w7p6-25gg-jppr` / `CVE-2026-162252`（CWE-476，CVSS 7.5，High，WebSocket 帧解析未捕获 TypeError 导致 DoS）与 `GHSA-rx28-c24h-x234` / `CVE-2026-162253`（CWE-400 / CWE-770，CVSS 7.5，High，保留 backing buffer 导致内存耗尽 DoS），均于 2026-12-30T21:10Z–21:17Z 发布；受影响 `ws >=8.0.0 <8.23.2`，首修版本 `8.23.2`。本仓告警 #15 / #16 为 `open`、`high`、`scope=runtime`、`relationship=transitive`、manifest `pnpm-lock.yaml`、解析版本 `8.23.1`。
- 受影响链与实际暴露：`nuxt@4.7.1 → @nuxt/devtools-onboard@4.2.2 → @nuxt/devtools@3.4.4 → ws`（进入生产依赖闭包，`pnpm why ws --prod` 非空）与 `happy-dom@21.0.4 → ws`（dev 测试链）。应用源码无 `ws` 直接引用；`nuxt.config.ts` 中 `devtools.enabled = process.env.NUXT_DEVTOOLS === 'true'` 默认关闭，仓库部署配置未设置 `NUXT_DEVTOOLS`，`.output` 产物未包含 `ws` / `WebSocketServer` 服务端代码；默认部署下不监听 devtools WebSocket，远程不可达。若运维在线上显式设置 `NUXT_DEVTOOLS=true`，devtools WebSocket 将暴露并可达，须保持默认关闭。
- 修复方式：在 `pnpm-workspace.yaml` overrides 新增 `"ws@<8.23.2": ^8.23.2`（仅匹配受影响版本区间，不约束 8.23.2+ 或将来大版本），同步 lockfile 将两处传递引用从 `ws@8.23.1` 升至 `ws@8.23.4`（8.x 最新，2026-12-18 发布）；未升级其它依赖、未改 runtime 声明、业务代码或 `AGENTS.md`。
- CI 关联：`master` 的 Dependabot Updates run [52857968946](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/52857968946) 与 [52857128165](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/52857128165) 因 `security_update_not_possible`（`latest-resolvable-version: 8.23.1` < `lowest-non-vulnerable-version: 8.23.2`）失败；本 override 将受影响链解析至 8.23.4 后，告警不再存在，Dependabot 安全更新 job 不再需要升级该依赖。
- D 类复验：修复前 lockfile 仅 `ws@8.23.1` → 修复后仅 `ws@8.23.4`；`pnpm why ws` 仅 1 个版本；`@nuxt/devtools@3.4.4` 与 `happy-dom@21.0.4` 的 `node_modules/ws` 链接均指向 `ws@8.23.4`；`pnpm install --frozen-lockfile` 退出码 0；`pnpm check` 退出码 0（unit 109 文件 / 672 用例、integration 3 文件 / 14 用例、build / smoke 通过）；`pnpm audit --audit-level high` 退出码 0（无 High+），`pnpm audit --prod` 仅剩范围外 `glob` 1 low + 1 moderate。
- Review 记录：第 1 轮 Review Gate 因缺少本专项审计证据判 Reject（技术修复无 blocker，并建议改用版本范围 selector）；已采纳 `"ws@<8.23.2": ^8.23.2` 并补齐本摘要与原始证据；第 2 轮 Review Gate：Pass（无 blocker；RG-B01 缺少专项审计证据、RG-S01 selector 建议均已关闭，RG-S02 回填复核状态已在本次更新完成）。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 告警研判（C 类） | GHSA / CVE / CWE / CVSS / 严重级别 / 受影响范围 / 首修版本 / scope / manifest | `alert-15-summary.txt`、`alert-16-summary.txt`、`alert-15-before.json`、`alert-16-before.json`、`advisory-w7p6-25gg-jppr.json`、`advisory-rx28-c24h-x234.json` |
| 依赖链与生产闭包 | `pnpm why ws`、`pnpm why ws --prod`、`pnpm why @nuxt/devtools --prod` | 仅 1 个版本 `ws@8.23.4`；生产闭包经 `nuxt → @nuxt/devtools-onboard → @nuxt/devtools@3.4.4`；`happy-dom` 为 dev 链（`pnpm-why.txt`、`pnpm-why-prod.txt`、`pnpm-why-devtools-prod.txt`） |
| 运行时暴露 / 可达性 | devtools 开关、部署 env 引用、源码直接引用、`.output` 产物 | `NUXT_DEVTOOLS === 'true'` 默认关闭且部署未设置（`devtools-env-refs.txt`）；源码无 `ws` 直接引用（`direct-ws-imports.txt`）；产物无 `ws` / `WebSocketServer`（`output-devtools-ws-files.txt`） |
| 修复前后对照 | HEAD `6c1b9d2` lock vs 当前 lock | `ws 8.23.1 → 8.23.4`，仅 override 声明、包定义与两处快照引用变化；无其它依赖变化（`lock-before-after.txt`） |
| 绕过 / 负向用例 | override selector 仅匹配 `<8.23.2` | `semver.satisfies`：8.22.1 / 8.23.0 / 8.23.1 命中、8.23.2 / 8.23.4 / 9.0.0 不命中（`override-selector-semantics.txt`） |
| 对称入口 / 残留 | 全 lockfile 检索 `ws`、`@types/ws`、node_modules 链接 | 无 `ws@8.23.1` 残留；无直接 `ws` 依赖；`@types/ws@8.18.1` 为类型包不受影响（`node-modules-links.txt`、`types-ws-refs.txt`） |
| 本地审计 | `pnpm audit --audit-level high` / `--prod` | High 退出码 0；prod 仅剩范围外 `glob` 1 low + 1 moderate（`pnpm-audit-high.txt`、`pnpm-audit-prod.txt`） |
| 供应链与 engines | registry 元数据、发布日期、engines、integrity | `ws@8.23.4` 发布 2026-12-18（发布满 7 天），engines `>=10.0.0`，与项目 Node `>=22` 兼容（`ws-8.23.4-metadata.json`、`ws-publish-times.json`） |
| CI 失败复现 | Dependabot Updates run 52857968946 / 52857128165 | `security_update_not_possible`：latest-resolvable 8.23.1，lowest-non-vulnerable 8.23.2（`dependabot-failure-summary.txt`） |
| 质量门 | frozen install / lint / css / md / typecheck / unit / build / smoke / integration | `pnpm install --frozen-lockfile` 与 `pnpm check` 退出码均为 0（`frozen-install.txt`、`pnpm-check.txt`） |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `pnpm-lock.yaml` `@nuxt/devtools@3.4.4 → ws@8.23.1`、`happy-dom@21.0.4 → ws@8.23.1` | 消除 High 告警，受影响链解析到 `ws >=8.23.2` | 修复前为 `ws@8.23.1`，命中两条 High 告警（`>=8.0.0 <8.23.2`） | `lock-before-after.txt`、`alert-15-summary.txt`、`alert-16-summary.txt`、`pnpm-why.txt` | `pnpm-workspace.yaml` 新增 `"ws@<8.23.2": ^8.23.2` 定向 override 并同步 lockfile | verified（push `d00f59f` 后 GitHub #15 / #16 `state=fixed`，`fixed_at=2027-01-01T04:13:37Z`） |
| Dependabot Updates run 52857968946 / 52857128165（master） | 安全更新 job 可解析 `ws >=8.23.2` 或无需再更新 | `security_update_not_possible`，latest-resolvable 8.23.1 < lowest-non-vulnerable 8.23.2 | `dependabot-failure-summary.txt`、`push-runs.txt` | lockfile 已固定 `ws@8.23.4`，告警关闭后 ws 安全更新不再触发；后续 Dependabot run 仅剩范围外 `glob` 失败 | fixed（ws 部分已验证；`glob` 另案见 §5） |

## 4. 关键实测值

- 告警：`#15` / `#16` 修复前 state=`open`、severity=`high`、scope=`runtime`、relationship=`transitive`、manifest=`pnpm-lock.yaml`、version=`8.23.1`、vulnerable=`>= 8.0.0, < 8.23.2`、first_patched=`8.23.2`；push `d00f59f` 后均为 state=`fixed`（`fixed_at=2027-01-01T04:13:37Z`），open 告警仅剩范围外 `glob` `#17`（medium）/ `#18`（low）。
- 解析：`ws@8.23.4`（integrity `sha512-fCvBW950sCPQdxt9hnxMvBNfEuoVX+yoX47AfFV1lrNkH2UVa51ek9M44MbNYqJ8yL6akB3JNdzSYGjeDv3DMw==`）；lockfile 仅 `ws@8.23.4` 定义 / 快照与两处引用；`pnpm why ws` 显示 `Found 1 version of ws`。
- 生效性：`pnpm install --frozen-lockfile` exit 0；`pnpm check` exit 0（unit 672 passed、integration 14 passed）；`@nuxt/devtools` 与 `happy-dom` 的 `ws` 链接均指向 `ws@8.23.4`。
- 安全扫描：`pnpm audit --audit-level high` → `2 vulnerabilities found / Severity: 1 low | 1 moderate / AUDIT_HIGH_EXIT=0`；`pnpm audit --prod` 仅 `glob` 告警（`AUDIT_PROD_EXIT=1`，范围外）。
- selector：`<8.23.2` 命中 8.22.1 / 8.23.0 / 8.23.1，不命中 8.23.2 / 8.23.4 / 9.0.0；HEAD lock 含 `ws@8.23.1`、当前 lock 不含。

## 5. 未覆盖边界与残余风险

- 未覆盖边界：未对 `ws@8.23.4` 做源码级审计或上游签名核验（仅核对 registry 元数据、integrity 与依赖解析）；未检查线上已部署实例的实际版本（本任务限定当前仓库）；未处理范围外 `glob` 告警（`#17` medium `GHSA-ph72-6qx5-m2gq`、`#18` low `GHSA-w4g8-mp59-hhc3`，首修 15.0.5 / 15.0.14，但在用依赖 `@lint-md/cli` / `@vercel/nft` 声明 `glob ^14`，跨大版本 override 需上游兼容或人工确认）。
- 残余风险：本地 `node_modules/.pnpm/ws@8.23.1` 旧目录可能残留（无 lockfile / 依赖图引用，frozen install 以 lockfile 为准）；若运维显式设置 `NUXT_DEVTOOLS=true`，devtools WebSocket 会暴露，应保持默认关闭；push 后触发的 Dependabot Updates run [53086967377](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/53086967377) 仅因 `glob` `security_update_not_possible`（latest-resolvable 14.0.9 < lowest-non-vulnerable 15.0.14）失败，属范围外待人工确认项。
- 记录方式：`artifacts/security/` 为 gitignored 原始证据；本摘要纳入版本控制。

## 6. 证据路径

- 原始证据：`artifacts/security/2027-01-01-ws/`（`alert-15-before.json`、`alert-16-before.json`、`alert-15-after.json`、`alert-16-after.json`、`alert-15-after-summary.txt`、`alert-16-after-summary.txt`、`alert-15-summary.txt`、`alert-16-summary.txt`、`alert-17-glob-out-of-scope.json`、`open-alerts-after.txt`、`advisory-w7p6-25gg-jppr.json`、`advisory-rx28-c24h-x234.json`、`ws-8.23.4-metadata.json`、`ws-publish-times.json`、`lock-before-after.txt`、`pnpm-why.txt`、`pnpm-why-prod.txt`、`pnpm-why-devtools-prod.txt`、`devtools-env-refs.txt`、`direct-ws-imports.txt`、`output-devtools-ws-files.txt`、`override-selector-semantics.txt`、`node-modules-links.txt`、`types-ws-refs.txt`、`dependabot-failure-summary.txt`、`glob-dependabot-failure-summary.txt`、`push-runs.txt`、`frozen-install.txt`、`pnpm-check.txt`、`pnpm-audit-high.txt`、`pnpm-audit-prod.txt`）。
- 代码 / 配置：`pnpm-workspace.yaml`（override）、`pnpm-lock.yaml`（生成物）。
- 关联：GitHub Dependabot alert [#15](https://github.com/CaoMeiYouRen/caomei-todo/security/dependabot/15)、[#16](https://github.com/CaoMeiYouRen/caomei-todo/security/dependabot/16)；失败 run [52857968946](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/52857968946)、[52857128165](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/52857128165)；push `d00f59f` 验证 run：Test [53086955673](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/53086955673)、E2E [53086955644](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/53086955644)、Publish Docker Image [53086955575](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/53086955575)、CodeQL [53086954533](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/53086954533) 均 success；范围外 `glob` Dependabot 失败 run [53086967377](https://github.com/CaoMeiYouRen/caomei-todo/actions/runs/53086967377)。
