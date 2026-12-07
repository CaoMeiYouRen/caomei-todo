# 开发规范

> 版本：v1.0 │ 日期：2026-12-06
> 技术细节以 [技术架构](../design/02-architecture.md) 为准；本文只写日常实现约定。

## 1. 语言与类型

- TypeScript strict；禁止 `any` 逃逸，优先 `unknown` + 类型收窄。
- 显式优于隐式：公共函数写返回类型；导入 / 导出明确声明。
- 早返回、少嵌套；不吞异常，不空 catch。
- 时间统一存 UTC ISO 文本；禁止在 SQL 里做时区转换。
- 主键 UUIDv7；排序用整数间隙（步长 1024）。

## 2. Nuxt 与 Vue

- Nuxt 4 + Vue 3 Composition API + `<script setup lang="ts">`。
- 页面在 `pages/`；应用组件在 `components/`；服务端路由在 `server/api/`；共享校验在 `shared/`。
- 状态管理用 Pinia；跨页状态不塞进 `useState` 临时变量。
- 组合式工具优先 VueUse；日期优先 dayjs。
- 组件命名 PascalCase；文件名 kebab-case；工具函数 camelCase。

## 3. 样式

- SCSS + BEM + CSS 变量；不使用 Tailwind / UnoCSS。
- 组件库只用 `caomei-ui`；不引入 PrimeVue / Vant / Element Plus。
- 覆盖组件样式只用公开 token 与 `:deep()`，不直接改库内部类名布局。
- 移动端触摸密集区用 `data-density="touch"`；安全区只由最底部固定件承担。
- 按钮默认 `size="md"`（桌面 36px、移动断点 44px）；不要用 `min-height: 44px` 把桌面按钮放大成 Large，触摸目标只在移动断点提升。
- 输入框 / 复选框 / 开关边界用 `--caomei-color-control-border`，装饰分隔线才用 `--caomei-color-border`。

## 4. 数据与校验

- ORM 用 TypeORM；一期只实现 SQLite，查询保持可移植，不写单库专属 SQL。
- 校验用 Zod；API 入参、表单与 MCP 入参共用 schema。
- 删除一律软删除 + 可恢复；物理清理走独立任务。
- 数据库变更必须有 migration；迁移文件与实体保持同步。

## 5. API 与错误

- 全栈项目优先 Nuxt Server Routes；纯外部 API 才考虑 Hono。
- 错误返回结构化 `{ code, message, details? }`；不把堆栈返回给客户端。
- 所有写操作校验权限与输入；幂等接口用 `opId` / `client_request_id`。
- 日志脱敏，不记录密码、token、频道密钥与任务正文。

## 6. 依赖

- 包管理 pnpm；新增依赖前先确认项目没有功能相近的已有依赖。
- 依赖更新关注 Dependabot / `pnpm audit`；不盲目追随大版本。
- 新增运行时依赖同步 CI / Dockerfile / release 的构建链。
