# M0 脚手架归档

> 阶段：M0 │ 状态：已归档 │ 日期：2026-12-06
> 验收：[M0 验收记录](../../audits/2026-12-06-m0-acceptance.md)

## 范围与结果

| 主线 | 结果 | 主要提交 |
| --- | --- | --- |
| M0.1 依赖与 Nuxt 基线 | 已闭环 | `76145c6` / `d4898fa` / `b2f4c32` |
| M0.2 数据层与健康检查 | 已闭环 | `544e36e` / `686652d` |
| M0.3 本地账号与会话 | 已闭环；后切换为 better-auth | `27b6a4f` / `22ba74a` / `03a565e` / `b05a4ab` |
| M0.4 基础布局与视觉基线 | 已闭环 | `373b9af` / `068a69f` / `cd33d6c` |
| M0.5 PWA / Docker / 验收 | PWA / Docker / 备份完成；真机与远端 CI 遗留 | `b133e6a` / `17f94f8` / `5fcd922` |

## 关键产物

- Nuxt 4 项目骨架、caomei-ui 1.6.0、Pinia、Zod、TypeORM / better-sqlite3、PWA。
- better-auth 邮箱密码登录 / 注册 / 会话；首用户 CLI；注册开关。
- Dockerfile / Compose + `/api/health` + `/data` 数据卷。
- Playwright 视觉基线 48 张、多浏览器登录 e2e、PWA offline 测试、SQLite `VACUUM INTO` 备份。
- 桌面侧栏 / 移动 NavBar + Tabbar + Drawer + ActionSheet 壳层。

## 遗留与风险

- **真实 Windows / Android 设备验收**：浏览器模拟通过，未做真机。
- **远端 CI**：本地提交未推送；以本地 `pnpm check` 与 Actions 历史为证据。
- **200% 缩放**：以 720px 视口代理，未做真实浏览器缩放。
- 这些遗留不阻塞 M1 功能开发，登记在 M1 验收与复盘输入中。

## 归档说明

- M0 条目正文不再保留在 [当前阶段待办](../todo.md)；历史在 git 与本文。
- M0 的 M0-A1 / A4 遗留作为 M1 的已知边界，不重新记为 M1 条目。
