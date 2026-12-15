# 日志警告修复安全摘要

> 日期：2026-12-16 │ 范围：better-auth 客户端 IP 头、`createError` 错误消息与 `statusMessage` 规范化、前端错误文案读取
> 审计依据：[审计规范 §3](../standards/audit.md)；安全面与判据见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。

## 1. 结论

- 结论：**Pass**。
- audit-depth：`standard`。改动涉及请求 IP 解析（限流）与统一 API 错误字段；不新增数据写入或外部请求。
- 等级：项目声明 `tier=normal`、`externalExposure=public`；本轮只审日志警告涉及面，不做全站安全复扫。

## 2. audit-depth 与覆盖矩阵

| 检查面 | 覆盖 | 结果 | 证据 |
| --- | --- | --- | --- |
| better-auth IP 头 | 入口保留代理写入的 `X-Forwarded-For`，缺失时用连接地址补齐；SSR 内部转发沿用该头 | production preview 直接访问 `/` 后不再出现 Rate limiting 无法解析客户端 IP 警告 | `server/plugins/client-ip.ts`、`server/utils/auth-client-ip.ts`、`tests/unit/auth/auth-client-ip.spec.ts` |
| better-auth 限流 | 补齐后 process 级共享桶不再覆盖全部请求；单值 XFF 解析走原库逻辑 | `GET /`、`POST /api/auth/sign-in/email` 请求日志无该 WARN | preview run log（见 §6） |
| h3 错误消息 | 全部 `createError` 改用 `message`；`statusMessage` 由插件规范为标准 HTTP 原因短语 | 中文错误请求不再输出 `[h3] Please prefer using message...` 警告 | `server/plugins/api-errors.ts`、`scripts/check-api-errors.mjs`、`tests/unit/api-errors/plugin.spec.ts` |
| API 错误本地化 | zh 保持中文 `message`，en 翻译为英文 `message`；`data.code` 稳定；`statusMessage` 只留 ASCII 原因短语 | e2e-sharing `api-errors-i18n.spec.ts` 通过 | `tests/e2e-sharing/api-errors-i18n.spec.ts` |
| 前端错误展示 | `apiErrorMessage` 读取 `data.message`；直读 `statusMessage` 的组件改走统一 helper / message 优先 | 相关组件与 helper 类型检查、构建、单测通过 | `composables/use-lists.ts`、`components/*`、`pages/settings.vue` |
| 错误映射扫描 | 校验脚本改为解析 `createError` 与 helper 的中文 `message` 字面量 | `pnpm api:errors:check` 通过；新增脚本单测 | `scripts/check-api-errors.mjs`、`tests/unit/scripts/check-api-errors.spec.ts` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `server/api/auth/[...all].ts` / 请求入口 | production 下直接访问容器端口或 SSR 内部请求可解析客户端 IP | 原实现未传 `X-Forwarded-For` 时 better-auth 返回 null，整进程退回共享限流桶并打印 WARN | preview 直接 GET `/` 复现；修复后同一请求日志无该 WARN；`tests/unit/auth/auth-client-ip.spec.ts` 覆盖保留 / 补齐 / 空白 | Nitro request hook 在请求入口保留已有 XFF，缺失时用 `context.clientAddress` 或 socket 地址补齐 | fixed / verified |
| F2 | 全站 `createError` 调用点 | h3 不再因非 ASCII `statusMessage` 输出弃用警告 | 157 处中文 `statusMessage` 触发 `[h3] Please prefer using message...`，且未来会被 sanitize 清空 | `pnpm api:errors:check`；`tests/unit/api-errors/plugin.spec.ts`；preview 401 请求日志无 h3 WARN | 全部错误改 `message`；插件把 `statusMessage` 规范为 `STATUS_CODES` 标准原因短语，翻译只写 `message` | fixed / verified |
| F3 | `composables/use-lists.ts` 与前端直读错误组件 | 统一从 `data.message` 取用户文案，旧 `statusMessage` 仅作兼容回退 | 修复前部分组件直接读 `statusMessage`，迁移后会丢失用户文案 | 代码检索无直读 `statusMessage`（除兼容回退）；`pnpm typecheck`、定向单测通过 | `apiErrorMessage` 增加 fallback 参数；组件改用 helper 或 `message` 优先；MCP HTTP 客户端同步 | fixed / verified |

## 4. 关键实测值

- production preview 直接访问 `/` + 错误登录 + 未登录 `/api/lists`：日志仅出现 `Better Auth: User not found`，无 `Rate limiting could not determine a client IP`、无 `[h3] Please prefer using` 警告。
- 未登录 `/api/lists` 返回：`statusCode: 401`、`statusMessage: "Unauthorized"`、`message: "请先登录"`、`data.code: "unauthorized"`。
- 单测：`pnpm test tests/unit tests/shared tests/server` 86 files / 507 tests 通过；`tests/e2e-sharing/api-errors-i18n.spec.ts` 通过。
- 校验脚本：`pnpm api:errors:check` 通过，解析 157 个 `createError` 调用并拦截未映射中文 `message`。

## 5. 未覆盖边界与残余风险

- 仍信任单值 `X-Forwarded-For`；若将 3000 端口直接暴露公网，客户端可伪造该头绕过基于 IP 的限流。部署仍要求反向代理覆盖 XFF，并把 3000 限制为本机 / 防火墙访问（见 [部署指南 §3](../guides/deployment.md)）。
- 未验证 `$proxy_add_x_forwarded_for` 多值链；多值场景需按 Better Auth 文档配置 `advanced.ipAddress.trustedProxies`，本轮未新增该配置项。
- 未改变 better-auth 对错误登录打印 `User not found` 的日志；该输出不包含密码和任务正文。

## 6. 证据路径

- 安全摘要：本文件；UI 相关审计见 [个人中心反馈 UI 摘要](./2026-12-16-ui-profile-feedback.md)
- 预览日志复现：`artifacts/ui-review/2026-12-16/`（临时日志位于本机 `/tmp/opencode/preview3.log`，不入库）
- 单测：`tests/unit/auth/auth-client-ip.spec.ts`、`tests/unit/api-errors/plugin.spec.ts`、`tests/unit/scripts/check-api-errors.spec.ts`、`tests/unit/agents/agent-auth.spec.ts`
- 定向 E2E：`tests/e2e-sharing/api-errors-i18n.spec.ts`
- 实现：`server/plugins/client-ip.ts`、`server/utils/auth-client-ip.ts`、`server/plugins/api-errors.ts`、`composables/use-lists.ts`
