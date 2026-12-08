# 任务附件安全专项审计（存储与 API）

> 日期：2026-12-09 │ 范围：`attachments` 表、`ATTACHMENTS_DIR` 本地存储、上传 / 下载 / 删除 API、任务级鉴权、30 天清理与备份
> 项目等级：`normal` / `externalExposure=public`；本记录为文件写入与下载路径的专项审计。

## 1. 结论

- 结论：**Pass**（服务层；无 blocker；备份与清理已验证，跨机器恢复未演练）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（文件系统写入 + 下载响应头 + 任务级权限）。
- 判定依据：附件不对外公开，下载必须经过任务可见性与成员角色检查。

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 鉴权 | 上传 / 删除需 editor；列表 / 下载需 viewer；非成员 404 | 单测「大小与 MIME 白名单、viewer 上传与非成员访问」 |
| 路径穿越 | `storage_key` 由服务端生成，下载 resolve 后必须位于附件目录内 | 单测在目录外写哨兵文件、写入 `../escape-*.txt` 与 `/etc/passwd` 后下载 404（可判别前缀校验） |
| 文件名 | 去目录、控制字符与分隔符，长度上限 200 | `sanitizeFilename` 单测 |
| 大小 | 单文件 20MB，空文件与超限 400 | `validateAttachment` 单测 |
| MIME | 白名单（常见图片 / PDF / 文本 / Office / zip），HTML 等拒绝 | 单测 `text/html` 400 |
| 响应安全 | 始终 `Content-Disposition: attachment`、`nosniff`、`no-store` | e2e 断言下载头 |
| 一致性 | 先写文件再写索引，索引失败删除文件；删除为软删除 | 代码路径；软删除单测 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `readAttachment` | 下载路径不能越出附件目录 | 初版未做 resolve 校验 | 穿越单测 | resolve + 前缀校验 | fixed（verified） |
| F2 | 上传校验 | 大小与 MIME 白名单生效 | 已校验 | 超限 / HTML 单测 | — | fixed（verified） |
| F3 | 文件与索引一致性 | 索引失败不遗留裸文件；日志失败不阻断响应 | 索引失败 unlink；日志失败仅告警 | 代码路径 | — | fixed |
| F4 | 磁盘占用 | 软删除文件按保留期清理，孤儿文件可回收 | tick 每轮最多 200 条；非 ENOENT 失败保留索引；孤儿文件按 storage_key 形态与 mtime 清理 | 单测「非 ENOENT 删除失败时保留索引；孤儿文件超过保留期才清理」、tick 用例 | — | fixed（verified） |
| F5 | 下载字节 | 大文件内存读取可接受 | 20MB 上限下整块读入 | 代码 | 后续可改流式 | deferred（复查条件：上限调整时） |
| F6 | 备份完整性 | 备份可恢复且计数一致 | `VACUUM INTO` + 附件目录 + manifest（dbRows / 文件数 / integrity_check）；重复目标与源=目标被拒绝 | 单测「备份包含数据库、附件文件与清单，重复目标与源相同被拒绝，恢复计数一致」与失败注入用例 | — | fixed（verified） |

## 4. 关键实测值

- `pnpm check`：见收尾门禁；新增附件单测 3/3 通过。
- 附件目录可配置（`ATTACHMENTS_DIR`，默认 `./data/attachments`）；测试使用临时目录。

## 5. 未覆盖边界与残余风险

- 真实 HTTP multipart 上传 / 下载 / 删除已由 e2e 覆盖（owner、viewer 403、非成员 404、响应头、软删除后 404）；浏览器 UI 上传已由 M5.3.2 e2e 覆盖。
- 未在真实 Docker 容器内重启验证卷持久化；部署路径已用 `docker compose --env-file .env.example config` 实测为 `/data/...`，并由 `pnpm deploy:check` 拦截相对路径与插值。
- 未做配额 / 上传限流与磁盘写满演练；MIME 白名单只校验客户端声明，未做内容嗅探。
- 备份 / 恢复到全新目录已在单测验证（数据库行数、文件数、manifest 一致）；未做真实跨机器 / 跨版本演练。
- `clearTrash` 硬删任务会级联删除索引；孤儿文件按 `storage_key` 形态与 mtime 由清理任务回收（已实现）。
- 未做病毒扫描；依赖 MIME 白名单与下载强制 attachment。

## 6. 证据路径

- 单测：`tests/unit/attachments/attachments.spec.ts`、`tests/unit/attachments/cleanup-backup.spec.ts`、`tests/unit/reminders/tick.spec.ts`。
- 实现：`server/services/attachments/index.ts`、`server/api/tasks/[id]/attachments/*`。
