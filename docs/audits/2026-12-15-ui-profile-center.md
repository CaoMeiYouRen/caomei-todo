# 个人中心 UI 摘要

> 日期：2026-12-15 │ 范围：`/profile` 个人中心、设置页账户摘要、头像上传 / 移除、密码表单
> 审计依据：[审计规范 §2](../standards/audit.md)；UI 审计方法见 [.ai/overrides/skills/ui-validator.md](../../.ai/overrides/skills/ui-validator.md)。

## 1. 结论

- 结论：**Pass**。
- 视觉基线：`pnpm test:visual` 5/5 通过；新增 `/profile` 390 / 1440 亮暗共 4 张基线，更新设置页 4 张基线。
- 定向 E2E：`tests/e2e/profile.spec.ts` 在 Chromium / Firefox / mobile-chromium 通过（WebKit 按既有设置页口径跳过）。
- 静态检查：`pnpm lint:check`、`pnpm typecheck`、`pnpm lint:css:check`、`pnpm lint:md:check`、`pnpm i18n:check` 通过。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`。本轮覆盖个人中心与设置账户区的两档视口、亮暗主题、中英文文案与关键交互，不做全站 `deep` 排版审计。

| 场景 | 覆盖 | 证据 |
| --- | --- | --- |
| 个人中心桌面 | 1440×900 / light / dark | `tests/visual/__screenshots__/page-profile-1440x900-{light,dark}.png` |
| 个人中心移动 | 390×844 / light / dark | `tests/visual/__screenshots__/page-profile-390x844-{light,dark}.png` |
| 设置页账户摘要 | 390×844、1440×900 / light / dark | `tests/visual/__screenshots__/page-settings-*` |
| 头像上传 / 移除 | Chromium / Firefox / mobile-chromium | `tests/e2e/profile.spec.ts` |
| 名称修改与刷新持久化 | Chromium / Firefox / mobile-chromium | `tests/e2e/profile.spec.ts` |
| 密码表单一致性校验 | Chromium / Firefox / mobile-chromium | `tests/e2e/profile.spec.ts` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `pages/profile.vue` 密码输入 | 可访问名为「当前密码 / 新密码 / 确认新密码」 | 修复前 `label` 包裹显示密码按钮与强度状态，可访问名拼接为「新密码 显示密码 请输入密码」 | 修复前 E2E error context；修复后 `tests/e2e/profile.spec.ts` 通过 | 给 `CaomeiPassword` 传 `label` 覆盖可访问名 | fixed / verified |
| F2 | `pages/settings.vue` 账户区 | 账户信息与个人中心入口清晰 | 修复前仅邮箱 / 名称 / 退出；现为头像 + 名称 + 邮箱 + 个人中心 / 退出 | 设置页 390 / 1440 截图 | 无需修复 | verified |
| F3 | `tests/e2e/profile.spec.ts` 头像夹具 | 上传后头像图片可渲染 | 首次使用截断 PNG，浏览器拒绝解码导致 `<img>` 隐藏 | Playwright trace 中 `GET /api/users/:id/avatar` 200、16B PNG | 换为有效 1×1 PNG 夹具 | fixed / verified |
| F4 | 390 宽度个人中心 | 固定 Tabbar 不遮挡可滚动内容 | fullPage 截图中固定 Tabbar 出现在页面中部，属固定元素渲染特性；页面底部已留 88px + 安全区 | `page-profile-390x844-*.png` | 无需修复 | verified |

## 4. 关键实测值

- 头像上传接口：JPEG / PNG / WebP，服务端按文件头嗅探，2MB 上限，JPEG 元数据剥离。
- 头像读取接口：`GET /api/users/<id>/avatar` 成功返回 `image/png`，`X-Content-Type-Options: nosniff`。
- 设置页与个人中心：390 / 1440 两档视口无横向滚动；密码输入与按钮在移动端保留 44px 触控高度。
- 隐私：头像读取需要登录会话；未登录请求由全局守卫 / `requireUser` 拒绝。

## 5. 未覆盖边界与残余风险

- 未覆盖 320px、200% 缩放与 WebKit 真机；沿用管理页现有 390 / 1440 基线口径。
- 邮箱验证、修改邮箱与找回密码因当前实例无邮件服务未实现，页面只显示状态与说明；已登记 ADR-037。
- 头像文件目前落在 `ATTACHMENTS_DIR/avatars`，随附件备份；多设备缓存刷新依赖 `user.image` 的版本参数。

## 6. 证据路径

- 视觉基线：`tests/visual/__screenshots__/page-profile-*.png`、`page-settings-*.png`
- 定向 E2E：`tests/e2e/profile.spec.ts`
- 单元测试：`tests/unit/profile/avatars.spec.ts`、`tests/shared/validation/profile.test.ts`
- 原始 trace / 测试产物：`test-results/`（本地，不入库）
