# 当前阶段待办

> 版本：v1.0 │ 日期：2026-12-06
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../standards/planning.md)。已收口内容只进 [todo-archive](./todo-archive.md) 与 git 历史。

## 当前状态

**当前进行中阶段：M0 脚手架**（2026-12-06 登记；M0.1–M0.4 已闭环，M0.5.1 / M0.5.2 已闭环；M0.5.3 等待真机与远端 CI，阶段暂不归档）。

已完成的前置工作（不在本阶段条目内）：

- Git 初始化、`nuxt-latest-template` 项目骨架。
- AI 基建：`.github/skills` / `.github/agents` 快照、平台链接、`.ai/overrides`、`docs/standards`。
- 质量门：`ai:check` / ESLint / Stylelint / lint-md / typecheck / test / build。
- Dockerfile / Compose 骨架与 Test workflow。

### 阶段进度

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
| M0.1 依赖与 Nuxt 基线 | 3 / 3 | 已闭环 | 76145c6 / d4898fa / b2f4c32 | 通过 | 3 → 3 |
| M0.2 数据层与健康检查 | 2 / 2 | 已闭环 | 544e36e / 686652d | 通过 | 2 → 2 |
| M0.3 本地账号与会话 | 3 / 3 | 已闭环 | 27b6a4f / 22ba74a / 03a565e | 通过 | 3 → 5 |
| M0.4 基础布局与视觉基线 | 3 / 3 | 已闭环 | 373b9af / 068a69f / cd33d6c | 通过 | 3 → 5 |
| M0.5 PWA / Docker / 验收 | 2 / 3 | 已阻塞 | b133e6a / 17f94f8 / 5fcd922 | 部分 | 3 → 4 |

## M0 原子条目

### M0.1 依赖与 Nuxt 基线

- **M0.1.1 运行依赖与模块接入（P0）**
    - 目标：安装 `caomei-ui ^1.6.0`、Pinia、Zod、TypeORM / better-sqlite3、`@vite-pwa/nuxt`、`@playwright/test` 与 better-auth；Nuxt 配置接入 `caomei-ui/nuxt`、Pinia 与 PWA 模块。
    - 验收：`pnpm typecheck` / `pnpm build` 通过；Nuxt 启动无模块解析错误；`pnpm why caomei-ui` 指向 1.6.x；Playwright 浏览器可安装。
    - 交付物：`package.json`、`pnpm-lock.yaml`、`nuxt.config.ts`。
    - 依赖：模板骨架。
- **M0.1.2 主题、密度与安全区基线（P0）**
    - 目标：全局最小主题 token、亮 / 暗 / 跟随系统、`data-density="touch"`、`viewport-fit=cover` 与安全区 token。
    - 验收：320 / 390 / 1440 无横向溢出；安全区在移动壳底部只由最底部固定件承担；主题切换不闪白。
    - 交付物：`app.vue` / `layouts/` / `assets/styles/` / `nuxt.config.ts`。
    - 依赖：M0.1.1。
- **M0.1.3 环境变量与配置校验（P0）**
    - 目标：`.env.example` 与启动期 Zod 校验；`DATABASE_URL` 只接受 SQLite，`ALLOW_REGISTRATION` 默认关闭。
    - 验收：缺关键变量时启动失败并给出明确错误；`.env` 不入库；示例文件可复制运行。
    - 交付物：`.env.example`、`shared/validation/env.ts`。
    - 依赖：M0.1.1。

### M0.2 数据层与健康检查

- **M0.2.1 TypeORM + SQLite 初始化（P0）**
    - 目标：better-sqlite3（WAL）、TypeORM 连接生命周期、旧认证表清理 migration；better-auth schema 由认证插件管理。
    - 验收：冷启动创建数据库；重复启动不报错；migration 可正向执行；`/data` 卷路径可用。
    - 交付物：`server/database/`、`server/database/migrations/`、better-auth schema。
    - 依赖：M0.1.1 / M0.1.3。
- **M0.2.2 健康检查接口（P0）**
    - 目标：`GET /api/health` 返回应用与数据库状态；不泄漏路径 / 版本细节。
    - 验收：数据库可用时 200；不可用时 503；响应含 `status` / `db` 最小字段。
    - 交付物：`server/api/health.get.ts`、测试。
    - 依赖：M0.2.1。

### M0.3 本地账号与会话

- **M0.3.1 首用户创建与密码哈希（P0）**
    - 目标：用 better-auth 创建首用户（scrypt 由库管理）；`ALLOW_REGISTRATION` 默认 false；提供 CLI。
    - 验收：空库可创建首用户；重复创建被拒绝；密码不出现在日志。
    - 交付物：`server/utils/auth.ts`、`scripts/create-user.ts`、测试。
    - 依赖：M0.2.1。
- **M0.3.2 登录 / 退出 / 会话（P0）**
    - 目标：better-auth 登录、退出、会话校验；cookie `HttpOnly` / `Secure` / `SameSite`。
    - 验收：错误密码不区分“用户不存在 / 密码错误”；退出后会话失效；未登录访问受保护 API 返回 401。
    - 交付物：`server/api/auth/[...all].ts`、`middleware/auth.global.ts`、测试。
    - 依赖：M0.3.1。
- **M0.3.3 登录页与路由守卫（P0）**
    - 目标：登录页、注册页（受 `ALLOW_REGISTRATION` 控制）与未登录跳转。
    - 验收：未登录访问首页跳转登录；登录后回到原目标；表单错误可读。
    - 交付物：`pages/login.vue`、`pages/register.vue`、路由中间件、测试。
    - 依赖：M0.3.2。

### M0.4 基础布局与视觉基线

- **M0.4.1 桌面 / 移动壳骨架（P0）**
    - 目标：桌面侧栏 + 列表占位；移动 `NavBar` + `Tabbar` + `ActionSheet` 占位；只渲染一个移动页头。
    - 验收：320 / 390 / 768 / 1024 / 1440 布局不溢出；移动端列表头并入 `NavBar`；Tabbar 文案不截断。
    - 交付物：`layouts/default.vue`、`components/shell/`、页面占位。
    - 依赖：M0.1.2。
- **M0.4.2 四张视觉基线（P0）**
    - 目标：任务行 / 详情 / 列表头 / 移动壳四张基线；亮 / 暗、六档视口。
    - 验收：截图基线可重复；200% 缩放不重叠；基线差异可定位。
    - 交付物：`tests/visual/`、基线图、运行说明。
    - 依赖：M0.4.1。
- **M0.4.3 UI 审计渲染层复查（P0）**
    - 目标：按 [UI 设计审计](../design/08-ui-design-audit.md) 的 5 blocker / 10 warning 逐条复查。
    - 验收：每条 finding 有 before / after 或明确未覆盖边界；blocker 不得 deferred。
    - 交付物：`docs/audits/2026-12-*-ui-m0.md`、`artifacts/ui/` 原始证据。
    - 依赖：M0.4.2。

### M0.5 PWA / Docker / 验收

- **M0.5.1 PWA manifest 与 Service Worker 骨架（P0）**
    - 目标：可安装；断网打开不白屏；manifest 含快捷方式占位。
    - 验收：Chrome installabilityErrors 为空；离线导航回退到 `/offline`；API 不缓存。
    - 交付物：PWA 配置、图标、离线页。
    - 依赖：M0.4.1。
- **M0.5.2 Docker 健康检查与数据卷（P0）**
    - 目标：镜像启动后健康检查通过；SQLite 数据落 `/data`；不在镜像内写业务数据。
    - 验收：`docker compose up -d --build` 后健康检查通过；重启后数据仍在。
    - 交付物：`Dockerfile`、`docker-compose.yml`、健康检查脚本。
    - 依赖：M0.2.2。
- **M0.5.3 M0 验收与阶段收口（P0，已阻塞）**
    - 状态：**已阻塞**。M0-A2 / A3 / A5 / A6 / A7 已通过；M0-A1 缺真实 Windows / Android 设备，M0-A4 缺远端 CI（本地提交未推送）。验收记录见 [M0 验收记录](../audits/2026-12-06-m0-acceptance.md)。
    - 目标：对照 [04 §3](../design/04-roadmap.md#3-m0-脚手架) 的 M0-A1 ~ A7 逐项验收；归档本阶段。
    - 验收：三端登录同一账号、PWA 可安装、Docker 健康检查、备份可恢复、六档无溢出、UI 审计复查完成。
    - 交付物：验收记录、`todo-archive.md` 索引、roadmap 状态更新。
    - 依赖：M0.1 ~ M0.5 其余条目。

## 相关文档

- [阶段路线图索引](./roadmap.md)
- [Backlog](./backlog.md)
- [规划规范](../standards/planning.md)
- [里程碑 M0–M5](../design/04-roadmap.md)
