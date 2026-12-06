# M0 验收记录

> 版本：v1.0 │ 日期：2026-12-06 │ 阶段：M0 脚手架
> 依据：[里程碑 M0](../design/04-roadmap.md#3-m0-脚手架)、[当前阶段待办](../plan/todo.md)

## 1. 结论

- **M0.1–M0.4：已闭环。** 认证已切换为 better-auth（邮箱密码 / 注册 / 会话 / 限流）；旧 `users` / `sessions` 表由 migration 清理。
- **M0.5.1 / M0.5.2：已闭环。**
- **M0.5.3：已阻塞**，剩余两项均需要用户 / 外部环境：真实 Windows / Android 设备验收，以及把本地提交推送后取得远端 CI 结论。
- 用户已确认归档；真机与远端 CI 遗留转入 M1 的已知边界，不再阻塞 M0 归档。归档见 [M0 归档](../plan/archive/todo-archive-phases-m0.md)。

## 2. 验收判据

| 编号 | 判据 | 结果 | 证据 |
| --- | --- | --- | --- |
| M0-A1 | Windows / Android / Web 三端可登录同一账号 | **部分** | Chromium / Firefox / WebKit / mobile Chromium 登录 e2e 通过；无真实 Windows / Android 设备 |
| M0-A2 | PWA 可安装；断网打开不白屏 | **通过** | `Page.getInstallabilityErrors` 为空；Service Worker 激活；断网导航显示 `/offline` |
| M0-A3 | Docker 启动后健康检查通过；SQLite 可读写 | **通过** | `docker compose up -d` 后 healthy；`/api/health` 200；登录 200；重启后数据仍在 |
| M0-A4 | CI 全绿；`tsc --noEmit` 零错误 | **部分** | 本地 `pnpm check` 全绿；提交尚未推送，远端 Test 未运行 |
| M0-A5 | 备份命令可执行，恢复后能登录 | **通过** | `pnpm db:backup` 生成备份；`VACUUM INTO` 产物 `integrity_check=ok`；备份含 better-auth `user` / `account`；用备份启动 3001 端口登录 200 |
| M0-A6 | 六档无横向溢出；200% 缩放；移动壳组件可用 | **通过（200% 为代理）** | 视觉基线 48 张；`scrollWidth === clientWidth`；720 宽代理无溢出；NavBar / Tabbar / ActionSheet / Drawer 可渲染 |
| M0-A7 | UI 审计 blocker / warning 渲染层复查 | **通过（M0 范围）** | [M0 UI 审计](./2026-12-06-ui-m0.md) |

## 3. 关键命令

```bash
pnpm check
pnpm test:visual
pnpm test:e2e
pnpm db:backup backups/restore-test.sqlite
SESSION_SECRET=... docker compose up -d --build
curl -sS http://127.0.0.1:3000/api/health
```

## 4. 未覆盖边界

- 真实 Windows / Android / iOS 设备：登录、PWA 安装、软键盘、触摸惯性、拖拽与捏合。
- 真实浏览器 200% 缩放：当前用 720px 视口代理。
- 远端 CI：本地提交未推送，Actions 结论待补。
- en-US 长文案、任务详情真实数据、手势交互在 M1 / M5。
