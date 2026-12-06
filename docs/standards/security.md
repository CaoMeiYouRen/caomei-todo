# 安全规范

> 版本：v1.1 │ 日期：2026-12-06
> 通用安全审计方法见 `.ai/overrides/skills/security-guardian.md`；本文只列项目安全面与红线。

## 1. 密钥与配置

- 密钥、token、密码只走环境变量；仓库禁止提交 `.env` / `.env.*`（`.env.example` 除外）。
- 频道配置（Web Push / 邮件 / 飞书 / ntfy）加密存储：AES-256-GCM。
- 日志、错误响应、审计摘要不得包含密码、token、频道密钥、任务正文或附件正文。

## 2. 账号与鉴权

- 本地账号先行；认证用 better-auth，密码哈希与会话 token 由库管理，不自建。
- 关闭公开注册时，首用户通过 CLI 创建；`ALLOW_REGISTRATION` 默认关闭。
- 会话 cookie 使用 `HttpOnly` + `Secure` + `SameSite`；HTTPS 为部署硬条件。
- 二期 OIDC 必须保持 `user_id` 稳定，不能因换登录方式丢数据。

## 3. API 与 MCP

- 所有写操作校验输入（Zod）与权限；SQL 参数化，禁止拼接。
- MCP HTTP 必须鉴权、限流、可撤销；不允许匿名。MCP server 不直连数据库，只调用 REST API。
- agent 不能直接把任务置为 done，必须经过 `awaiting_human`。
- 同步接口幂等：`opId` / `client_request_id` 重复提交不产生重复记录。
- 限流与审计记录保留可追溯的最小字段，不记录正文。

## 4. 提醒与数据

- 提醒服务端计算；发送前 claim；失败重试与升级路径明确。
- 通知默认不露任务内容；AI 快照默认脱敏。
- 删除一律软删除 + 可恢复；物理清理走独立任务。
- 备份必须用 `sqlite3 .backup` / `VACUUM INTO`，禁止裸拷 WAL 数据库文件。
- Graph 迁移工具只读、本机运行；token 与原始导出不入库、不提交；Graph 不是运行时依赖。

## 5. 依赖与供应链

- 启用 Dependabot；依赖告警按严重级别处理，critical 不豁免。
- 新增依赖确认许可、维护状态与体积；不为小功能引入大依赖。
- GitHub Actions 使用钉定版本；发布 workflow 最小权限；发布前跑安全审计。
- 发现漏洞先研判影响面，再修复；不把“升级了版本”当成修复证明。
