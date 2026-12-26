# M10 实例维护者 CLI 与测试基建验收

> 日期：2026-12-26 │ 阶段：M10 │ 范围：[路线图 §14](../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)
> 正文与提交索引：[M10 归档](../plan/archive/todo-archive-phases-m10.md) · [M10 路线图与阶段索引](../plan/roadmap.md)

## 1. 结论

**通过（6 / 6）**：M10.1 3 / 3 + M10.2 3 / 3 全部收口并归档（授权范围组合 A：K1 维护者 CLI + K2 测试基建与文案回归核心；B26 后置未纳入；K3–K7 与环境类候选未授权）。

- **M10.1.1（K1.1）**：`user:list` / `user:show` 白名单元数据盘点、只读打开（WAL / sidecar 权限受限临时快照与失败清理）、退出码与安全确认契约已由合成 SQLite fixture 单测、安全摘要与独立 Review Gate 验证；见 [K1.1 安全摘要](2026-12-25-security-user-maintenance-cli.md)。
- **M10.1.2（K1.2）**：`user.disabled` 持久化与旧库迁移、禁用登录拦截、禁用 / 撤销会话后既有 cookie 访问受保护 API 401、启用后可重新登录、dry-run / 显式确认 / 失败回滚与任务数据不变性已由单测、集成测试、安全摘要与 Review Gate 验证；见 [K1.2 安全摘要](2026-12-26-security-user-maintenance-disable.md)。
- **M10.1.3（K1.3）**：`user:reset-password` 使用 better-auth 哈希并撤销旧会话、`user:delete` 走软删除（禁用 + 撤销会话、保留用户 / 任务 / 附件、可 `user:enable` 恢复）、`--purge` / `--anonymize` 未授权拒绝与备份回滚说明已完成；匿名化 / 物理清理未授权、未实现；见 [K1.3 安全摘要](2026-12-26-security-user-maintenance-password-delete.md)。
- **M10.2.1（K2.1 / B36）**：`pnpm e2e:drift:check` 校验 Playwright job 的 chromium 安装、CJK 字体、`pnpm exec` + `--project=` 过滤与性能预算 env；修复已识别的 `test.yml` 等字体缺口，接入 `pnpm check` 与 CI；负例 fixture 返回非零并列出具体漂移项。
- **M10.2.2（K2.2 / B37）**：新增 `tests/e2e/hydration.ts` 的 `waitForHydration` / `gotoHydrated`，按判据仅迁移 quick-add / calendar / recurrence / a11y / tasks 5 个 spec 共 8 处导航；新增延迟资源复现用例（裸 `goto` 快速添加失败、`gotoHydrated` 后成功）；其余 `goto` 不盲改。
- **M10.2.3（K2.3 / B13）**：新增 en-US 长文案真实 Chromium 回归（列表 / 设置 / 任务创建 / 任务详情 / AI 验收 × 移动 390×844 / 桌面 1440×900 × light / dark 共 20 格）；20 / 20 通过（`maxOverflow = 0`、`clipped = 0`、`pageErrors + consoleErrors = 0`），20 张截图与 `metrics.json` 留存 `artifacts/ui/2026-12-26-b13-en-us-long-copy/`；见 [B13 UI 审计摘要](2026-12-26-ui-b13-en-us-long-copy.md)。

## 2. 验收矩阵

| 编号 | 验收点 | 证据 | 结论 |
| --- | --- | --- | --- |
| M10-A1 | K1 CLI 只读盘点 / 禁用 / 撤销会话 / 重置密码 / 删除边界完成并有合成 fixture 单测与 CLI 冒烟；`security-guardian` 专项与 Review Gate Pass | K1.1 / K1.2 / K1.3 安全摘要（audit-depth=deep，均 Pass）、合成 SQLite fixture 单测与集成测试、CLI 冒烟、独立 Review Gate 记录（`artifacts/review-gate/2026-12-25-m10-k1-1.md`、`2026-12-26-m10-k1-2.md`、`2026-12-26-m10-k1-3.md`，gitignored） | Pass |
| M10-A2 | 破坏性操作无显式确认不执行、dry-run 不改库；默认不物理删除任务 / 附件，遵守不删除用户数据红线 | K1.2 确认契约 / 事务回滚 / 任务与附件计数不变；K1.3 `delete` 仅禁用 + 撤销会话（用户 / 任务 / 附件计数一致、可 `enable` 恢复）、`--purge` / `--anonymize` 明确拒绝；见安全摘要 §2–§3 与指南 §4.1 | Pass |
| M10-A3 | K2.1 漂移机检负例失败、修复通过；K2.2 限量迁移可复现；K2.3 en-US 长文案真实 Chromium 证据齐全 | K2.1：负例 fixture 退出码 1 并列出 3 条漂移项，真实仓库 `e2e:drift:check` 通过（9 个 Playwright job）；K2.2：Review Gate 第 2 轮 Pass，迁移位置 `grep` 可复算（5 个 spec 共 8 处 + helper 1 处），定向 Chromium E2E 12 passed；K2.3：真实 Chromium 20 格通过、`maxOverflow=0` / `clipped=0` / errors=0、20 张截图与 metrics 留存、UI 审计摘要与 Review Gate Pass | Pass |
| M10-A4 | `pnpm check` 与相关 E2E / 视觉门禁全绿；文档、规划与审计同步；不自动发布 / 不未经授权 push | 2026-12-26 收口 `pnpm check` 通过（106 文件 / 646 单测、integration 3 文件 / 13 测试、build / smoke / lint / css / md / typecheck / plan / docs / audit / ai 全绿）；本验收、归档、roadmap / todo-archive / design04 / backlog / README / standards / 指南同步完成；未触发 Release / 自动发布 | Pass |

## 3. 质量门与 Review Gate 快照

- 2026-12-25–26 M10 实现阶段（各切片审计摘要记录）：K1.1 定向单测 1 文件 / 13 测试，`pnpm check` 104 文件 / 629 单测；K1.2 定向单测 2 文件 / 20 测试 + 集成层 1 文件 / 3 测试，`pnpm check` 105 文件 / 637 单测、integration 3 文件 / 12 测试；K1.3 定向单测 2 文件 / 25 测试 + 集成层 1 文件 / 4 测试，`pnpm check` 105 文件 / 642 单测、integration 3 文件 / 13 测试；K2.1 定向单测 1 文件 / 4 测试，`e2e:drift:check` 9 个 Playwright job，负例返回 1；K2.2 定向 Chromium E2E 12 passed（6 个 spec）；K2.3 定向 Chromium E2E 2 passed（20 格，`metrics.json` 实测 `cells=20` / `maxOverflow=0` / `clippedTotal=0` / errors=0），`pnpm check` 106 文件 / 646 单测、integration 3 文件 / 13 测试。
- 2026-12-26 M10 收口：本轮为纯文档 / 规划归档（不改运行代码 / 依赖 / DB / `AGENTS.md`）；执行全量 `pnpm check` 通过（106 文件 / 646 单测、integration 3 文件 / 13 测试、build / smoke 与全部门禁；eslint 0 error / 2 条既有 `tests/unit/scripts/user-maintenance.spec.ts` max-lines warning；日志 `/tmp/opencode/m10-closure-check.log`），文档门禁与 `git diff --check` 通过；独立 code-reviewer 文档 Review Gate 记录 `artifacts/review-gate/2026-12-26-m10-closure.md`（gitignored）。
- Review Gate：K1.1 第 2 轮 Pass、K1.2 第 3 轮 Pass、K1.3 第 2 轮 Pass（均 audit-depth=deep，0 blocker）；K2.1 第 1 轮 Pass、K2.2 第 2 轮 Pass、K2.3 第 1 轮 Pass（audit-depth=standard，0 blocker）；记录均在 `artifacts/review-gate/`（gitignored）。
- CI / 发布：收口时 `origin/master` 为 `b6ec8cc`（Test / CodeQL / E2E / Sharing E2E / 周回归历史 run success）；M10 本地提交 `65c1ba7`..`3186a86` 待按任务授权推送并监控 CI；`gh run list` 无对应 M10 提交 run；未触发 Release / tag / 自动发布。

## 4. 验收边界与残余风险

- **K1.3 匿名化 / 物理清理未授权**：`user:delete` 仅软删除（禁用 + 撤销会话）；`--purge` / `--anonymize` 被显式拒绝；任何物理清理需用户单独授权、先备份并明确保留策略，另行 dry-run 与安全审计，本轮未实现、未验证。
- **CLI 安全边界与残余**：只读盘点 / 变更均以合成 SQLite fixture 测试，未读取真实数据库 / 任务 / 邮件 / token；WAL 快照非事务一致、强杀可能残留权限受限临时目录；变更前需人工 `pnpm db:backup`（CLI 不自动备份）；`reset-password` 需经 stdin 管道输入（无 TTY 隐藏提示）；多条 credential account 时 fail-closed 待人工清理；高并发 SQLite busy 未压测；未覆盖 Windows / 不同 SQLite 版本行为。
- **K2.1 工作流边界**：未在真实 GitHub Actions 运行负例，仅本地脚本 / 单测 / `pnpm check` 验证；除字体安装与 drift check 步骤外未改变 workflow 触发 / 权限 / 任务语义；未验证 runner 实际 `apt-get` 网络可用性。
- **K2.2 hydration 边界**：仅 Chromium；helper 复现用例 400ms 断言窗口与 1200ms 资源延迟余量约 700ms，极慢 runner 理论上可能抖动；`ClientOnly` 未使用 / 未覆盖；未验证 Firefox / WebKit / mobile-chromium；未做全库 `goto` 盲改。
- **K2.3 长文案边界**：仅 Chromium 与当前 5 个关键页面的 en-US 长文案；未覆盖 320px 极窄视口、全部设置抽屉展开态、全部 AI 验收状态与真机；布局断言为页面级横向溢出 + 关键 UI 选择器 hidden/clip 检查，不等同全页面逐元素像素级无截断；截图 / metrics 在 gitignored `artifacts/`。
- **未授权候选**：B26 后置留 [Backlog](../plan/backlog.md)；K3–K7、真机 / 外部环境 / 凭据类（B03 / B15 / B17 / B18 / B19 / B25 / B27 等）保持未授权，见 [2026-12-25 规划草案](../plan/drafts/2026-12-25-next-stage-planning.md)，不随 M10 归档上收或启动。

## 5. 相关文档

- [M10 归档](../plan/archive/todo-archive-phases-m10.md) · [阶段索引](../plan/roadmap.md) · [待办归档](../plan/todo-archive.md)
- [K1.1 安全摘要](2026-12-25-security-user-maintenance-cli.md) · [K1.2 安全摘要](2026-12-26-security-user-maintenance-disable.md) · [K1.3 安全摘要](2026-12-26-security-user-maintenance-password-delete.md) · [B13 UI 审计摘要](2026-12-26-ui-b13-en-us-long-copy.md)
- [维护者 CLI 指南](../guides/user-maintenance.md) · [2026-12-25 规划草案](../plan/drafts/2026-12-25-next-stage-planning.md) · [Backlog](../plan/backlog.md)
