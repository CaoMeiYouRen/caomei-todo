# 个人中心反馈 UI 摘要

> 日期：2026-12-16 │ 范围：侧栏个人中心入口、`/profile` 标签与邮箱排布、头像上传上限配置
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**（本轮 diff 范围无 blocker / warning；预留 1 条既有问题的 deferred 记录，见 F5）。
- audit-depth：`deep`。覆盖侧栏 + 个人中心 + 头像上传上限；本轮轮次：第 1 轮。
- 视觉基线：`pnpm test:visual` 5/5 通过；更新受影响的 24 张基线（侧栏可见的桌面整页 + 个人中心 4 张）。
- 定向 E2E：`tests/e2e/profile.spec.ts` 在 Chromium / Firefox / mobile-chromium 通过（WebKit 按既有设置页口径跳过）。
- 静态检查：`pnpm lint:check`、`pnpm lint:css:check`、`pnpm typecheck`、定向 Vitest、`i18n:check`、`api:errors:check`、`docs:links:check` 通过。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`deep`。改动了布局（侧栏）、排版（标签字重 / 邮箱对齐）、i18n（新增导航文案）与响应式（抽屉），按全矩阵采集证据。
- 矩阵：`profile` × light/dark × 320/360/390/768/1024/1440/1920 × zh-CN/en-US（28 格）；另测 720px 宽 200% 缩放等效视口、390 抽屉亮暗、1440 设置页侧栏激活态。
- 未覆盖边界：iOS / Android 真机、WebKit 真机、RTL 语言（项目未开放）；theme `auto` 跟随系统仅验证无报错分支。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 个人中心全矩阵 | light / dark × 320–1920 × zh-CN / en-US | `artifacts/ui-review/2026-12-16/screenshots/profile-*.png` |
| 桌面侧栏入口 | 1440 light zh-CN，顺序 / 激活态 / 44px 目标 | `matrix-results.json`；`screenshots/profile-sidebar-1440-light-zh-CN.png` |
| 设置页侧栏激活态 | 1440 light zh-CN；个人中心不串高亮 | `screenshots/settings-sidebar-1440-light-zh-CN.png` |
| 移动抽屉入口 | 390 light / dark zh-CN；顺序、点击跳转、关闭抽屉 | `screenshots/drawer-*-390-zh-CN.png`；E2E `profile.spec.ts` |
| 头像上限配置 | 服务端 env、配置接口、前端提示、e2e 上传 | `tests/unit/profile/avatars.spec.ts`、`tests/shared/validation/env.test.ts`、`profile.spec.ts` |
| 标签排版与邮箱对齐 | 28 格计算样式与几何位置 | `matrix-results.json`（`labelWeight=500`、`inputWeight=400`、`emailLeftDelta=0`） |
| 横向溢出 / 缩放 | 28 格 + 720px 等效 200% | `matrix-results.json`（`maxOverflow=0`、`zoomOverflow=0`） |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `layouts/default.vue` 侧栏 / Drawer 底部 | 设置上方有独立「个人中心」入口，桌面与移动抽屉一致 | 修复前仅「设置」，进入个人中心需绕行设置页 | `before/page-profile-1440x900-light.png`；`screenshots/profile-sidebar-1440-light-zh-CN.png`；`a11y-profile-1440-light-zh-CN.txt` | 在 sidebar-footer / drawer-footer 增加 `/profile` 链接，激活态与设置分开 | fixed / verified |
| F2 | `pages/profile.vue` 邮箱块 | 邮箱值与标签左对齐，标签样式与其他字段一致 | 修复前 `justify-content: space-between` 把邮箱值推到右侧，dt 为 muted 常规字重，与字段标签不一致 | `before/page-profile-1440x900-light.png` vs `screenshots/profile-light-1440-zh-CN.png`；`matrix-results.json`（`emailLeftDelta=0`） | `profile-meta` 改纵向左对齐；`dt` 改正文色 + 500 字重，与字段标签统一 | fixed / verified |
| F3 | `pages/profile.vue` 表单标签 | 标签不再 600 粗体，输入值保持常规字重 | 修复前 `.profile-field` 600 字重，且输入框继承为粗体 | `before/page-profile-1440x900-light.png` vs 28 格 `matrix-results.json`（500 / 400） | 字重移到字段 `span` 并降为 500，label 本身不再加粗 | fixed / verified |
| F4 | 头像上传上限与提示 | 上限可配置且默认不再只有 2MB；前端提示 / 预校验与服务端一致 | 修复前 `MAX_AVATAR_SIZE = 2MB` 写死，提示与 API 错误文案固定 2MB | `tests/unit/profile/avatars.spec.ts`；`tests/shared/validation/env.test.ts`；`profile.spec.ts`；`matrix-results.json`（提示 5MB） | 新增 `AVATAR_MAX_SIZE_MB`（默认 5，范围 1–20）与 `/api/profile/avatar-config`，前端按接口值展示与限制 | fixed / verified |
| F5 | `/settings` 整页加载 + 非 auto 主题 | 无控制台 hydration error | localStorage 主题在 hydration 前改变 `theme-mode`，SSR 与客户端选项文案不一致，控制台报 `Hydration completed but contains mismatches.`；`auto` 主题无报错 | `artifacts/ui-review/2026-12-16/matrix-results.json` 中 `settingsThemeErrors` / `autoThemeSettingsNewErrors` | 与本次侧栏改动无关；登记 [Backlog B41](../plan/backlog.md)，后续单独处理主题初始化时序 | deferred（载体 B41） |

## 4. 关键实测值

- 标签 / 输入字重：字段标签 500、输入值 400、邮箱 dt 500；28 格一致。
- 邮箱对齐：dt 与 dd 左边界差 `0px`；320–1920 全视口无横向溢出（`overflow=0`），720px 等效 200% 缩放 `zoomOverflow=0`。
- 侧栏入口：桌面与抽屉顺序均为 `个人中心` → `设置`；链接高度 44px；`/profile` 仅个人中心高亮，`/settings` 仅设置高亮。
- 头像配置：`/api/profile/avatar-config` 返回 `{ maxSizeBytes: 5242880, maxSizeMb: 5 }`；`AVATAR_MAX_SIZE_MB` 非法值启动期被 env schema 拒绝，服务函数回退默认 5MB；上传前要求 Content-Length（缺失 411，超限 400），安全摘要见 [头像上限安全审计](./2026-12-16-security-avatar-config.md)。
- 文案：`支持 JPEG / PNG / WebP，最大 5MB。` / `JPEG / PNG / WebP, up to 5MB.`；API 错误按实际上限生成并映射 `avatar_too_large` 英文模板。
- 控制台：个人中心 28 格、抽屉、200% 缩放均无 error；设置页仅 F5 的既有主题 hydration warning。

## 5. 未覆盖边界与残余风险

- 未覆盖 iOS / Android / WebKit 真机与 200% 浏览器缩放真机；本轮用 720px 等效宽度与 Chromium 矩阵替代。
- 头像上限由环境变量配置，部署时需重启生效；Nginx / Caddy 的 `client_max_body_size` 仍需 ≥25MB（已同步部署指南）。
- F5 为既有设置页主题 hydration 问题，已登记 Backlog B41，不在本轮修复。
- 头像压缩 / 裁剪未在本轮引入；5MB 只是放宽原始上传上限，上传后仍由浏览器按原图展示。

## 6. 证据路径

- UI 矩阵截图与结果：`artifacts/ui-review/2026-12-16/screenshots/`、`artifacts/ui-review/2026-12-16/matrix-results.json`
- a11y 快照：`artifacts/ui-review/2026-12-16/a11y-profile-1440-light-zh-CN.txt`、`a11y-sidebar-1440.txt`
- Before 基线：`artifacts/ui-review/2026-12-16/before/`
- 视觉基线：`tests/visual/__screenshots__/page-profile-*.png` 及受侧栏影响的桌面整页基线
- 定向 E2E：`tests/e2e/profile.spec.ts`
- 单元测试：`tests/unit/profile/avatars.spec.ts`、`tests/shared/validation/env.test.ts`、`tests/unit/api-errors/api-errors.spec.ts`
