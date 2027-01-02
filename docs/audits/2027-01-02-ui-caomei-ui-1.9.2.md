# caomei-ui 1.9.2 升级视觉回归

> 日期：2027-01-02 │ 范围：`caomei-ui` `^1.9.1 → ^1.9.2` 后的消费方可见变化、适用适配项与视觉基线
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**。
- `package.json` 依赖 `^1.9.1 → ^1.9.2`，`pnpm install` 安装 `caomei-ui@1.9.2`；`package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml` 同步。
- 锁文件仅同步 `caomei-ui 1.9.2` 及随其发布的传递依赖：`reka-ui 2.12.0 → 2.13.1`（新增可选 peer `@nuxt/kit` / `@nuxt/schema`）、`@tanstack/vue-table` / `@tanstack/table-core` `9.3.4 → 9.3.8`；`@lucide/vue` 保持锁文件既有解析版本 `1.87.0`，无其它依赖变化。
- 1.9.2 无公共 props / events / slots / CSS 变量 / 类名变更、无 BREAKING；消费方正向变化为 FormItem 标签点击聚焦可见控件与移动端窄屏边界修复（`SelectButton` 长标签折行、`Slider` 极窄容器轨道最小宽）。本仓未使用 `CaomeiFormItem` / `CaomeiSelectButton` / `CaomeiSlider`（源码检索 0 处），复核无应用层代码适配。
- `engines.node` 与 peerDependencies 未变（仍为 `^22.13.0 || >=24` / `vue ^3.5.22` 等）；本仓 Node 环境 `v26.15.0` 满足。
- `pnpm check` 全量通过（含 lint / CSS / Markdown / 文档与规划门禁 / typecheck / 109 文件 672 用例单测 / build / smoke / integration）；`pnpm test:visual` 5 passed 且无需重采；`pnpm install --frozen-lockfile` 通过。
- 同步架构 §3 / §11.5、决策事实修正 #40、路线图、caomei-ui 评估、README、CONTRIBUTING、Backlog 口径；`AGENTS.md` 未改动。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`。升级涉及全局组件库与全局视觉基线，但上游无破坏性 API、无应用层代码改动；按 1.9.2 发布说明逐项核对影响面，并跑完整视觉基线与依赖升级后的构建 / 冒烟 / 集成验证。
- 主题：light / dark；语言：zh-CN / en-US；视口：320 / 390 / 768 / 1024 / 1440 / 1920（视觉基线）。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 依赖与供应链 | `caomei-ui@1.9.2` 安装、锁文件差异、`minimumReleaseAgeExclude` 升级窗口、Node engines / peer 未变、frozen-lockfile | `git diff package.json pnpm-workspace.yaml pnpm-lock.yaml`、`pnpm config list`、`pnpm install --frozen-lockfile` 通过 |
| 完整质量门 | lint / CSS / Markdown / 文档与规划 / 类型检查 / 单测 / 构建 / 冒烟 / 集成 | `pnpm check` 通过（exit 0，见 §4 / §6 `check-final.log`） |
| 完整视觉基线 | 320 / 390 / 768 / 1024 / 1440 / 1920，亮 / 暗，全量截图对比 | `pnpm test:visual` 5 passed（3.3m），`tests/visual/__screenshots__/` 无变更 |
| 单元测试 | 109 个测试文件 | 最终 `pnpm test:unit` 109 files / 672 tests passed；初始高负载运行曾出现 2 个套件超时并另行复跑，详见 §5 |
| 构建 / 冒烟 / 集成 | 生产构建、产物启动、磁盘 SQLite、重启与真实 HTTP | `pnpm build` 成功；`pnpm test:smoke` 通过；`pnpm test:integration` 3 files / 14 tests passed |
| 未使用 API 静态核对 | `FormItem` / `SelectButton` / `Slider` / 行为修复影响面 | 源码检索无调用；`components/task-detail-view.vue` 的 `--caomei-select-max-width: none` 仍作用于单个 `Select`，保留有效 |
| 文档同步 | 架构、决策、路线图、caomei-ui 评估、README、CONTRIBUTING、Backlog | 本审计与相关文档 diff |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml` | 仅升级 `caomei-ui` 到 `1.9.2`，保留 `^` 范围风格；不升级无关依赖 | `caomei-ui` `^1.9.1 → ^1.9.2`；`minimumReleaseAgeExclude` 窗口改为 `caomei-ui@1.9.2`；锁文件仅 `caomei-ui` 与 `reka-ui` / `@tanstack/vue-table` / `@tanstack/table-core` 变化 | `git diff package.json pnpm-workspace.yaml pnpm-lock.yaml` | 已按最小改动升级；无需回退 | fixed / verified |
| F2 | FormItem 标签点击聚焦行为 | 1.9.2 跳过隐藏控件聚焦可见控件是否影响本仓表单 | 本仓未使用 `CaomeiFormItem`；表单控件直接使用 `CaomeiInput` / `CaomeiSelect` / `CaomeiSwitch`，行为修复不触发 | 源码检索 `CaomeiFormItem` 0 处、`CaomeiSelect` 22 处（独立 Select，不依赖 FormItem 标签聚焦） | 无需代码适配 | verified |
| F3 | `SelectButton` / `Slider` 窄屏边界修复 | ≤768 / 极窄容器是否出现布局或视觉基线变化 | 本仓未使用 `CaomeiSelectButton` / `CaomeiSlider`（源码检索 0 处）；完整视觉基线 5/5 无变化 | 源码检索、`pnpm test:visual` 5 passed、`tests/visual/__screenshots__/` 无变更 | 无需代码适配或重采基线 | verified |
| F4 | `reka-ui` 2.13.1 新增可选 peer `@nuxt/kit` / `@nuxt/schema` | 安装结果不引入未声明依赖或 peer 阻塞；锁文件解析稳定 | `pnpm install` 成功；锁文件仅同步 `reka-ui 2.13.1` 与 `@tanstack/vue-table` / `table-core 9.3.8`；`@lucide/vue` 保持既有解析版本 `1.87.0`；`pnpm peers check` 既有提示非本次引入 | `pnpm install` 输出、`pnpm-lock.yaml` diff | 保持最小升级；不额外处理其它依赖 | verified |
| F5 | `docs/plan/backlog.md` 升级记录与 B10 | 记录 1.9.2 升级结果；B10 全屏 Dialog 能力口径保持 | 已新增 2027-01-02 升级说明；B10 仍留 Backlog 待决策 | `git diff docs/plan/backlog.md` | 文档同步完成 | fixed / verified |

## 4. 关键实测值

- 安装结果：`caomei-ui@1.9.2`，`engines.node = ^22.13.0 || >=24`，peerDependencies 与 1.9.1 一致。
- 锁文件：`pnpm-lock.yaml` 仅 `caomei-ui 1.9.2`、`reka-ui 2.13.1`、`@tanstack/vue-table 9.3.8` / `@tanstack/table-core 9.3.8` 变更。
- 构建：`pnpm build` 成功（client 1.45 MB / 456.65 kB gzip，server 1.92 MB，nitro 31.31 MB；存在既有 `NUXT_B7028` 警告）。
- 冒烟：`/api/health` 就绪、`/login` 200、SQLite 落盘、重启后健康检查通过。
- 集成：3 files / 14 tests passed（最终 `pnpm check` 内 5.41s）。
- 视觉基线：`pnpm test:visual` 5 passed（3.3m），截图无变化。
- 单元测试：最终 `pnpm test:unit` 109 files / 672 tests passed（82.09s）；完整 `pnpm check` 通过（exit 0）。初始高负载运行曾出现超时，详见 §5。
- 运行环境：Node.js `v26.15.0`，pnpm `11.28.5`；上游发布说明确认 downstream-compat 6/6 success。

## 5. 未覆盖边界与残余风险

- 本次机器同时运行多个其它项目的构建 / 测试（load average 约 11–21），初始 `pnpm check` 在 `test:unit` 阶段因负载超时中止：`Test Files 2 failed | 107 passed (109)`、`Tests 1 failed | 667 passed | 4 skipped (672)`，失败为 `tests/perf/shared-benchmark.spec.ts`（TestTimeoutError 5000ms）与 `tests/server/api/health.test.ts`（Nuxt setup HookTimeoutError 120000ms、4 tests skipped）。单独复跑分别通过：benchmark 1 passed（9.35s，`--testTimeout=30000`）、health 4 passed（78.24s）；另一次整批单测出现 `tests/unit/scripts/user-maintenance.spec.ts` 超时（`Test Files 1 failed | 108 passed (109)`、`Tests 1 failed | 671 passed (672)`），单独复跑 23 passed（6.13s）。均为机器负载导致的与升级无关超时。负载下降后最终 `pnpm test:unit` 109 files / 672 tests passed（82.09s），完整 `pnpm check` 再次运行 exit 0 通过；另跑 `pnpm test:visual` 5 passed。推送后仍由 GitHub Actions 在干净 runner 上复验。
- 未重跑 Firefox / WebKit / mobile-chromium 全量 E2E 与长时 soak / 真机 / 外部通道；本仓无应用层代码改动、上游无破坏性 API，回归以完整视觉基线与 `pnpm check` 为主，完整 E2E 由 push master 触发。
- 1.9.2 新增/修复但本仓未使用的 FormItem / SelectButton / Slider 行为仅做静态核对与 release notes 对照，未做应用内渲染审计；后续接入时补对应 UI 证据。
- 上游 release notes 提到安全 override 与开发依赖升级，本仓锁文件未跟随升级无关开发依赖（保持最小改动）。

## 6. 证据路径

- 升级验证日志（`artifacts/` 下，gitignored）：`artifacts/ui-review/2027-01-02-ui-caomei-ui-1.9.2/check-initial.log`、`check-final.log`、`test-unit.log`、`build.log`、`visual.log`、`lint-and-doc-gates.log`、`typecheck.log`、`smoke.log`、`integration.log`
- 完整视觉基线：`pnpm test:visual`（5 passed，`tests/visual/__screenshots__/` 无变更）
- 构建 / 冒烟 / 集成 / 完整质量门：`pnpm check`、`pnpm build`、`pnpm test:smoke`、`pnpm test:integration`、`pnpm test:visual`
- Review Gate：独立 code-reviewer 首轮 Reject（审计证据记录问题）→ 修复后复审 Pass；记录见 `artifacts/review-gate/2027-01-02-caomei-ui-1.9.2.md`
