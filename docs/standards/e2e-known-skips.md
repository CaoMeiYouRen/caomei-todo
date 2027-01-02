# E2E 与视觉的 CI 归属与已知跳过清单

> 版本：v1.4 │ 日期：2026-12-29
> 分层口径见 [测试规范](./testing.md)；本文只登记 e2e / 视觉在 CI 的归属与当前已知跳过项。

## 1. CI 归属

| 工作流 | 触发 | 覆盖 |
| --- | --- | --- |
| `test.yml`（`e2e-smoke` job） | push / PR / 手动 | 登录、列表、任务三条主链（Chromium） |
| `e2e.yml`（`chromium` job） | push master（代码路径）/ 手动 | 主 e2e 全量（Chromium） |
| `e2e.yml`（`visual` job） | push master（代码路径）/ 手动 | 视觉基线 + 200% 缩放证据 artifacts |
| `e2e.yml`（`nightly-matrix` job） | 每日 02:00（Asia/Shanghai）/ 手动 | Chromium / Firefox / WebKit / mobile-chromium 关键路径 |
| `regression-weekly.yml`（`e2e-full` / `visual` job） | 周五 20:00（Asia/Shanghai）/ 手动 | 完整 e2e 与视觉基线（Chromium，含 CJK 字体） |

关键路径清单在 `e2e.yml` 的 `E2E_NIGHTLY_SPECS` 中维护：登录、列表、任务、快速添加、重复、提醒、离线、日历、移动壳、a11y。

## 2. 已知跳过清单

跳过一律写在用例内部并给出原因；本表用于复查，不新增全局跳过。

| 用例 | 跳过条件 | 原因 | 复查条件 |
| --- | --- | --- | --- |
| `tests/e2e/batch-trash.spec.ts` | 非 Chromium | 批量选择依赖 Chromium 的指针事件语义 | 多浏览器覆盖真实需求时重评 |
| `tests/e2e/layout.spec.ts` | 非 Chromium | 320–1440 无溢出断言以 Chromium 为基准 | 引入跨浏览器布局预算时重评 |
| `tests/e2e/offline.spec.ts` | 非 Chromium | 离线模拟（`context.setOffline`）在 WebKit headless 下不稳定 | WebKit 稳定后纳入夜间 |
| `tests/e2e/performance.spec.ts` | 非 Chromium | 性能基准口径只在 Chromium 有意义 | 保持 |
| `tests/e2e/pwa.spec.ts` | 非 Chromium | 安装性检查依赖 CDP | 保持 |
| `tests/e2e/push-emulation.spec.ts` | `E2E_WEB_PUSH != 1` 或非 mobile-chromium | 需要 VAPID 与服务端支持 | 真实推送通道接入后重评 |
| `tests/e2e/settings.spec.ts` | WebKit | headless WebKit 长表单交互不稳定；其余三项目已覆盖 | WebKit 版本升级后重评 |
| `tests/e2e/sort.spec.ts` / `tags.spec.ts` / `task-preferences.spec.ts` | 非 Chromium（个别用例） | 拖拽与本地偏好写入在移动端语义不同 | 移动端交互补齐时重评 |

## 3. 视觉基线变更

- 基线文件在 `tests/visual/__screenshots__/`，必须有显式提交才能更新；CI 只比对，不自动写入。
- 基线以 **Noto Sans CJK** 渲染为准；CI 在 `e2e.yml` 与 `regression-weekly.yml` 的 e2e / 视觉 job 里安装 `fonts-noto-cjk`，缺字体时中文宽度变化会整片错位。
- 更新基线用 `pnpm test:visual:update`，提交时在 PR 描述中说明变更原因与受影响页面。
- 视觉失败会保留 `test-results/` 中的实际 / 期望 / 差异图，作为 artifacts 上传。

## 4. CI 首跑问题与修复（2026-12-10 已闭环）

主 e2e 首次在 GitHub Actions 运行时 46 条中 7 条失败；全部按「测试与当前 UI / 默认偏好对齐」修复，本地全量复跑 45 passed / 1 skipped。

| 用例 | 原因 | 修复 |
| --- | --- | --- |
| `calendar.spec.ts:3` | 用例超时后收尾 delete 一并超时，遗留列表污染后续用例 | 修复定位与数据清理顺序后单独复跑 1.4s 通过 |
| `calendar.spec.ts:80` | 「日历」链接同时命中遗留列表名 | 定位改为 `exact: true` |
| `performance.spec.ts:5` | p95 预算按本机标定，共享 runner 实测 198.5ms | 预算改为 `E2E_PERF_P95_BUDGET_MS`（本机 120ms，CI 300ms） |
| `settings.spec.ts:16` | 页面有 JSON / ICS 两个文件输入 | 按 `导入 JSON` region 限定 |
| `settings.spec.ts:31` | 主题选项文案为「浅色 / 深色」 | 更新选项名 |
| `settings.spec.ts:41` | 通道选择标签为「类型」、按钮为「添加通道」 | 按当前 UI 重写交互；`类型` 与 `接收类型` 用 exact 区分 |
| `sort.spec.ts:8` | 「顶部添加」默认开启，新任务插到最前 | 用例显式关闭 `addToTop` 并按追加顺序断言 |

新增 e2e 用例时请沿用这些写法：按 region / 精确名称定位，避免依赖默认偏好。

## 5. SSR hydration 与交互时机

- `page.goto()` 返回时 DOM 已可查询，但 Vue 事件监听要等 hydration 完成才挂载；此时点击 / 回车会被静默丢弃，表现为「元素可见但不响应」。
- `tests/e2e/hydration.ts` 的 `waitForHydration(page)` 通过 `window.useNuxtApp().isHydrating === false` 等待就绪；`gotoHydrated(page, url)` 封装 `goto` + hydration 等待，默认用于满足判据的导航。
- **迁移判据（三条同时满足才用 `gotoHydrated`）**：
  1. 完整文档加载（或整页刷新）后才会进行首次交互；
  2. 首个动作依赖客户端事件监听 / `onMounted` 状态（例如点击、回车、快捷键、下拉、日历切换）；
  3. 没有同步屏障（`waitForLoadState('networkidle')`、已有可见元素阻塞断言等）保证监听已挂载。
- **当前迁移清单（K2.2 + 2026-12-29 追加迁移）**：
  - `tests/e2e/tasks.spec.ts`：列表页加载后立即在“快捷添加任务标题”输入并回车；移动分支仅做可见断言，保留普通 `goto`。
  - `tests/e2e/quick-add.spec.ts`：列表页首次输入 / 高亮退格、刷新后输入；刷新分支保留显式 `waitForHydration`。
  - `tests/e2e/calendar.spec.ts`：日历事件点击 / 键盘跳转、首次切月视图；偏好测试的首次交互在 `reload()` 后，保留普通 `goto` + reload 后 `waitForHydration`。
  - `tests/e2e/recurrence.spec.ts`：列表页加载后立即打开任务详情。
  - `tests/e2e/a11y.spec.ts`：列表页加载后立即键盘新建 / 完成任务。
  - `tests/e2e/tags.spec.ts`：列表页加载后立即点击任务打开详情（2026-12-26 CI 失败复现场景）。
  - `tests/e2e/batch-trash.spec.ts`：列表页加载后立即点击“选择”进入批量模式（两段导航）。
  - `tests/e2e/mobile-shell.spec.ts`：列表页加载后点击完成任务。
  - `tests/e2e/preferences.spec.ts`：设置页首次切换开关、未登录跳转登录页、列表页首次输入与顶部添加，以及 `reload()` 后首次输入前的 `waitForHydration`。
  - `tests/e2e/settings.spec.ts`：设置页首次切换主题、清空通道后配置表单。
  - `tests/e2e/push-emulation.spec.ts`：登录页首次输入、设置页首次点击启用通知。
  - `tests/e2e/profile.spec.ts`：清理分支重新打开个人中心后恢复名称 / 头像，以及 `reload()` 后文件上传前的 `waitForHydration`。
  - `tests/e2e/reminders.spec.ts`：详情页首次交互与配置通道后 `reload()` 的 hydration 等待。
  - `tests/e2e/sort.spec.ts`：列表页首次点击排序下拉。
  - `tests/e2e/smart-lists.spec.ts`：智能清单展开已完成分组与搜索入口点击。
  - `tests/e2e/ai-review.spec.ts`：AI 验收页视口循环与驳回交互。
  - `tests/e2e/sync-recovery.spec.ts`：SSE 断线回退轮询场景首次加载。
  - `tests/e2e/task-create-return.spec.ts`：深链详情返回前导航与 `reload()` 后显式 `waitForHydration`。
  - `tests/e2e/task-detail-add-inputs.spec.ts`：移动端详情输入首次按键。
  - `tests/e2e/task-preferences.spec.ts`：独立详情页直载 `gotoHydrated` 与批量选择 `reload()` 后的 `waitForHydration`（详情直删分支保留 `expect.poll` 重试点击）。
  - `tests/e2e/login.spec.ts` 保留普通 `goto` + `waitForLoadState('networkidle')` 同步屏障，不纳入迁移。
  - 保留裸 `goto` 的其余场景：仅做只读断言 / 布局计算 / Service Worker 等待、已有 `waitForLoadState('networkidle')` / `waitForHydration` / 客户端状态（如 SSE）屏障，或 `hydration-helper.spec.ts` 的裸 `goto` 负例。迁移位置可用 `grep -rn "gotoHydrated(\|waitForHydration(" tests/e2e --include='*.spec.ts'` 复算。
- **可复现断言**：`tests/e2e/hydration-helper.spec.ts` 延迟 `**/_nuxt/**` 资源制造「SSR DOM 可见但 hydration 未完成」窗口——裸 `goto` 同条件下在列表页快速添加不创建任务、点击任务不打开详情（失败），`gotoHydrated` 等待 `isHydrating === false` 后输入回车 / 点击详情成功（通过）。定向运行：
  ```bash
  pnpm exec playwright test tests/e2e/hydration-helper.spec.ts tests/e2e/tags.spec.ts tests/e2e/batch-trash.spec.ts tests/e2e/mobile-shell.spec.ts tests/e2e/preferences.spec.ts tests/e2e/settings.spec.ts tests/e2e/profile.spec.ts tests/e2e/reminders.spec.ts tests/e2e/sort.spec.ts tests/e2e/smart-lists.spec.ts tests/e2e/ai-review.spec.ts tests/e2e/sync-recovery.spec.ts tests/e2e/task-create-return.spec.ts tests/e2e/task-detail-add-inputs.spec.ts tests/e2e/task-preferences.spec.ts tests/e2e/quick-add.spec.ts tests/e2e/calendar.spec.ts tests/e2e/recurrence.spec.ts tests/e2e/a11y.spec.ts tests/e2e/tasks.spec.ts --config playwright.e2e.config.ts --project=chromium
  ```
- 该信号覆盖根与布局两层 Suspense 解析后的初始子树；`ClientOnly` 内容晚一个 tick，依赖其交互时需另等元素就绪（当前项目未使用 `ClientOnly`）。
- 典型症状：`waitForURL` 超时且 trace 显示页面仍停在原路由，或点击后详情面板不出现；先在导航后补 hydration 等待，再怀疑业务逻辑。
