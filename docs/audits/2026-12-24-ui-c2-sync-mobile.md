# M9 C2 多端同步与桌面 / 移动体验审计摘要

> 日期：2026-12-24 │ 范围：C2.1 双端同步验收矩阵、C2.2 失败恢复与诊断、C2.3 PWA 与移动体验收口
> 审计依据：[审计规范 §2](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。
> 证据：`artifacts/ui-audit/2026-12-24-c2/`（gitignored：`mobile-metrics.json` 与 11 张真实 Chromium 截图，共 12 个文件）；`artifacts/benchmarks/`（`tasks-1000-desktop.json`、`tasks-1000-mobile.json`、`task-operations-p95.json`）。

## 1. 结论

- 结论：**Pass**（双端同步 <3 秒、离线恢复 / 重复提交幂等、SSE 断连重连 / cursor 410 snapshot / outbox 24h 面板 / 冲突箱保留、PWA 安装更新提示、移动壳与性能基线通过；无 blocker / warning）。
- audit-depth：`standard`。覆盖 Chromium 桌面 1440×900 与移动 390×844（含 320 / 768 / 1024 宽度回归）亮暗、zh/en、SSE 断连 / 重连、轮询降级、cursor 410、outbox 24h、冲突重试、PWA 安装 / 更新提示、软键盘视口与性能基线。
- 实现要点：
  - C2.1 / C2.2：`use-offline-sync` 增量化 `revision` 刷新（列表页 / 智能清单 / 侧栏计数），SSE `/api/sync/stream`（仅 ready / change / ping 信号，不携带内容）+ 1.5 秒手动重连 + 不可用时 3 秒轮询；`/api/sync/pull` cursor 过期 / 越界 / 日志裁剪返回 410，客户端全量 snapshot 恢复；outbox 重试计数 / 最后错误并展示 24 小时待处理面板；冲突箱持久化本地与服务端版本，支持重试本地（重新入队）或明确丢弃，不静默丢失本地改动；同步状态在侧栏 / 抽屉可见。
  - C2.3：PWA `beforeinstallprompt` 安装提示、`controllerchange` 更新提示（含取消 / 刷新）；`--app-vv-height` 跟随 `visualViewport` 适配软键盘；移动输入框统一 ≥16px、安全区沿用 `--caomei-safe-area-bottom`、触摸目标保持 ≥44px；既有 100dvh / 响应式断点保持。
  - 性能：1000 条任务桌面滚动 p95 77.6ms、移动 87.1ms（预算 120ms）；常规完成操作 p95 55.4ms（预算 300ms）。
- 未纳入：B41 / B13 / B24 属 U1.2；真机 / iOS 主屏 / 真实软键盘与系统安全区验证属 C5 / Backlog B03 / B25，机器人不伪造。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 双端同步矩阵 | 桌面 + Pixel 7 移动上下文同账号：新建 / 修改 / 完成 / 批量 / 拖拽 / 删除；断言 <3000ms 可见 | `tests/e2e/sync-matrix.spec.ts` 通过（实测总耗时 4.1s，含全部断言） |
| 离线恢复 / 幂等 | 离线创建 / 完成恢复后同步；`/api/sync/push` opId 重复返回 duplicate；首轮 sync 用例与 service 单测 | `tests/e2e/offline.spec.ts`（既有）+ `tests/unit/sync/sync-service.spec.ts`（10 passed） |
| SSE 断连 / 重连 / 轮询 | 拦截 `/api/sync/stream` 503 → 轮询补拉；放开后 1.5s 重连实时可见；同步状态 DOM `data-sse` 可见 | `tests/e2e/sync-recovery.spec.ts`（3 passed） |
| cursor 410 → snapshot | `/api/sync/pull` 过期 / 未来 / 裁剪 cursor 返回 410；客户端自动 snapshot 并刷新 UI | `sync-service.spec.ts` 410 单测 + `sync-recovery.spec.ts` 真实浏览器验证；服务日志确认 410 |
| outbox 24h 面板 | 注入 25 小时前 outbox 条目 → 离线重载显示待处理横幅与面板（动作 / 最近错误）；联网重试成功且本地改动保留 | `sync-recovery.spec.ts` 通过 |
| 冲突箱 | 注入版本冲突 → 冲突横幅 + 对话框显示本地 / 服务端标题；重试本地后服务端标题更新，不丢本地改动 | `sync-recovery.spec.ts` 通过 |
| PWA 安装 / 更新提示 | manifest `standalone`、installability 0 错误、离线回退、安装提示可点击、更新提示可取消 | `tests/e2e/pwa.spec.ts` 通过；`pwa-install-prompt.png`、`pwa-update-prompt.png` |
| 桌面 / 移动亮暗与安全区 | 390×844 / 1440×900 × light / dark × zh/en 共 8 格；320 / 768 / 1024 宽度；无横向溢出；触摸目标 ≥44px；`--app-vv-height` 与输入框 16px | `mobile-metrics.json`（cells 8 / errs 0 / widthResults overflow 0）；10 张截图 |
| 软键盘视口 | 390×844 → 480 高度聚焦输入框；`--app-vv-height=480px`、无溢出、字号 16px | `mobile-metrics.json` keyboard；`mobile-keyboard-viewport.png` |
| 性能基线 | 1000 条首屏 / 滚动桌面 + 移动；常规完成任务 12 次 p95 | `tasks-1000-desktop.json` / `tasks-1000-mobile.json` / `task-operations-p95.json`；断言全部通过 |
| 质量门 / 审查 | 全量 `pnpm check`、既有离线用例、视觉基线、独立 Review Gate、安全摘要 | `pnpm check` 102 文件 / 610 单测通过；`test:visual` 5 passed；见 §4 / §6 |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `composables/use-offline-sync.ts` 冲突重试 | 冲突箱重试本地不丢改动并重新入队 | 初版将 Vue 响应式 server 对象写入 IndexedDB 触发结构化克隆错误；改为 JSON clone 后重试成功 | `sync-recovery.spec.ts` 初轮失败 → 修复后通过；trace 确认单次 conflict 请求与重试 | 已对 conflicts / rejections / Dexie 写入做 JSON clone；补回归用例 | fixed / verified |
| `composables/use-offline-sync.ts` SSE 断线 | 断线后可自动重连并回退轮询 | 初版依赖浏览器 EventSource 自动重试，503 场景 20 秒内未重连；改为 onerror 关闭并 1.5s 手动重连 + 3s 轮询降级 | `sync-recovery.spec.ts` 修复后通过 | 保持；慢网 / 服务端重启场景依赖重连定时器与 visibility / online 触发 | fixed / verified |
| `composables/use-offline-sync.ts` 远端变更刷新 | 另一端 API 变更后页面 <3s 刷新 | 初版只写 Dexie / revision 只在拒绝时递增，页面不刷新；现 pull 变更、push 应用、snapshot 恢复均递增 revision，列表 / 智能清单 / 侧栏监听刷新 | `sync-matrix.spec.ts` 六类操作 <3s 通过 | 保持；任务详情打开时的实时刷新仍以列表 / 重载为准 | fixed / verified |
| `server/api/sync/stream.get.ts` SSE 端点 | 鉴权、无内容泄露、可清理 | 仅登录用户可连；仅发送 ready / change / ping 信号；关闭清理订阅与心跳；请求日志降噪 | 安全摘要 `2026-12-24-security-sync-recovery.md`；`sync-recovery.spec.ts` | 保持；单实例内存事件总线不适用于多实例，后续如切多实例需外部 pub/sub | verified |
| `layouts/default.vue` 冲突 / outbox 面板 | 可见状态、可重试、无横向溢出 | 新增冲突箱对话框（本地 / 服务端版本、重试 / 丢弃）、待处理面板、侧栏 / 抽屉同步状态；亮暗 8 格无 console error / 溢出 | `mobile-metrics.json`、`sync-recovery.spec.ts` | 保持；未扩大为全站改版 | fixed / verified |
| `tests/e2e/performance.spec.ts` 常规操作计时 | 常规操作 p95 <300ms | 初版脚本点击后未等待 hydration 导致超时；加入 `waitForHydration` 后 p95 55.4ms、max 55.4ms | `task-operations-p95.json` | 保持；CI 抖动如超预算可用同口径复测 | fixed / verified |
| 真机 / 外部环境 | 不伪造自动化通过 | iOS 主屏 standalone / 真实软键盘 / 系统安全区 / Android 触摸惯性仍属 C5 / Backlog B03 / B25 | todo / backlog 记录 | 留待用户设备环境验收；本轮仅 Chromium 模拟视口与视觉键盘高度 | deferred（环境类） |

## 4. 关键实测值

- 定向 E2E：`sync-matrix.spec.ts`（1 passed，全流程 4.1s）、`sync-recovery.spec.ts`（3 passed）、`pwa.spec.ts`（1 passed）、`mobile-experience-audit.spec.ts`（1 passed）、`performance.spec.ts`（2 passed）。
- 回归：既有 `offline.spec.ts` + `offline-rejection-ui.spec.ts`（3 passed，含 auth setup）与视觉基线 `pnpm test:visual`（5 passed）均通过，桌面 / 移动布局与离线拒绝横幅未回归。
- 性能：1000 任务桌面首屏 2012ms / 滚动 p95 77.6ms / heap 51MB；移动首屏 4007ms / 滚动 p95 87.1ms；完成任务 12 次 p50 32.8ms / p95 55.4ms / max 55.4ms（预算 300ms）。
- 移动体验：8/8 格 `overflow=0`、`pageErrors=[]`、`consoleErrors=[]`；320 / 768 / 1024 宽度 `overflow=0`；390 移动触摸目标 check / star / drag / menu 均 ≥44×44；输入框 16px；软键盘 480px 视口 `--app-vv-height=480px`、overflow 0。
- 同步：双端新建 / 修改 / 完成 / 批量 / 拖拽 / 删除断言均 <3000ms；SSE 断连后 9s 内轮询补拉、重连后实时可见；cursor 410 后 snapshot 恢复；outbox 25h 条目进入面板并重试成功；冲突重试后服务端标题更新。
- 证据截图：`artifacts/ui-audit/2026-12-24-c2/` 共 11 张（8 格移动 / 桌面 × 亮暗 × zh/en、键盘视口、PWA 安装 / 更新提示）+ `mobile-metrics.json`（共 12 个文件）。

## 5. 未覆盖边界与残余风险

- 仅 Chromium（桌面 / Pixel 7 视口模拟）；未在 Firefox / WebKit、iOS Safari / Android Chrome 真机验证 standalone、系统安全区、真实软键盘顶起与触摸惯性（C5 / Backlog B03、B25）。
- SSE 为单实例内存事件总线；多实例 / 跨主机部署需外部 pub/sub（当前 SQLite 单实例范围外，转 C6 评估）。
- SSE 断连重连依赖客户端定时器 + 轮询降级；长时间离线合并的 outbox 仍按每批 100 条顺序提交，超过 24 小时展示面板但不自动丢弃。
- 冲突重试会沿用当前服务端版本重新提交本地 payload；若期间服务端再次变更会产生新冲突并保留，不会静默覆盖。
- 性能测试在共享 runner 抖动时使用 `E2E_PERF_P95_BUDGET_MS` 覆盖；本轮记录为本机 / 容器基线，不构成真机性能保证。

## 6. 证据路径

- 原始 UI / 性能证据：`artifacts/ui-audit/2026-12-24-c2/`、`artifacts/benchmarks/`（均 gitignored）。
- 安全摘要：`docs/audits/2026-12-24-security-sync-recovery.md`；原始证据 `artifacts/security/2026-12-24-sync-recovery/`。
- 代码：`composables/use-offline-sync.ts`、`composables/use-pwa.ts`、`components/pwa-prompts.vue`、`plugins/viewport.client.ts`、`layouts/default.vue`、`components/smart-task-list-page.vue`、`server/api/sync/stream.get.ts`、`server/services/sync/{events,index,change-log}.ts`、`lib/offline-db.ts`。
- 测试：`tests/e2e/{sync-matrix,sync-recovery,pwa,mobile-experience-audit,performance}.spec.ts`、`tests/unit/sync/sync-service.spec.ts`。
- 审查记录：`artifacts/review-gate/2026-12-24-m9-c2.md`（gitignored）。
