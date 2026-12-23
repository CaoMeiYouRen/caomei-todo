# 浏览器推送启用失败：`Registration failed - push service error` 审计摘要

> 日期：2026-12-23 │ 范围：设置页「浏览器推送」启用失败的错误归因、错误提示/重试/超时/HTTPS/VAPID 校验与测试
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass（交互与错误处理验证；非视觉排版专项）**（根因判定为浏览器/系统推送服务侧；应用侧修复错误提示与容错，1 条 finding 已 fixed / verified）。
- audit-depth：`standard` 交互范围。覆盖 `Registration failed - push service error`、权限拒绝、非 HTTPS、VAPID 公钥格式错误、SW 未就绪、服务端 503/401/5xx、网络错误、浏览器订阅超时与服务端接口超时分类；真实浏览器用隔离预览 + mock PushManager 验证。本轮未采集 320/390/768/1024/1440 × light/dark × zh/en 长错误文案的视觉矩阵截图与计算样式，视觉边界见 §5。
- **根因归因**：`Registration failed - push service error` 是 Chromium `PushManager.subscribe()` 在向系统推送服务（Chrome/Android 的 FCM/GCM）注册订阅失败时抛出的 `AbortError`/DOMException；发生在 `/api/push/public-key` 成功之后，与 service worker scope（错误会是 `no active Service Worker`）、VAPID 公钥（错误会是 `InvalidAccessError` / `applicationServerKey`）或服务端 VAPID 缺失（接口 503）不同。用户手机环境显示「支持 Web Push / 通知权限已授权 / 已安装到桌面」，符合浏览器推送服务不可达（例如手机网络无法访问 FCM/Google Play 服务、系统 Web Push 被限制）的情形，**不是本次应用代码或服务端配置错误**；但原实现直接展示 `error.message` 裸英文、无超时与分类提示，属于应用侧 UX 缺陷。
- **应用侧修复**：
  - 新增 `shared/push/errors.ts`：将浏览器 Push API / SW / 服务端异常归类为可操作中文提示（区分推送服务不可用、权限、HTTPS、VAPID 公钥/配置、SW、网络、浏览器订阅超时、服务端接口超时、登录失效、服务端错误与未知错误），保留可重试标记；`withPushTimeout` 给订阅与接口请求加超时（订阅 25s、接口 15s），避免按钮长时间 loading；区分浏览器推送服务超时与接口请求超时文案。
  - 新增 `shared/push/vapid.ts`：解析并校验 VAPID 公钥（base64url/标准 base64、65 字节未压缩点、首字节 `0x04`），格式错误明确提示检查 `VAPID_PUBLIC_KEY`，不再抛裸 `InvalidAccessError`/`InvalidCharacterError`。
  - `composables/use-push-subscription.ts`：订阅前检查 HTTPS 安全上下文、支持能力与权限；错误统一走分类提示；同页重试复用已登录会话（cookie），失败不显示成功；对 `/api/push/public-key` 响应增加字符串 guard；保留 `/push/` 独立 worker 与旧根 scope 迁移逻辑。
  - `shared/push/capability.ts` + `usePushCapability` + 设置页：新增 `secureContext` / `insecureContext`，非 HTTPS 提示明确，不显示无效订阅按钮；新增 i18n `notify.insecureHint`（zh-CN / en-US）。
- **手机端建议**：先在当前浏览器重试并确认手机网络可访问 Google 推送服务（Android Chrome 依赖 Google Play 服务 / FCM）；仍报 `push service error` 时改用 Chrome（或确认系统未禁用 Chrome 通知/后台限制），并可在设置页下方配置邮件 / Webhook 等外部通道作为兜底；外部通道不受 FCM 不可达影响。服务端 `VAPID_*` 无需因该报错重配（除非界面转为提示 VAPID 缺失/无效）。

## 2. audit-depth 与覆盖矩阵

- 单元测试：`tests/unit/push/errors.spec.ts`、`tests/unit/push/vapid.spec.ts`、`tests/unit/push/capability.spec.ts` 覆盖 push service error / AbortError、权限拒绝、SecurityError、InvalidAccessError、NotSupportedError、SW 错误、服务端 503 VAPID、401、5xx、网络、浏览器订阅超时、接口超时、未知异常；VAPID 65 字节合法 key 与非法/错误长度/错误前缀；insecureContext 能力矩阵；`withPushTimeout` 正常/拒绝/超时/自定义 api-timeout。
- 浏览器（Playwright Chromium，隔离 SQLite 预览服务 127.0.0.1:3110，mock PushManager）：`tests/e2e/push-subscription.spec.ts` 3 项（旧根 scope 迁移、push service error 中文提示 + 重试成功、无效 VAPID 公钥提示）全部通过；无真实 FCM/VAPID 私钥、无真实订阅 endpoint 落盘。
- 未读取/输出 `.env` 的 VAPID 私钥或真实订阅 endpoint；本地 `.env` 未配置 VAPID，因此未做真实推送投递验证。
- 真实手机/真实 FCM 可达性无法在容器内验证；由用户手机端确认网络/系统推送服务状态。

| 检查项 | 覆盖 | 结果 | 证据 |
| --- | --- | --- | --- |
| 错误归因 | 错误发生在 public-key 之后的 `pushManager.subscribe`；错误字符串属于 Chromium push service 注册失败 | 浏览器/网络侧 | 代码路径 `use-push-subscription.ts`；用户截图；`docs/audits/2026-12-06-m2-acceptance.md` 记录 headless Chrome 同类限制 |
| 推送服务错误提示 | mock `DOMException('Registration failed - push service error','AbortError')` | 中文可操作提示、可重试 | `tests/unit/push/errors.spec.ts`、e2e `push-subscription.spec.ts` |
| 权限/HTTPS/VAPID/SW/超时 | 各错误类型与 `withPushTimeout` | 分类正确、不裸英文 | 单元测试 + e2e 无效公钥用例 |
| 重试 | 首次 push service error → 再次点击订阅成功 | 通过 | e2e `push-subscription.spec.ts`（subscribeCalls=2） |
| 不误报成功 | 订阅失败时保持「启用通知」按钮、显示 `role=alert`；失败不写订阅 | 通过 | e2e 断言、composable catch 不设置 subscribed=true |
| 隐私 | 未输出 VAPID 私钥、订阅 endpoint、token | 通过 | 代码审查与测试记录；未调用真实推送服务 |
| 文档 | 部署排障补充 push service error 与环境变量提示 | 通过 | `docs/guides/deployment.md` §8 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `composables/use-push-subscription.ts` + 设置页通知区块 | 订阅失败时给出区分原因的可操作中文提示，不直接展示裸英文；移动浏览器 Push 服务不可用时提示改用 Chrome/检查网络/系统 Web Push 与外部通道；具备超时与重试 | 原实现 `state.error = error.message`，用户看到 `Registration failed - push service error`；无超时；VAPID 公钥无格式校验；非 HTTPS 无明确判断 | 用户截图；代码对照（原 217-227 行）；mock push service error 在修复前会直接显示英文；修复后 e2e 断言中文提示与重试成功；单元测试 7 文件 / 35 测试通过 | 新增错误分类、VAPID 解析校验、超时封装、HTTPS/capability 提示与 i18n；保留失败可重试 | fixed / verified |

## 4. 关键实测值

- 单元测试：`pnpm exec vitest run tests/unit/push` 通过（7 文件 / 35 测试，含新增 errors / vapid 与 capability 扩展）。
- 浏览器验证：隔离预览 `127.0.0.1:3110` Chromium，Playwright `push-subscription.spec.ts` 4 passed（含 auth.setup + 3 项 push 用例）；首次 mock subscribe 抛出 `Registration failed - push service error` 后页面显示含「浏览器推送服务不可用」「外部通道」的中文提示，不显示裸英文；第二次点击订阅成功并显示「关闭通知」。
- 无效 VAPID 公钥 mock 显示「VAPID 公钥无效或格式错误」与 `VAPID_PUBLIC_KEY` 提示。
- 归因证据：错误字符串来自 `PushManager.subscribe` 回调；`/api/push/public-key` 在调用订阅前已成功返回；`push-worker.js` 独立 scope `/push/` 与既有迁移测试通过；无任何应用侧写入的 VAPID 私钥或订阅 endpoint。
- 质量门：`pnpm check` 全量通过：Vitest 99 文件 / 577 测试、build、smoke、integration 2 文件 / 9 测试；lint / css / md / typecheck / i18n / docs / plan / ai 均通过。

## 5. 未覆盖边界与残余风险

- 未在真实 Android 手机 / 真实 Chrome PWA 上复测；本环境无系统通知服务与 FCM 可达性，不能替代真机确认。失败归因依据错误来源与代码路径，真实原因是手机网络/系统推送服务侧的判断需用户在手机端通过网络切换/Google Play 服务/Chrome 重试确认。
- **视觉边界**：本轮为交互/错误处理验证，未单独采集 320/390/768/1024/1440 视口、light/dark、zh-CN/en-US 长错误文案的截图、计算样式或 a11y 快照；新增错误为既有 `.notify-error`/`.notify-hint` 文本块内换行，未改布局结构，若后续需要视觉级审计应补采该矩阵。
- 未使用真实 VAPID 密钥与真实推送投递；仅在隔离环境使用 mock 订阅与合成 65 字节公钥。真实 `VAPID_PUBLIC_KEY` 仍需服务端环境核对（本次本地 `.env` 未配置）。
- 浏览器若永久不支持 Web Push 或系统级禁用 Google Play 服务，应用无法在客户端修复；已提供外部通道兜底文案，但外部通道的实际投递仍依赖服务端配置与网络。
- 超时常量（订阅 25 秒、接口 15 秒）未在真机慢网络下测量；极端网络下仍可能等待较久，但不会无限 loading。
- 固定中文错误文案暂未按 locale 返回英文（延续 existing composable 的中文错误先例）；后续可改为返回错误 code 由组件按 locale 翻译。
- VAPID 公钥校验覆盖 65 字节与 `0x04` 前缀，未做完整 P-256 曲线点验证；无效点会由浏览器拒绝并归类为 `vapid-invalid`。
- `getPushRegistration` 的 SecurityError 分支、insecureHint UI 渲染与真实接口超时未单独 e2e 覆盖；`unsubscribe` / `getRegistration` 仍未加独立超时。

## 6. 证据路径

- 代码：`shared/push/errors.ts`、`shared/push/vapid.ts`、`shared/push/capability.ts`、`composables/use-push-subscription.ts`、`composables/use-push-capability.ts`、`components/settings-notifications.vue`、`i18n/locales/{zh-CN,en-US}.json`。
- 测试：`tests/unit/push/errors.spec.ts`、`tests/unit/push/vapid.spec.ts`、`tests/unit/push/capability.spec.ts`、`tests/e2e/push-subscription.spec.ts`。
- 文档：`docs/guides/deployment.md` §8。
- 运行证据：隔离服务日志 `/tmp/opencode/push-audit-preview.log`（临时，不纳入版本控制）；Playwright 本地输出；无真实 token/endpoint/私钥记录。原始浏览器脚本未归档到 `artifacts/`，复现步骤见 §2 与 `tests/e2e/push-subscription.spec.ts`。
