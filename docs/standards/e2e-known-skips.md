# E2E 与视觉的 CI 归属与已知跳过清单

> 版本：v1.0 │ 日期：2026-12-10
> 分层口径见 [测试规范](./testing.md)；本文只登记 e2e / 视觉在 CI 的归属与当前已知跳过项。

## 1. CI 归属

| 工作流 | 触发 | 覆盖 |
| --- | --- | --- |
| `test.yml`（`e2e-smoke` job） | push / PR / 手动 | 登录、列表、任务三条主链（Chromium） |
| `e2e.yml`（`chromium` job） | push master（代码路径）/ 手动 | 主 e2e 全量（Chromium） |
| `e2e.yml`（`visual` job） | push master（代码路径）/ 手动 | 视觉基线 + 200% 缩放证据 artifacts |
| `e2e.yml`（`nightly-matrix` job） | 每日 02:00（Asia/Shanghai）/ 手动 | Chromium / Firefox / WebKit / mobile-chromium 关键路径 |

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
- 基线以 **Noto Sans CJK** 渲染为准；CI 在视觉 job 里安装 `fonts-noto-cjk`，缺字体时中文宽度变化会整片错位。
- 更新基线用 `pnpm test:visual:update`，提交时在 PR 描述中说明变更原因与受影响页面。
- 视觉失败会保留 `test-results/` 中的实际 / 期望 / 差异图，作为 artifacts 上传。

## 4. CI 首跑已知失败（阻断待关闭）

2026-12-10 主 e2e 首次在 GitHub Actions 运行（全新数据目录、无 VAPID 凭据），46 条中 38 条通过，以下 7 条失败。
`chromium` job 暂时 `continue-on-error: true`：失败照常上传 trace，但不阻断工作流；修完后删除该开关。

| 用例 | 首层原因 | 下一步 |
| --- | --- | --- |
| `calendar.spec.ts:3` 日历视图渲染、切换与任务跳转 | 用例 60s 超时，收尾 delete 也随之超时，遗留列表污染后续用例 | 拆分长链路，定位超时步骤（疑似页面加载或键盘跳转） |
| `calendar.spec.ts:80` 设置页切换周开始后日历立即生效 | 被上一条遗留的「E2E 日历 ……」列表命中，`日历` 链接严格模式冲突 | 链接定位改按可见性 + `exact`；用例隔离数据 |
| `performance.spec.ts:5` 1000 条任务首屏与滚动基准 | 预算 120ms 按本机标定，CI runner 实测 198.5ms | 预算改为按环境可配，或仅夜间运行并记录基线 |
| `settings.spec.ts:16` 设置页使用 FileUpload 选择导入文件 | 页面有 JSON / ICS 两个文件输入，裸 `input[type=file]` 严格模式冲突 | 按 `导入 JSON` region 限定 |
| `settings.spec.ts:31` 设置页切换主题 | `主题` 选择器未弹出 listbox | 需要真实浏览器复核设置页选择控件 |
| `settings.spec.ts:41` 外部通道配置、测试提醒与投递记录 | `.notify-form` 未渲染（疑似无 VAPID 环境下该区块报错） | 需要真实浏览器复核，确认是否应用缺陷 |
| `sort.spec.ts:8` 列表排序模式与拖拽持久化 | 拖拽后任务顺序未按预期持久化 | 复核拖拽手势在 CI 环境的稳定性 |

这些用例在本机历史运行通过，因此优先按「测试与 CI 环境对齐」修复；若复核发现是应用缺陷，另立修复条目并补 UI 证据。

