# 测试规范

> 版本：v1.1 │ 日期：2026-12-10
> 质量门以 `AGENTS.md §5` 为准；本文只定义测试分层、命令口径与必测面。

## 1. 分层

分层按**依赖边界**划分，而不是按业务模块：同一目录下可以有不同层的用例，但每层必须能独立执行且失败信号可区分。

| 层 | 命令 | 依赖边界 | 范围 |
| --- | --- | --- | --- |
| 应用冒烟 | `pnpm test:smoke` | 已构建产物（`.output`）+ 独立临时数据目录 | 启动、迁移、`/api/health`、`/login`、SQLite 落盘、重启后仍可用 |
| 单元 | `pnpm test:unit` | 进程内，无外部依赖 | 纯函数、规则引擎、校验、序列化、服务层（内存 SQLite） |
| 集成 | `pnpm test:integration` | 真实进程 + 磁盘 SQLite + HTTP | server routes 鉴权、写读回、错误码、导出与日历接口 |
| E2E | `pnpm test:e2e` | 浏览器 + 真实构建 | 登录、CRUD、离线、导出、冲突、PWA 安装 |
| E2E smoke | `pnpm test:e2e:smoke` | 浏览器 + 真实构建 | 登录 / 列表 / 任务三条主链 |
| 视觉 | `pnpm test:visual` | 浏览器 + 截图基线 | 任务行 / 详情 / 列表头 / 移动壳；亮 / 暗、六档视口 |

约定：

- 新用例按依赖边界选层：能在进程内跑完的放 `tests/unit`，必须起真实服务 / 落盘的放 `tests/integration`，必须操作浏览器的放 `tests/e2e`。
- 现有 `tests/unit` 中的服务层用例（如 `sync`、`mcp`、`database`、`api-errors`）使用内存 SQLite，不跨进程，仍归**单元**层：换来秒级反馈，跨进程语义由集成层补足。
- `tests/integration` 串行执行，共用一次启动的进程与数据目录；需要独立状态时另起端口而非并行复用。
- `test:visual` 与 `test:e2e` 都会重建并占用 `.output`，同一工作区不能并行执行。

## 2. 核心逻辑必测

- RRULE 展开、时区与 DST 边界。
- occurrence 级完成 / 跳过；重复任务推进与终止。
- 提醒 claim、幂等、失败重试、升级到 `awaiting_human`。
- 同步 push / pull、冲突副本、`opId` 幂等。
- ICS 字段映射与时间不偏移。
- MCP 工具入参校验、鉴权、限流、重复调用不产生重复任务。
- 软删除与回收站恢复。

## 3. 关键路径 E2E

1. 登录 / 首用户创建。
2. 建列表 → 加任务 → 设到期 / 提醒 / 重复 → 加入我的一天 → 完成。
3. 离线新增 / 完成 → 恢复在线同步且不重复。
4. 导出 ICS / JSON → 第三方客户端或导入回读。
5. 两客户端并发修改同一任务 → 冲突提示与副本。
6. 移动端 390 / 320：无横向溢出、主操作 ≥44、安全区正确。

## 4. 质量门

PR 门禁（`.github/workflows/test.yml`，并行 4 个 job，PR ≤ 20 分钟、不含镜像构建）：

```bash
pnpm test:unit
pnpm build && pnpm test:smoke && pnpm test:integration
pnpm test:e2e:smoke
```

- `quality` job 承担 `ai:check` / `audit:docs:check` / `docs:links:check` / `deploy:check` / `i18n:check` / `api:errors:check` / `plan:check` / `e2e:drift:check` / lint / stylelint / markdownlint / typecheck。
- E2E 工作流一致性：`pnpm e2e:drift:check` 校验 Playwright job 的 chromium 安装、CJK 字体、`pnpm exec` + `--project=` 过滤与 `E2E_PERF_P95_BUDGET_MS` 预算 env 是否漂移；负例 fixture 必须失败。
- 完整 e2e、视觉基线与多浏览器矩阵由 `e2e.yml` 承担（push master + 夜间矩阵），跳过项与 artifacts 约定见 [E2E 与视觉的 CI 归属](./e2e-known-skips.md)；慢检查与覆盖率由周回归承担。

周回归（`.github/workflows/regression-weekly.yml`，周五 20:00 Asia/Shanghai + 手动）：

- 覆盖文档 / i18n / 部署路径 / API 错误码 / 规划进度、lint / typecheck、`test:coverage`、构建 + `test:smoke` + `test:integration`、完整 e2e、视觉基线、`pnpm audit`（high+）、已发布 `latest` 镜像冒烟（docker.io 与 ghcr.io，共用 `scripts/docker-smoke.sh`）。
- 不阻断合并；失败结论写入 run summary，artifacts 保留 30 天。
- 覆盖率只统计单元 / 服务层测试；`tests/perf` 基准单独用 `pnpm bench:*` 运行，避免覆盖率插桩压垮 p95 预算。

全量门禁（提交前与发布前）：

```bash
pnpm check
```

- 覆盖上述全部分层（含 `test:smoke` 与 `test:integration`）与构建。
- 提交前跑与改动相关的最小充分检查；发布前跑全量。
- 失败先复现再修；同一问题失败两次必须重新分析根因。
- 不把“模拟器通过”写成“真机通过”；真机未覆盖项必须登记。
