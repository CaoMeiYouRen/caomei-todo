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
