# M9 C2 同步恢复 / SSE 与离线诊断安全摘要

> 日期：2026-12-24 │ 范围：SSE 变更通知端点、cursor 过期 410、outbox 本地诊断与重试、冲突箱 JSON 持久化、同步状态日志
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。

## 1. 结论

- 结论：**Pass**（同步恢复与诊断路径未引入新的数据泄露 / 越权写入面；audit-depth=`standard`）。
- audit-depth：`standard`。覆盖 `/api/sync/stream` 鉴权与内容、cursor 410 错误消息、outbox / 冲突 IndexedDB 本地数据、客户端结构化日志脱敏、单实例边界。
- 实现要点：
  - `/api/sync/stream` 使用 `requireUser` 鉴权；只发送 `ready` / `change` / `ping` 信号与时间戳，不携带任务 / 列表 / 标签内容；变更后由客户端带会话按权限调用 `/api/sync/pull` 过滤可见性；连接关闭清理订阅与心跳并禁用代理缓冲；请求日志加入静默路径。
  - `/api/sync/pull` 在日志为空 / 被裁剪 / cursor 落在未来时返回 410 与固定错误消息（不回显数据库内容 / SQL），客户端走已鉴权 `/api/sync/snapshot`。
  - outbox / 冲突 / rejections 仅保存在浏览器 IndexedDB；冲突重试 / 丢弃需用户点击显式操作；写入 IndexedDB 前 JSON clone 避免响应式 Proxy 结构化克隆失败；结构化 `[sync]` 日志只含事件、计数、cursor、状态码，不含任务标题 / 备注 / token。
  - 离线重试仍走既有 `/api/sync/push` 的 opId 幂等与权限校验，不新增绕过入口。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 鉴权 / 内容 | SSE 仅登录可连、仅信号；pull / snapshot / push 仍走 requireUser | `server/api/sync/stream.get.ts`、`sync-recovery.spec.ts`；源码扫描无内容载荷 |
| 错误信息 | 410 / 401 不回显 SQL / 用户数据 | `sync-service.spec.ts` 410 单测；客户端只记录状态码 |
| 本地数据生命周期 | 冲突 / outbox 不静默丢弃；重试 / 丢弃显式；JSON clone | `sync-recovery.spec.ts` 冲突重试 / outbox 面板通过 |
| 日志脱敏 | `[sync]` 仅事件 / 计数 / cursor / 状态；服务端请求日志静默 SSE | 源码扫描 `composables/use-offline-sync.ts`；`server/middleware/request-log.ts` |
| 幂等 / 越权 | 重放 opId 返回 duplicate / 跨用户拒绝；SSE 不共享数据 | 既有 `sync-service.spec.ts` 幂等 / 越权测试 + 本轮单测 |
| 单实例边界 | 内存事件总线仅唤醒本进程客户端，不跨实例 | 文档与代码边界；多实例转 C6 |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `server/api/sync/stream.get.ts` SSE 广播 | 不向未授权或无关用户泄露实体内容 | 鉴权后才建立流；事件总线仅广播无数据信号；实体经带权限 pull 获取 | 代码审阅 + `sync-recovery.spec.ts` | 保持；若后续改广播 payload 必须重新审计 | verified |
| `composables/use-offline-sync.ts` 冲突 JSON 化 | 冲突保留 / 重试不因结构化克隆失败而丢改动 | 初版响应式 Proxy 导致 IndexedDB DataCloneError；现 cloneJson 后持久化 / 重试成功 | `sync-recovery.spec.ts`；trace console error 修复前后 | 保持；所有新本地持久化字段先 clone | fixed / verified |
| `server/services/sync/index.ts` cursor 410 | 过期 cursor 返回固定 410，不泄露数据 | cursor 越界 / 日志裁剪 / 空日志返回 410 固定文案 | `sync-service.spec.ts` 410 测试 | 保持；change_log 清理策略变更时同步 | verified |
| 真机 / 多实例 | 不宣称自动化覆盖 | 仅 Chromium 单实例；多实例 pub/sub 与真机留 C6 / C5 Backlog | 审计摘要与规划 | 后续授权再评估 | deferred（环境类） |

## 4. 关键实测值

- `tests/unit/sync/sync-service.spec.ts` 11 passed（含 410、opId 幂等、越权拒绝、广播事件）。
- `tests/e2e/sync-recovery.spec.ts` 3 passed（SSE 503 → 轮询补拉 → 重连；410 → snapshot；outbox 25h 面板重试；冲突箱重试）。
- 全量 `pnpm check` 与独立 Review Gate 见 UI 摘要 / Review 记录。
- 源码扫描：SSE / 事件总线无 push payload、无 token / 任务内容；客户端日志无任务字段。

## 5. 未覆盖边界与残余风险

- 单实例内存事件总线不适合多实例 / 跨主机；多实例需外部消息通道并重新做鉴权与限流审计。
- SSE 长连接在反向代理下需禁用缓冲 / 合理 read timeout（已设置 `Cache-Control: no-cache` 与 `X-Accel-Buffering: no`）；具体代理配置由部署方验证。
- 离线 IndexedDB 数据依赖浏览器本地存储安全；共享设备 / 浏览器清理会清空本地 outbox / 冲突副本，前端已通过面板提示但不提供加密存储。
- 410 判定依赖全局 `change_log` min / max；当前无自动保留期清理作业，未来引入清理时需保持 410 语义并补集成测试。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-24-sync-recovery/`（`tests.txt`、`controls.txt`）。
- 代码：`server/api/sync/stream.get.ts`、`server/services/sync/{events,index,change-log}.ts`、`composables/use-offline-sync.ts`、`server/middleware/request-log.ts`。
- 测试：`tests/unit/sync/sync-service.spec.ts`、`tests/e2e/sync-recovery.spec.ts`、`tests/e2e/sync-matrix.spec.ts`。
- UI 摘要：`docs/audits/2026-12-24-ui-c2-sync-mobile.md`。
