# domutils High 告警（GHSA-42h4-gpjh-8xhf）专项安全审计摘要

> 日期：2026-12-24 │ 范围：Dependabot alert #7 / `domutils` dev 传递链定向 override
> 审计依据：[安全规范](../standards/security.md)、[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。

## 1. 结论

- **Review Gate：Pass（无 blocker）；安全处置结论：已修复并复验（verified）**（本地 lockfile / 依赖图已解析 `domutils@4.1.2`，`pnpm audit --audit-level high` 无 High 告警；push `b773a49` 后 GitHub Dependabot #7 已转为 `state=fixed`，`fixed_at=2026-12-24T03:40:23Z`；#8 也由 `auto_dismissed` 转为 `state=fixed`）。
- audit-depth：`standard`（依赖安全修复，涉及供应链与 lockfile 生效性；同时覆盖 C 类告警研判与 D 类修复复验）。
- 告警研判（C 类）：`GHSA-42h4-gpjh-8xhf` / `CVE-2026-145165`，CWE-407（Inefficient Algorithmic Complexity），High；受影响 `domutils >=1.3.0 <=4.0.2`，首修版本 `4.1.0`；本仓 `#7` 标记 `scope=development`、manifest `pnpm-lock.yaml`。受影响链：`stylelint-config-cmyr@1.1.0 → postcss-html@2.0.1 → htmlparser2@9.1.0 → domutils@3.2.2`（另 `stylelint-config-html@2.0.0` 复用同一 `postcss-html`）。
- 可达性 / 攻击路径：`domutils` 仅存在于 dev 依赖链，`pnpm why domutils --prod` 为空，不进入运行时产物 / 服务端请求路径；实际调用方为本地与 CI 的 stylelint 通过 `postcss-html` / `htmlparser2` 解析仓库内 `.vue` 模板样式。漏洞触发需要将大量深层嵌套或宽节点传入 `removeSubsets()`，仓库模板由开发者提交而非外部用户输入，当前不构成远程可达路径；但按项目门禁仍须消除 High 告警，避免未来将 stylelint 用于不可信模板输入时产生 CPU DoS。
- 修复方式：在 `pnpm-workspace.yaml` 的 `overrides` 新增 `"domutils@<4.1.0": ^4.1.2`，仅覆盖 `<4.1.0` 范围，使受影响链解析到 `4.1.2`（≥ `4.1.0`）；同步 lockfile，仅新增 domutils 4 所需 `domhandler@6.0.1` / `dom-serializer@3.2.0` / `domelementtype@3.0.0` / `entities@9.0.0`，未升级其它依赖、未改 runtime 依赖、业务代码、配置或 `AGENTS.md`。
- D 类复验：修复前 `domutils@3.2.2` → 修复后 `domutils@4.1.2`；push 后 GitHub 告警 #7 `state=fixed`（`fixed_at=2026-12-24T03:40:23Z`），#8 `state=fixed`；lockfile 仅剩 `4.1.2`（无 3.x 快照 / 引用）；`pnpm why domutils` 仅 1 个版本；`htmlparser2@9.1.0` 的 `domutils` 符号链接指向 `domutils@4.1.2`；override selector 经 `semver.satisfies` 验证 `3.2.2` / `4.0.2` 命中、`4.1.0` / `4.1.2` 不命中；`stylelint --print-config app.vue` 确认 `customSyntax: "postcss-html"`，`pnpm lint:css:check` 退出码 0；直接 `htmlparser2.parseDocument` + `DomUtils.findOne` 冒烟通过；`pnpm audit --audit-level high` 退出码 0（仅剩 1 个既有 moderate `semver`，范围外）。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 告警研判（C 类） | GHSA / CVE / CWE / 严重级别 / 受影响范围 / 首修版本 / scope / manifest | `artifacts/security/2026-12-24-domutils/advisory-summary.txt`、`ghsa-advisory.json`、`alert-7.json`；`#8` 为 `auto_dismissed`（`alert-8.json`） |
| 依赖链与运行时隔离 | `pnpm why domutils`、`pnpm why domutils --prod`、lockfile 引用 | 仅 dev 链 `htmlparser2 → postcss-html → stylelint-config-cmyr`；`--prod` 输出为空（`pnpm-why.txt` / `pnpm-why-prod.txt`） |
| 修复前后对照 | HEAD `981f71c` lock vs 当前 lock | `domutils 3.2.2 → 4.1.2`、`dom-serializer 2.0.0 → 3.2.0`、`domhandler 5.0.3 → 6.0.1`、新增 `domelementtype 3.0.0` / `entities 9.0.0`；无其它依赖变化（`lock-before-after.txt`、`git diff`） |
| 绕过 / 负向用例 | override selector 仅匹配 `<4.1.0` | `semver.satisfies`：3.2.2/4.0.2=true，4.1.0/4.1.2=false（`override-selector-semantics.txt`） |
| 对称入口 / 残留 | 全 lockfile 检索 domutils；node_modules 链接 | 仅 override 声明 + `domutils@4.1.2` 定义/快照 + `htmlparser2 → 4.1.2`；无 3.x 引用；`htmlparser2` 链接指向 4.1.2（`node-modules-links.txt`） |
| 风格检查兼容冒烟 | stylelint + postcss-html + htmlparser2 + domutils 4 | `customSyntax: "postcss-html"`；`pnpm lint:css:check` exit 0；`htmlparser2.parseDocument` 冒烟通过（`stylelint-custom-syntax.txt`、`stylelint-check.txt`、`htmlparser2-smoke.txt`） |
| 本地审计 | `pnpm audit --audit-level high` | 退出码 0；仅 1 个既有 moderate `semver`（`pnpm-audit-high.txt`） |
| 供应链与 engines | registry 元数据、发布日期、engines、supply-chain policy | `domutils@4.1.2` 发布 2026-12-04，engines `>=20.19.0`；项目 `>=22` 且现有 stylelint 配置链 engines 更严；`pnpm install` 通过 supply-chain policies（`domutils-4.1.2-metadata.json`） |
| 质量门 | frozen install / lint / css / typecheck / unit / build / smoke / integration | `pnpm install --frozen-lockfile`、`pnpm lint:css:check`、`pnpm check` 退出码均为 0（unit 100 文件/582 用例、integration 2 文件/9 用例） |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `pnpm-lock.yaml` `htmlparser2@9.1.0 → domutils@3.2.2`（dev 传递链） | 消除 High 告警，受影响链解析到 `domutils >=4.1.0` | 修复前为 `domutils@3.2.2`，命中 GHSA-42h4-gpjh-8xhf（`>=1.3.0 <=4.0.2`） | `lock-before-after.txt`；`alert-7.json`；`pnpm-why.txt` | `pnpm-workspace.yaml` 新增 `"domutils@<4.1.0": ^4.1.2`，仅定向覆盖 dev 链并更新 lockfile | verified（本地修复 + push `b773a49` 后 GitHub #7 `state=fixed`，`fixed_at=2026-12-24T03:40:23Z`） |
| `pnpm-workspace.yaml` 注释范围 | 与公告受影响范围一致，便于审计追溯 | 初版注释仅写 `<=4.0.2`，遗漏下界 `>=1.3.0` | `git diff pnpm-workspace.yaml`；`advisory-summary.txt` | 注释改为 `domutils >=1.3.0 <=4.0.2` | fixed |

## 4. 关键实测值

- 告警：`#7` 修复前 state=`open`、push `b773a49` 后 state=`fixed`（`fixed_at=2026-12-24T03:40:23Z`）、severity=high、scope=development、manifest=`pnpm-lock.yaml`、vulnerable=`>= 1.3.0, <= 4.0.2`、first_patched=`4.1.0`；`#8` push 后 state=`fixed`（原 `auto_dismissed`）。
- 解析：`domutils@4.1.2`（integrity `sha512-oSgrKh9KaGyxAsJSThQksmgAExC1H+pns6jiR63KYshmOIO96L5mt77RwcjsVT9SyRH/AyjLOVqORK49HQ+XAg==`）；`htmlparser2@9.1.0` snapshot `domutils: 4.1.2`；`pnpm why domutils` 显示 `Found 1 version of domutils`；`--prod` 无输出。
- 生效性：`stylelint --print-config app.vue` → `customSyntax: "postcss-html"`；`pnpm lint:css:check` exit 0；`htmlparser2 parse ok 1 hi`；`pnpm install --frozen-lockfile` exit 0；`pnpm check` exit 0。
- 安全扫描：`pnpm audit --audit-level high` → `1 vulnerabilities found / Severity: 1 moderate / AUDIT_EXIT=0`（既有 `semver` ReDoS，非本次范围）。

## 5. 未覆盖边界与残余风险

- 未覆盖边界：未对 `domutils@4.1.2` 源码或上游发布者签名做独立源码级审计（仅核对官方 registry 元数据、integrity 与依赖链）；未验证 Node 22.0–22.11 下 htmlparser2 CJS 路径（实际 stylelint 链走 ESM，且现有 `postcss-html` / `stylelint-config-cmyr` engines 已要求 ≥22.12 / ≥22.22.2，项目 CI 使用 `lts/*`）；未处理范围外既有 moderate `semver` 告警（`GHSA-rfgr-cjwv-66j6`）。
- 残余风险：本地 `node_modules/.pnpm/domutils@3.2.2` 旧目录可能残留（pnpm store 未清理，无 lockfile / 依赖图引用；frozen install 以 lockfile 为准）；GitHub 告警 #7 已确认 fixed，未手动 dismiss 任何告警。
- 记录方式：`artifacts/security/` 为 gitignored 原始证据；本摘要纳入版本控制。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-24-domutils/`（`alert-7.json`、`alert-8.json`、`alert-7-after.json`、`alert-7-after-summary.txt`、`alert-8-after.json`、`advisory-summary.txt`、`ghsa-advisory.json`、`domutils-4.1.2-metadata.json`、`lock-before-after.txt`、`pnpm-why.txt`、`pnpm-why-prod.txt`、`pnpm-audit-high.txt`、`stylelint-print-config.json`、`stylelint-custom-syntax.txt`、`stylelint-check.txt`、`htmlparser2-smoke.txt`、`node-modules-links.txt`、`override-selector-semantics.txt`）。
- 代码 / 配置：`pnpm-workspace.yaml`（override）、`pnpm-lock.yaml`（生成物）。
- 关联：GitHub Dependabot alert #7 `https://github.com/CaoMeiYouRen/caomei-todo/security/dependabot/7`；#8 已自动 dismiss。
