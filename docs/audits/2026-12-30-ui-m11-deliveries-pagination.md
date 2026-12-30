# M11 设置页投递记录分页 / 加载更多 UI 审计摘要

> 日期：2026-12-30 │ 范围：`components/settings-notifications.vue` 投递记录分页、加载更多、加载态、空态、错误提示，以及 `i18n/locales/{zh-CN,en-US}.json` 新增 key（`notify.loadingDeliveries` / `notify.loadMore` / `notify.loadDeliveriesFailed`）
> 审计依据：[审计规范 §2](../standards/audit.md)、[.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)、全局 `ui-validator` 与 `web-design-guidelines`
> 证据：`artifacts/ui/m11-settings-deliveries/`（gitignored；`results.json`、`probe2.json`、`reset-reload.json`、`console.txt`、`a11y-snapshot.txt` 与 114 张真实 Chromium 截图；修复前证据在 `before-pre-fix/`）

## 1. 结论

- 结论：**Pass**（0 blocker；1 项剩余 warning 登记 `deferred`，2 项 warning 已在审计期间修复并 `verified`；suggest 已处理或登记 follow-up）。
- audit-depth：`standard`（按项目覆盖层扩展到 320 / 390 / 768 / 1024 / 1440 五档视口与 light / dark、zh-CN / en-US）。
- 审查范围：`/settings` → 通知卡片 → 测试与投递记录分区；只读代码，未修改任何实现文件。
- 覆盖矩阵：2 主题 × 5 视口 × 2 语言 × 5 核心状态 = 100 格，另加加载更多 pending、失败重试 4 组合、键盘焦点 8 格、触摸 390 / 768、SSR 双语言与 i18n key 解析。
- 关键结果：100 / 100 格页面无横向溢出、无文本截断 / 裁切；全部实测文字与按钮对比度 ≥ 4.5:1；console 仅剩合成 500 响应对应的资源错误，无 pageerror；加载更多按钮可聚焦（`Tab` 后 outline 2px）并可点击追加 20→21 条后消失。
- 版本快照：当前实现 `components/settings-notifications.vue` mtime `2026-12-30 19:25:02`，重建 `.output` 于 `19:33:15`。审计期间实现方并发修复了 UI-W02 / UI-W03 / UI-S01，已重建并完整重跑矩阵；修复前证据保留在 `before-pre-fix/`。
- 环境与数据：Playwright headless Chromium、`deviceScaleFactor=1`、`reducedMotion=reduce`；独立临时服务端口 3123，临时 SQLite `/tmp/opencode/ui-m11/audit-e2e.sqlite`，合成账号 + 通过 `POST /api/reminders/test` 生成的 21 条合成投递记录；未读取真实 `.env`、真实库或 secret。

## 2. 覆盖矩阵

| 状态 / 场景 | 主题 | 视口 | 语言 | 结果 | 证据（`artifacts/ui/m11-settings-deliveries/`） |
| --- | --- | --- | --- | --- | --- |
| 空态（0 条） | light / dark | 320 / 390 / 768 / 1024 / 1440 | zh-CN / en-US | 20 / 20 通过；显示本地化空态、无溢出 / 截断 | `{theme}-{width}-{locale}-empty.png`、`results.json` |
| 初始加载中（请求挂起） | light / dark | 五档视口 | zh-CN / en-US | 20 / 20 通过；`role=status` 本地化加载文案 | `*-loading.png`、`probe2.json` |
| 首次加载失败（合成 500） | light / dark | 五档视口 | zh-CN / en-US | 20 / 20 通过；仅显示错误，不再显示空态 | `*-initial-error.png`、`before-pre-fix/*-initial-error.png` |
| 已加载 20 条 +「加载更多」 | light / dark | 五档视口 | zh-CN / en-US | 20 / 20 通过；按钮可见、可聚焦、可点击 | `*-loaded20.png`、`results.json` |
| 点击「加载更多」追加到 21 条 | light / dark | 五档视口 | zh-CN / en-US | 20 / 20 通过；追加去重成功，按钮消失 | `*-after21.png`、`fullpage-*.png` |
| 加载更多请求中 | light | 390 | zh-CN | 通过；按钮 `disabled`、`aria-busy=true`、loading 样式、`cursor: not-allowed` | `probe2.json`、`light-390-zh-CN-loadmore-loading.png` |
| 加载更多失败 → 重试成功 | light / dark | 390 / 1440 | zh-CN / en-US（4 组合） | 4 / 4 通过；失败提示出现，重试成功后提示清除 | `*-loadmore-error*.png`、`results.json#extra`、`before-pre-fix/results.json` |
| 键盘可达性（列表 `Tab` → 按钮） | light / dark | 390 / 1440 | zh-CN / en-US（8 格） | 8 / 8 焦点落在按钮，outline 2px solid；Enter 为原生按钮激活 | `results.json`、`a11y-snapshot.txt` |
| 触摸目标 | light | 390 / 768（`hasTouch`、`pointer: coarse`） | zh-CN | 390: 98×44；768: 90×36（与既有「发送测试提醒」一致） | `probe2.json#touch` |
| SSR 原始 HTML（已有 21 条记录） | — | — | zh-CN / en-US | SSR 仍输出空态、无 loading、0 条投递 DOM（见 UI-W01） | `probe2.json#ssrAfterSeed`、`results.json#ssr` |
| 重置刷新（发送测试触发重载） | light | 390 | zh-CN | 重载期间列表保留、加载更多按钮仍可点击但被 guard 忽略（见 UI-S02） | `reset-reload.json` |
| i18n key 完整性与解析 | — | — | zh-CN / en-US | 两语言 724 key 对齐；3 个新 key 浏览器内解析正确 | `results.json#i18n` |

## 3. Findings

> 状态：`open` / `fixed` / `verified` / `deferred`。`verified` 附修复前后证据或全矩阵证据。

| ID | 级别 | 域 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UI-W01 | warning | E / V | `components/settings-notifications.vue:294`、`:215-224` | 服务端已有投递记录时，SSR / hydration 首帧显示加载态而非空态 | `deliveriesLoading` 初值 `false`，SSR 分支落到 `v-else-if="!deliveriesError"` 空态；已有 21 条记录时 SSR HTML 含「暂无投递记录。」、0 个 `.notify-delivery`、无 loading 标记；慢 JS 下会出现假空态闪现 | `probe2.json#ssrAfterSeed`、`results.json#ssr`（zh/en：`containsEmpty=true`、`containsLoading=false`） | 初值设为加载中，或改用 `useAsyncData` / `pending` 在 SSR 即渲染 loading；复查 SSR HTML 与慢速 JS 首屏 | deferred（原因：瞬态首帧提示，hydration + 请求完成后自愈，无数据风险；载体：M11 后续修复提交；复查条件：SSR HTML 不再含空态且包含 loading） |
| UI-W02 | warning | E / C | `components/settings-notifications.vue:222`、`:397-401` | 首次加载失败时只显示错误，不叠加空态 | 修复前失败同时显示「暂无投递记录。」与红色错误；修复后空态增加 `!deliveriesError` 条件，20 / 20 格仅显示错误 | before：`before-pre-fix/light-390-zh-CN-initial-error.png`、`before-pre-fix/results.json`；after：`light-390-zh-CN-initial-error.png`、`results.json`（`initial-error` 20 格 `hints=[null]`） | 保持当前条件分支；如后续新增状态再补断言 | verified |
| UI-W03 | warning | E / C | `components/settings-notifications.vue:373-406` | 加载更多失败后重试成功，旧错误提示应清除 | 修复前 `loadDeliveries(false)` 不清 `deliveriesError`，重试成功 21 条后错误仍停留；修复后函数入口统一清错，4 / 4 组合重试成功 `errorText=null` | before：`before-pre-fix/results.json#extra`（`afterRetry.errorVisible=true`）、`before-pre-fix/*-loadmore-error-then-success.png`；after：`results.json#extra`（`errorVisible=false`）、`*-loadmore-error-then-success.png` | 保持入口清错；失败重试路径已有测试数据 | verified |
| UI-S01 | suggest | C | `components/settings-notifications.vue:196` | 混合来源列表 key 稳定且不与去重键口径冲突 | 修复前 `:key="delivery.id"`；修复后 `` :key="`${delivery.source}:${delivery.id}`" ``，与去重键一致 | `git diff components/settings-notifications.vue` | 无需进一步修改 | verified |
| UI-S02 | suggest | E / A | `components/settings-notifications.vue:232-236`、`:373-379`、`:408-413` | 重置刷新（如发送测试后重载列表）时给出加载反馈，或禁用「加载更多」 | `deliveriesLoading=true` 时列表仍显示旧 20 条，按钮未禁用 / 无 loading，点击被 `loadMoreDeliveries` guard 静默忽略；分区无该次重载的 loading 文案 | `reset-reload.json`（`moreExists=true`、`moreDisabled=false`、`moreLoading=false`） | 将按钮 `:disabled` / `:loading` 同时绑定 `deliveriesLoading`，或在列表上提供重载提示 | deferred（原因：瞬态且发生在发送测试后的自动刷新，功能自愈；载体：M11 后续修复提交；复查条件：重载期间按钮不可误点且有可感知反馈） |
| UI-S04 | suggest | R | `components/settings-notifications.vue:232-239`（继承 `CaomeiButton` md） | 触摸语境主操作 ≥ 44×44 | 390 触摸下按钮 98×44；768 触摸下 90×36（既有「发送测试提醒」同为 36，来自 `caomei-ui` 按钮断点） | `probe2.json#touch` | 若项目将 768 平板视为触摸主操作，向 `caomei-ui` 统一反馈 md 按钮触摸密度 | deferred（原因：既有组件库基线行为、非本轮自定义样式引入，且 ≥24 最低目标；载体：`caomei-ui` 触摸密度议题 / 后续回归；复查条件：确认 768 触摸密度策略） |

## 4. 关键实测值与验证证据

- 100 格：`documentElement.scrollWidth === clientWidth` 全部成立，横向溢出 0；标题 / 空态 / 加载态 / 错误 / 按钮 / 列表项截断与纵向裁切均为 0。
- 按钮：zh-CN 320 / 390 为 98×44px（font 16px），768 / 1024 / 1440 为 90×36px（font 14px）；en-US 为 118.92×44px / 108.31×36px；`padding: 0 16px`，无省略号。加载中 `disabled=true`、`aria-busy=true`、`cursor: not-allowed`、opacity≈0.60。
- 焦点：`Tab` 从 `.notify-delivery-list` 到「加载更多」8 / 8 命中；outline 2px solid（light `rgb(193,18,31)`、dark `rgb(239,122,122)`）。
- 对比度：空态 / 元信息 light 5.08、dark 7.67；错误 light 4.83、dark 7.11；投递标题 light 17.4、dark 18.04；按钮文字 light 6.22、dark 6.53。
- 排版：空态 / 错误实际计算 14px / 21px（`.notify-block p` 覆盖 `.notify-hint` 13px）；列表标题 14px，元信息 / 时间 12px；列表 `max-height: 360px; overflow-y: auto; scrollbar-width: thin`，20 条 scrollHeight 1709px。
- 分页：API page=1&limit=20 返回 20 条、page=2 返回 1 条、total=21、hasMore=false；页面 20 条 + 按钮 → 点击 21 条 + 按钮移除（20 / 20 格）。
- 错误重试：4 组合失败时保留 20 条并显示 alert，重试成功 21 条、alert 消失（修复后）。
- a11y 快照：loading 为 `status: 正在加载投递记录…`；错误为 `alert`；列表 `list "测试与投递记录"`；按钮可访问名 `button "加载更多"` / `Load more`。
- console：仅合成 500 导致的 `Failed to load resource... 500`，无 `pageerror` 或其他运行时错误。
- i18n：zh-CN / en-US 各 724 key 且差集为空；`notify.loadingDeliveries` / `loadMore` / `loadDeliveriesFailed` 在浏览器内解析为预期文案；zh / en 截图均有覆盖。

## 5. 证据路径

- 原始数据：`artifacts/ui/m11-settings-deliveries/results.json`（100 格全量 probe）、`probe2.json`（SSR / a11y / pending / touch）、`reset-reload.json`、`console.txt`、`a11y-snapshot.txt`。
- 截图：`artifacts/ui/m11-settings-deliveries/{theme}-{320|390|768|1024|1440}-{zh-CN|en-US}-{empty|loading|initial-error|loaded20|after21}.png` 共 100 张；另含 `light-390-zh-CN-loadmore-loading.png`、`light-390-zh-CN-loading-a11y.png`、4 张 `fullpage-*-after21.png`、4 组 `*-loadmore-error*.png`。
- 修复前证据：`artifacts/ui/m11-settings-deliveries/before-pre-fix/`（旧 `results.json` / `probe2.json` / `console.txt` / `a11y-snapshot.txt` 与初始错误、加载更多失败重试截图）。
- 复现脚本（临时、gitignored）：`.tmp/ui-m11/{audit,probe2,shots,reset-reload}.mjs`；临时服务日志 `/tmp/opencode/ui-m11/server.log`、构建日志 `/tmp/opencode/ui-m11/build.log`。

## 6. 未覆盖边界与残余风险

- 仅 Chromium headless；未覆盖 Firefox / WebKit、真机 iOS / Android 安全区与软键盘、真机触屏手势。
- 未覆盖 1920 宽屏、200% 页面缩放与屏幕阅读器实际朗读（仅 ARIA 快照与 `role=status`/`alert` 语义检查）；RTL 不在当前 i18n 支持范围。
- `notify.loadDeliveriesFailed` 仅在浏览器内验证 key 解析，未在视觉层渲染：合成失败响应返回服务端 message，`apiErrorMessage` 优先展示该 message（既有全局约定）；本地化 fallback 触发路径未实测。
- 修复前与修复后实现由并发会话更新，审计以当前源码重建产物为准；未审查本轮之外的后端分页实现或全站设置页历史问题。
- 既有问题（非本轮引入，登记为残余风险）：测试投递的 `title` 由 `server/services/reminders/test.ts:94` 固定为中文「测试提醒」，en-US 下显示为 `Test · 测试提醒`，未在本次 diff 处理。
- 未新增组件库候选：768 触摸 36px 属于既有 `caomei-ui` 按钮 md 断点行为，先按 UI-S04 观察，未达上游候选门槛。
- `web-design-guidelines` 远程 `command.md` 拉取失败（环境网络不可用），本轮按项目覆盖与 `ui-validator` 十域判据执行；未据此放宽任何阈值。
