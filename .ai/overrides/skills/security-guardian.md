---
name: security-guardian
upstream: CaoMeiYouRen/cmyr-skills-agents@b03a473173364a6fe8e6617df9b0318e48d4a210
scope: project
---

# security-guardian 项目覆盖

> 全局 `security-guardian` 的四类任务路由、审计节奏与 `references/` 照常执行；本文件只写项目安全面、命令、证据与项目判据，冲突时以本文件为准。

## 1. 项目安全面

- 形态：Nuxt 4 全栈 PWA + 自托管 Nitro API；一期 SQLite 单实例。
- 主要安全面：
  - 本地账号：密码哈希、会话、首用户创建、公开注册开关。
  - API 写入：Zod 校验、权限检查、参数化 SQL、软删除。
  - MCP HTTP：鉴权、限流、可撤销；MCP server 不直连数据库。
  - 提醒：服务端 claim、幂等、失败重试、通知内容脱敏。
  - 数据：SQLite 备份必须 `.backup` / `VACUUM INTO`；禁止裸拷 WAL。
  - 频道密钥：AES-256-GCM 加密存储；日志与错误响应脱敏。
  - Graph 迁移：只读、本机运行；token 与原始导出不入库、不提交。
  - 供应链：pnpm lockfile、Dependabot、GitHub Actions 权限与版本钉定。

## 2. 审计节奏

- 等级、周期与发版门禁以 [审计规范](../../../docs/standards/audit.md) 与 `AGENTS.md` 为准；本文件不重复数值。
- 高风险改动（鉴权、密钥、MCP、提醒、备份、依赖、workflow）至少触发一次专项审计。
- 修复后按全局技能 D 类复验：失败前用例、绕过用例、对称入口、fail-closed。

## 3. 命令与证据

```bash
pnpm audit --audit-level moderate
pnpm test
pnpm typecheck
pnpm build
```

- 审计摘要落 `docs/audits/`；原始报告 / 日志落 `artifacts/security/`（gitignored）。
- 发布前确认：无 critical / high 未处置；密钥未入库；备份可恢复；日志无敏感字段。

## 4. 项目反模式

- 以“个人项目 / 单用户”为由跳过鉴权、MCP 鉴权与限流。
- 把 MCP server 直连 SQLite 当作简化。
- 提醒由客户端定时器触发，或发送前不 claim。
- 通知标题 / 正文默认带任务内容。
- 用裸拷 `.sqlite` 文件当备份。
- 把 Graph token、原始导出或 `.env` 提交进仓库。
- 只升级依赖版本，不复验漏洞是否仍可达。

## 5. 当前边界

应用代码尚未开始；当前安全面以模板 / workflow / 依赖为主。M0 起按本文扩展鉴权、会话、API 与备份检查。
