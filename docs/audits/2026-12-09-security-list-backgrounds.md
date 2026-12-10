# 列表背景图安全专项审计（上传、存储与权限）

> 日期：2026-12-09 │ 范围：`lists.background_key`、`LIST_BACKGROUNDS_DIR` 本地存储、上传 / 设置 / 读取 API、列表权限、物理清理与备份
> 项目等级：`normal` / `externalExposure=public`。本记录为新增文件写入与公网读取路径的专项审计。

## 1. 结论

- 结论：**Pass**（无 blocker；高风险 finding 均已修复并复验；容器卷持久化与备份由部署校验和单测覆盖）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`deep`（新增上传端点、路径解析、权限矩阵、文件生命周期、备份清单）。
- 判定依据：背景图属于用户上传的二进制文件，公网可达（需登录），必须限制类型、大小、路径与读取权限。

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 鉴权 | 上传 / 设置需 editor；读取需 viewer；非成员与不存在统一 404，viewer 写入 403 | 单测「viewer 403、非成员 404，editor 可改」 |
| 类型校验 | 只接受 JPEG / PNG / WebP，按文件头识别，不信任客户端 MIME | 单测「按文件头识别 JPEG / PNG / WebP，拒绝其它类型」 |
| 大小 | 单张 ≤5MB；接口要求 Content-Length 且先鉴权后读 body | 接口实现；e2e「不受支持的文件与超大文件被拒绝」 |
| 路径穿越 | 自定义文件名由服务端 UUID 生成，解析后必须位于背景目录内 | 单测「路径穿越被拒绝」 |
| 文件生命周期 | 替换 / 清除删除旧自定义文件；预设无文件；软删除保留、物理清理删除 | 单测「上传……替换与清空删除旧文件」「物理清理已删除列表时删除自定义背景」 |
| 一致性 | 先写文件再更新索引；写库失败删新文件；同步日志失败不影响文件 | 代码路径，`persistBackgroundKey` 仅对 UPDATE 失败回滚 |
| 响应安全 | 自定义背景按 `image/*` 返回，`Cache-Control: private`；仅登录用户可请求 | `background.get.ts` |
| 部署 | 目录固定到 `/data/list-backgrounds`，compose 字面量与 `deploy:check` 守卫 | `pnpm deploy:check`、`deploy-paths.spec.ts` |
| 备份 | 背景目录纳入备份清单，失败注入回滚 | 单测「备份包含列表背景目录并在失败注入时回滚」 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `background.post.ts` | 先鉴权再读取 multipart，避免未授权大 body | 初版先读 body 后鉴权 | 代码前后对比 | 改为先 `assertListRole('editor')` 再读取 | fixed（代码路径） |
| F2 | `background.post.ts` | chunked 请求不能绕过 5MB 上限 | 初版仅校验 content-length | 代码审查 | 要求 Content-Length，缺失返回 411 | fixed（verified：`validateDeclaredLength` 单测覆盖缺失 / 0 / 超限） |
| F3 | `uploadListBackground` | 写库后的日志失败不能删除已生效文件 | 初版补偿删除可能删掉新文件 | 代码审查 | 仅 UPDATE 失败时删新文件；日志失败仅告警 | fixed（代码路径） |
| F4 | `public/backgrounds` | 预设背景为随包静态资源，不写数据目录 | 已使用 SVG 静态资源 | `shared/utils/list-background.ts` | — | fixed |
| F5 | `Dockerfile` / compose | 背景目录落在 `/data` 卷 | 初版缺 ENV 与 compose 字面量 | `pnpm deploy:check` 负向用例 | 补 ENV、compose、`.env.example`、路径校验 | fixed（verified） |
| F6 | 上传图片元数据 | EXIF 可携带定位等敏感信息 | 原样存储 | 代码审查 | 落盘前按格式剥离 EXIF / XMP / IPTC / 文本块，不重新编码 | fixed（2026-12-10，verified：`sanitize.spec.ts` 4 例 + e2e「上传图片剥离 EXIF 元数据」） |
| F7 | 并发上传 | 极端并发可能留下孤儿文件 | 无对账任务 | 代码审查 | 提醒 tick 内做孤儿对账：无引用且超过 1 小时的文件删除，软删除列表保留 | fixed（2026-12-10，verified：`orphans.spec.ts` 4 例） |

## 4. 关键实测值

- `pnpm vitest run tests/unit/list-backgrounds`：9 passed；`tests/unit/attachments/cleanup-backup.spec.ts`：4 passed。
- `pnpm deploy:check`：通过（新增 `LIST_BACKGROUNDS_DIR` 缺失时失败）。
- e2e：`tests/e2e/backgrounds.spec.ts` setup + 2 passed（预设、上传、清除、非法类型 400、超大文件 400、DB 保持不变）。

## 5. 未覆盖边界与残余风险

- 未在真实 Docker 容器重启后验证卷持久化；已用 compose 字面量与 `deploy:check` 静态守卫。
- 未做病毒扫描与图片解码 bombs 演练；依赖文件头白名单与 5MB 上限。
- 未做磁盘写满演练。
- 元数据剥离按容器块处理，不做重编码；编码层面的隐私残留（如缩略图内嵌）不在本表范围。

## 6. 证据路径

- 单测：`tests/unit/list-backgrounds/backgrounds.spec.ts`、`sanitize.spec.ts`、`orphans.spec.ts`、`probe.spec.ts`、`tests/unit/attachments/cleanup-backup.spec.ts`、`tests/unit/scripts/deploy-paths.spec.ts`
- e2e：`tests/e2e/backgrounds.spec.ts`
- 审查记录：`artifacts/review-gate/2026-12-09-list-backgrounds.md`（gitignored）
- 设计说明：`docs/design/12-list-backgrounds.md`
