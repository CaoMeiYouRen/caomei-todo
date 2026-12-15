# 头像上限配置与上传校验安全摘要

> 日期：2026-12-16 │ 范围：`AVATAR_MAX_SIZE_MB`、`/api/profile/avatar-config`、`/api/profile/avatar` 上传限制与前端提示联动
> 审计依据：[审计规范 §3](../standards/audit.md)；安全面与判据见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。

## 1. 结论

- 结论：**Pass**。
- audit-depth：`standard`。改动涉及鉴权只读配置接口与已登录文件上传上限；不涉及密钥、数据库写入或外部请求。
- 等级：项目声明 `tier=normal`、`externalExposure=public`；本轮只审头像上传相关改动面，不做全站安全复扫。

## 2. audit-depth 与覆盖矩阵

| 检查面 | 覆盖 | 结果 | 证据 |
| --- | --- | --- | --- |
| 鉴权 | 新接口 `/api/profile/avatar-config`；上传接口先鉴权再读 body | `requireUser` 拒绝未登录；不返回用户数据，仅返回上限 | `server/api/profile/avatar-config.get.ts`、`server/api/profile/avatar.post.ts` |
| 输入校验 | 环境变量 `AVATAR_MAX_SIZE_MB` | 启动期 Zod 校验整数 1–20，非法值启动失败；服务层非法值回退默认 5MB | `shared/validation/env.ts`、`server/services/avatars/index.ts`、`tests/shared/validation/env.test.ts` |
| 上传请求体 | Content-Length 与 multipart 缓冲 | 缺失 / 非正数返回 411；超过上限 + 1MB 返回 400；实际 buffer 再按配置校验 | `validateAvatarDeclaredLength`、`tests/unit/profile/avatars.spec.ts` |
| 文件类型 / 路径 | 文件头嗅探、用户 ID 校验、路径穿越 | 原有白名单与路径校验保持不变 | `tests/unit/profile/avatars.spec.ts` |
| 错误本地化 | 动态上限错误消息 | 模板映射 `avatar_too_large`，英文不带中文直出 | `shared/api-errors.ts`、`tests/unit/api-errors/api-errors.spec.ts` |
| 部署配置 | `.env.example` / Compose / 部署指南 | 默认 5MB，可配 1–20MB；无新增密钥 | `.env.example`、`docker-compose.yml`、`docs/guides/deployment.md` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `server/api/profile/avatar.post.ts` | 已登录但缺少 Content-Length 的上传请求不能触发无上限缓冲 | 修复前仅在声明长度存在且超限时拒绝，缺失 Content-Length 时直接读 multipart | 修复后 `validateAvatarDeclaredLength` 单元测试缺失 / 0 返回 411、超限返回 400 | 复用 list-backgrounds 口径：先鉴权，再要求 Content-Length 并提前拒绝 | fixed / verified |
| F2 | `server/services/avatars/index.ts` | 客户端展示与预校验不能替代服务端上限 | 仅前端 `max-file-size` 可被绕过 | 服务端 `validateAvatarDeclaredLength` 与 `validateAvatarUpload` 均按 env 上限校验；单测覆盖 1 / 3 / 5MB 切换 | 保持服务端权威、前端只读取 `/api/profile/avatar-config` 提示 | verified |

## 4. 关键实测值

- `/api/profile/avatar-config` 通过 `requireUser` 要求登录（未登录由既有 401 守卫拒绝）；已登录返回 `{ maxSizeBytes: 5242880, maxSizeMb: 5 }`（默认配置）。
- Content-Length 缺失 / 0 → 411 `上传需要 Content-Length`；超过上限 + 1MB → 400 `头像不能超过 {size}MB`。
- 实际文件 buffer 超过 `AVATAR_MAX_SIZE_MB` → 400；`AVATAR_MAX_SIZE_MB=1` 时 1MB 上限立即生效。
- 上传 e2e：Chromium / Firefox / mobile-chromium 通过，头像读取仍需登录会话。

## 5. 未覆盖边界与残余风险

- 未做图片解码炸弹 / 病毒扫描；沿用文件头白名单与体积上限的既有边界。
- 头像上传未单独加频率限制；仅登录用户可用，沿用全站 better-auth / API 边界。
- 未验证反向代理对超过 25MB 请求的截断行为；部署指南要求 `client_max_body_size` ≥25MB，20MB 配置上限留有余量。

## 6. 证据路径

- 单测：`tests/unit/profile/avatars.spec.ts`、`tests/shared/validation/env.test.ts`、`tests/unit/api-errors/api-errors.spec.ts`
- 定向 E2E：`tests/e2e/profile.spec.ts`
- 接口与校验源码：`server/api/profile/avatar.post.ts`、`server/api/profile/avatar-config.get.ts`、`server/services/avatars/index.ts`
- 部署文档：`docs/guides/deployment.md`、`.env.example`、`docker-compose.yml`
