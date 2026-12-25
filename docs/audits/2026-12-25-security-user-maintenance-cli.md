# 实例维护者 CLI 只读盘点安全摘要（M10 K1.1）

> 日期：2026-12-25 │ 范围：`user:list` / `user:show` 只读用户盘点、敏感字段脱敏、SQL 参数化、只读打开与 WAL 快照、退出码与安全确认契约
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。
> 说明：本切片仅实现 K1.1 只读盘点与确认契约，不执行任何真实用户禁用 / 重置 / 会话撤销 / 删除操作；不读取 `migration/` 真实数据 / 样本 / token；测试全部使用合成 SQLite fixture。

## 1. 结论

- **结论：Pass（本地只读盘点与安全确认契约审计，audit-depth=deep；含 security-guardian 专项与独立 Review Gate 复核；审查记录见 `artifacts/security/2026-12-25-user-maintenance-cli/security-review.md` 与 `artifacts/review-gate/2026-12-25-m10-k1-1.md`）。**
- audit-depth：`deep`。覆盖用户 / 会话元数据白名单、敏感字段不泄露、SQL 参数化与错误不回显、只读打开无文件副作用（含 WAL / sidecar 临时快照与失败清理）、schema / 损坏 fail-closed、退出码契约、通用确认契约、文本输出控制字符清洗、邮箱 Unicode / 歧义 fail-closed、后续切片边界、测试与文档 / 规划同步。
- 实现要点：
  - `server/services/users/maintenance.ts`：`openReadonlyUserDatabase` 以 `readonly: true, fileMustExist: true` + `PRAGMA query_only = ON` 打开；WAL 或存在 `-wal` / `-shm` 时复制到 `0700` 临时目录快照，结束后或复制 / 打开失败时 `rmSync` 清理（先关闭可能已打开的连接）；`listUserInventory` / `findUserInventory` 仅查询 `user` 白名单列与 `session` 聚合计数，不查询 `account` / `verification` / 任务表；`findUserInventory` 在 JS 侧做 Unicode 大小写兼容匹配，多个仅大小写不同邮箱匹配时 fail-closed；`resolveMutationConfirmation` 固化默认 dry-run + `--apply` + `--confirm` 匹配契约。
  - `scripts/user-maintenance.ts`：`list` / `show` 子命令；拒绝只读命令上的 `--apply` / `--confirm`；退出码 `0/1/2/3`；`--json` 仅输出白名单元数据；文本输出将 C0 / C1 / DEL 控制字符（含 ANSI 转义）替换为 `?`；不导入 `server/utils/auth`，不触发 migration / 网络 / 会话 token。
  - `package.json`：新增 `user:list` / `user:show` 脚本；不新增运行时依赖。
- 关键安全控制：
  1. **敏感字段白名单**：输出记录只含 `id` / `email` / `name` / `emailVerified` / `disabled` / `createdAt` / `updatedAt` / `sessions`；测试注入合成密码哈希、会话 token、verification 值、任务标题 / 备注哨兵，断言文本与 JSON 输出 / 错误均不含这些内容。
  2. **严格只读**：不执行 migration、不创建数据库、不写表；非 WAL 数据库直接只读打开，测试断言文件哈希 / mtime / size 与目录条目不变；WAL / sidecar 数据库复制到权限受限临时快照，测试断言源库与 sidecar 哈希 / mtime / size 不变且未新增文件；复制失败路径测试断言临时目录清理且错误不回显路径。
  3. **注入与不回显**：查询全参数化或无 SQL 拼接；`show` 注入样式字符串未命中且返回退出码 `3`，输出不回显查询输入；多个仅大小写不同邮箱匹配时返回退出码 `2` 且不回显输入；错误信息截断且不含原始任务 / 用户内容。
  4. **fail-closed**：数据库不存在、`:memory:`（含裸 `:memory:`）、损坏文件、缺少 `user` / `session` 表或必要列、查询异常、邮箱歧义均返回退出码 `2` 且不输出部分结果。
  5. **确认契约**：只读命令拒绝 `--apply` / `--confirm`（退出码 `1`）；通用契约默认 dry-run，`--apply` 必须搭配与目标 ID / 邮箱匹配的 `--confirm`，拒绝缺确认、错误确认、`--apply` + `--dry-run`、单独 `--confirm`；拒绝信息不回显错误确认值。
  6. **隐私边界**：不读取任务 / 邮件 / 附件表；不读取 `migration/` 真实数据；测试仅合成 fixture；不调用返回 token 的 better-auth API。
  7. **切片规模**：新增非测试源码 2 文件 / 567 行（去空行与整行注释 498 行；含说明注释与空行），加 1 测试文件 + 指南 / 部署指针 / 审计摘要，满足单条目 ≤10 个代码文件 / ≤800 行新增。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 输出字段白名单 | `list` / `show` 文本与 JSON；密码哈希 / token / verification / 任务内容哨兵 | CLI 单测 `list 只输出白名单...`、`show 支持按 ID 或邮箱...` 断言精确键集合与哨兵不出现 |
| 只读文件副作用 | 非 WAL 文件哈希 / mtime / size；WAL / sidecar 哈希 / mtime / size 与目录条目 | CLI 单测 `list 只输出白名单...`、`WAL / sidecar 数据库走临时快照...` |
| SQL 参数化与不回显 | `show` ID / 邮箱大小写不敏感（Unicode）；注入样式字符串未命中且不回显；大小写歧义 fail-closed | CLI 单测 `show 支持按 ID 或邮箱...`、`邮箱查询支持 Unicode 大小写...` |
| 退出码契约 | 0 成功 / 帮助 / 空列表；1 参数 / 命令 / 确认拒绝；2 数据源错误；3 未找到 | CLI 单测 `参数校验与只读命令拒绝变更参数`、`数据库缺失...fail-closed`、`空用户列表...` |
| schema / 损坏 fail-closed | 缺 `session` 表、缺 `user.createdAt` 列、损坏文件、缺失文件、`:memory:` / 裸 `:memory:` | CLI 单测 `数据库缺失 / :memory: / 损坏 / 缺表缺列 fail-closed...` |
| WAL 快照失败清理 | 复制 / 打开失败清理临时快照目录且不回显路径 | CLI 单测 `临时快照复制失败时返回数据源错误并清理临时目录` |
| 文本输出控制字符 | C0 / C1 / DEL / ANSI 转义替换；JSON 安全转义 | CLI 单测 `文本输出清洗控制字符 / ANSI...` |
| 确认契约 | 默认 dry-run；`--apply` + ID / 邮箱（大小写不敏感）；缺 / 错确认；互斥与单独 `--confirm` | 单测 `通用确认契约...`；只读命令拒绝 `--apply` / `--confirm` 单测 |
| 禁用状态兼容 | 基础表无 `disabled` 列输出 `false`；存在列读取真实值 | CLI 单测 `disabled 列存在时读取真实值...` |
| 活跃会话统计 | `expiresAt > now` 注入时间 | CLI 单测 `活跃会话按注入的 now 计算` |
| clean-close WAL | WAL 头部但无 sidecar 时不产生新文件 | CLI 单测 `clean-close 的 WAL 数据库...` |
| 依赖与网络 | 无新增依赖；不导入 auth / 不访问网络；不读取真实数据 | 源码扫描；`package.json` diff；指南 §1 |
| 质量门与文档同步 | `pnpm check`；规划 / 链接 / 审计摘要门禁；Review Gate 与 security-guardian 复核 | 见 §4 与 §6；`artifacts/review-gate/2026-12-25-m10-k1-1.md`、`artifacts/security/2026-12-25-user-maintenance-cli/security-review.md` |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `server/services/users/maintenance.ts` 用户输出字段 | 不输出密码哈希、会话 token、verification 值、任务 / 邮件正文 | 仅 `SELECT` 白名单列与 `session` 聚合计数；不查询 `account` / `verification` / 任务表；测试注入哨兵均未出现 | CLI 单测 `list 只输出白名单...`、`show 支持按 ID 或邮箱...` | 保持；K1.2 / K1.3 新增字段须重新过白名单与脱敏测试 | verified |
| `server/services/users/maintenance.ts` 只读打开与临时快照 | 不改数据库文件 / sidecar，不触发 migration 或创建文件；失败也清理临时副本 | 非 WAL 直接 `readonly` + `query_only`；WAL / sidecar 复制到 `0700` 临时快照并清理（失败路径同样清理并关闭连接）；哈希 / mtime / 目录条目不变 | CLI 单测 `list...`、`WAL / sidecar...`、`临时快照复制失败...`、`clean-close 的 WAL...` | 保持；并发写入下快照非事务一致与强杀残留已登记残余风险 | verified（残余风险已登记） |
| `server/services/users/maintenance.ts` / `scripts/user-maintenance.ts` 查询与错误 | 参数化 SQL；未找到 / 非法输入不回显；损坏失败不输出部分结果；Unicode 邮箱可查且歧义 fail-closed | `show` 无 SQL 拼接；未找到仅输出“未找到目标用户”；Unicode 大小写查询通过；多个大小写匹配返回退出码 2；损坏 / 缺表缺列 / `:memory:` 返回退出码 2 且无部分输出 | CLI 单测 `show...`、`邮箱查询支持 Unicode...`、`数据库缺失...fail-closed...` | 保持；后续变更命令继续复用安全错误截断与歧义 fail-closed | verified |
| `scripts/user-maintenance.ts` 文本输出 | 恶意显示名 / 邮箱不得通过控制字符 / ANSI 污染终端 | 文本输出将 C0 / C1 / DEL 替换为 `?`；JSON 由 JSON.stringify 转义；单测断言无 ESC 与固定行数 | CLI 单测 `文本输出清洗控制字符 / ANSI...` | 保持；Unicode bidi 控制字符未特殊过滤，脚本消费使用 `--json` | fixed / verified |
| `server/services/users/maintenance.ts` 确认契约与只读拒绝 | 破坏性操作默认 dry-run；无匹配 `--confirm` 不执行；只读命令拒绝变更参数 | `resolveMutationConfirmation` 覆盖默认 dry-run / ID / 邮箱 / 缺确认 / 错确认 / 互斥 / 单独 `--confirm`；只读 CLI 拒绝 `--apply` / `--confirm` | 单测 `通用确认契约...`、`参数校验与只读命令拒绝变更参数` | 保持；K1.2 / K1.3 写入路径必须调用契约并在写前备份 / 事务回滚 | verified（后续切片复用待复核） |
| `server/services/users/maintenance.ts` `disabled` 状态来源 | 输出真实禁用状态 | 当前 better-auth 基础 schema 无 `disabled` 列，缺失时输出 `false`；存在列时读取真实值 | 架构实测默认 schema；CLI 单测 `disabled 列存在时读取真实值...` | K1.2 增加禁用持久化字段 / 表并保持 K1.1 读取契约兼容；当前无禁用数据前 `false` 不失真 | accepted（K1.2 落位前） |
| 维护者 CLI 文档 / 规划同步 | 命令、退出码、确认契约、边界与 M10 登记一致；Review Gate / security-guardian 记录存在 | 指南 §1–§5、部署 §1.4.1、M10 待办 / 路线图 / 规划规范 / Backlog / README 已同步；审计摘要六段式；独立审查记录已落 artifacts | `pnpm plan:check` / `docs:links:check` / `audit:docs:check`；`artifacts/review-gate/2026-12-25-m10-k1-1.md`、`artifacts/security/2026-12-25-user-maintenance-cli/security-review.md` | 保持；K1.2 / K1.3 变更后继续同步 | verified |

## 4. 关键实测值

- 定向测试：`pnpm exec vitest run tests/unit/scripts/user-maintenance.spec.ts` → 1 文件 / 13 测试通过（覆盖白名单输出与哨兵不泄露、只读不改文件、WAL / sidecar 快照与失败清理、clean-close WAL、文本控制字符清洗、Unicode 邮箱与歧义 fail-closed、参数化 / 不回显、disabled 列兼容、`now` 注入、空列表 / 未找到、fail-closed、参数与只读拒绝、确认契约）。
- 全量质量门：`pnpm check` 通过（104 文件 / 629 单测、integration 2 文件 / 9 测试；build / smoke / lint / css / md / typecheck / plan / docs / audit 等全绿；见 `artifacts/security/2026-12-25-user-maintenance-cli/controls.txt`）。
- 规划 / 文档门禁：`pnpm plan:check`、`pnpm docs:links:check`、`pnpm audit:docs:check`、`pnpm lint:md:check` 通过。
- 源码扫描：CLI 与 service 无 `fetch` / 网络请求、无 `auth.api` / token 读取、无密码字段查询；`package.json` 未新增依赖。
- 独立审查：`security-guardian` 第 1 轮 Pass（2 warning + 3 suggest）；`code-reviewer` 第 1 轮 Pass（3 warning + 5 suggest）；warning / 可低成本关闭的 suggest 修复后补第 2 轮复核，记录见 §6。

## 5. 未覆盖边界与残余风险

- **未真实运行变更操作**：本切片只有只读盘点；禁用 / 启用、撤销会话、重置密码、删除 / 匿名化及登录阻断行为由 M10.1.2 / M10.1.3 实现并单独审计。
- **禁用状态持久化未落地**：当前 better-auth 基础 schema 没有 `disabled` 列，输出契约在列缺失时为 `false`；K1.2 增加持久化后需验证旧库迁移与读取一致性。
- **WAL 快照非事务一致 / 强杀残留**：运行中实例若持续写入，复制 `db + wal + shm` 的快照可能处于并发写入窗口；进程被强杀（SIGKILL）时权限受限临时目录可能残留含用户 / 会话元数据的副本。指南已提示低峰 / 停写运行、使用备份文件或事后清理 `caomei-user-inventory-*`；正常结束与复制 / 打开失败路径已测试清理，信号中断清理留待后续切片视需要补强。
- **未做完整 integrity_check**：只读盘点校验必要表 / 列并依赖查询失败回退；损坏或异常结构在查询阶段 fail-closed，但不会扫描全库完整性（避免大库耗时）。维护操作前请用 `pnpm db:backup` / 完整性检查。
- **文本输出控制字符边界**：文本模式已清洗 C0 / C1 / DEL（含 ANSI 转义）；Unicode bidi 控制字符未额外过滤，`--json` 输出由 JSON 转义，脚本消费建议使用 `--json`。
- **路径 / 邮箱语义边界**：路径与 `.env` 解析与既有脚本模式保持一致但未抽公共函数；邮箱大小写匹配在 JS 侧支持 Unicode，出现多个仅大小写不同的邮箱时必须改用用户 ID（fail-closed）；better-auth 实际注册会归一化小写邮箱，歧义主要防手工 / 导入数据。
- **不覆盖真实部署环境**：未读取真实数据库 / 任务 / 邮件 / token；WAL 并发、强杀与不同 SQLite 版本 / Windows 平台行为未实测，以合成 fixture 与 Linux 环境验证为准；CLI 进程级自动化冒烟仅手动验证 `--help` / 示例库 / 退出码，未入库 subprocess 用例。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-25-user-maintenance-cli/`（`tests.txt`、`controls.txt`、`help.txt`）。
- 代码：`server/services/users/maintenance.ts`、`scripts/user-maintenance.ts`、`package.json`。
- 测试：`tests/unit/scripts/user-maintenance.spec.ts`。
- 文档：`docs/guides/user-maintenance.md`、`docs/guides/deployment.md` §1.4.1、`docs/plan/todo.md` M10.1.1、`docs/design/04-roadmap.md` §14、`docs/standards/planning.md` §9。
- 审查记录：`artifacts/review-gate/2026-12-25-m10-k1-1.md`（gitignored，独立 code-reviewer 写入）；`artifacts/security/2026-12-25-user-maintenance-cli/security-review.md`（gitignored，独立 security-guardian 写入）。
