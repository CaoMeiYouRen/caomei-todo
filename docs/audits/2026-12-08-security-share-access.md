# 共享权限贯通安全专项审计（M5.1.2）

> 日期：2026-12-08 │ 范围：`server/services/lists/access.ts`、lists / tasks / steps / reminders / tags / batch / sync / search / calendar / trash / export 的可见性与写权限改造
> 项目等级：`normal` / `externalExposure=public`；本记录为鉴权与数据写入改动的专项审计，不替代 Review Gate。

## 1. 结论

- 结论：**Pass**（服务层；无 blocker；1 项 UI 视觉矩阵与跨用户 e2e 留待 M5.1.3 一并取证）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（权限服务 + 同步可见性；无新增外部入口）。
- 判定依据：改动集中在已有 API 的服务层；新增的只有离线横幅提示。

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 角色矩阵 | viewer 只读；editor 写任务 / 步骤 / 提醒 / 批量；owner 独占列表元数据与删除 | `tests/unit/lists/sharing-access.spec.ts` |
| 非成员隔离 | 列表、任务、步骤、提醒统一 404；角色不足 403 | 同上「editor 可读写、viewer 只读、非成员 404」 |
| 查询过滤 | 列表 / 任务 / 搜索 / 智能清单 / 日历 / 建议 / 回收站 / 导出按可见列表过滤 | 同上「共享列表出现在成员侧栏、搜索、智能清单、日历、建议与导出中」 |
| 同步可见性 | pull 只回本人或可见列表的变更；snapshot cursor 同口径 | 「成员能拉到其他成员在共享列表的变更，无关用户拉不到」 |
| 移除成员 | 移除后 pull 不再返回、离线写入 404 | 「成员被移除后离线写入被拒绝」 |
| 批量 | 每个任务与目标列表都要求 editor | 「批量操作要求每一条任务都可编辑」 |
| 信息泄露 | 共享列表对非 owner 隐藏分组名，按未分组展示 | `server/services/lists/index.ts#mapList` |
| 客户端提示 | 被拒离线改动进入 `rejections` 并持久化，横幅提示“已丢弃”，随后用服务端快照回滚本地镜像 | `composables/use-offline-sync.ts`、`layouts/default.vue`；`tests/e2e-sharing/sharing.spec.ts` |
| 视觉证据 | 320 / 390 / 768 / 1024 / 1440 × 亮暗，共享面板桌面 / 移动 | `docs/audits/2026-12-08-ui-sharing.md`、`artifacts/ui/2026-12-08-sharing/` |
| 邀请枚举 | 兑换按用户 + IP 限流 10 次/分钟，超限 429 且不消耗邀请码 | `server/utils/invite-rate-limit.ts`、`tests/unit/lists/invite-rate-limit.spec.ts`、e2e 429 用例 |
| 邀请写放大 | 每列表未使用邀请上限 10，超出返回 `invite_limit` | `tests/unit/lists/permissions.spec.ts`「未使用邀请码达到上限」 |
| 邀请清理 | 已用 / 已撤销 / 已过期邀请保留 30 天，锚点为 `COALESCE(used_at, revoked_at, expires_at, created_at)`，由提醒 tick 每分钟执行 | tick 单测「顺带清理保留期外的已用邀请码」、ADR-030、架构 §5.2 |
| 错误语义 | 邀请失败返回稳定 code（invalid / used / revoked / expired / limit / rate_limited） | 错误码用例 + `invite-rate-limit` |
| 成员 PII | 非 owner 看不到成员邮箱；成员变更写审计 | 单测「viewer 看不到成员邮箱」 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `change_log` 可见性 | 共享列表变更只对成员可见 | 新增 `list_id` 列，pull 与 cursor 均按 actor 或可见列表过滤 | 「成员能拉到共享变更、无关用户拉不到」 | — | fixed（verified） |
| F2 | 列表元数据 | editor 不能改名 / 删除列表 | owner-only 断言 | 「列表元数据与删除仅 owner 可操作」 | — | fixed（verified） |
| F3 | 被移除成员的离线写 | 返回结构化拒绝，客户端提示并可丢弃 | push 返回 rejected；客户端记录、回滚快照并展示横幅 | `tests/e2e-sharing/sharing.spec.ts` 真实双账号离线流程；`artifacts/ui/2026-12-08-sharing/rejection-*` | — | fixed（verified） |
| F4 | 共享任务标签 | editor 替换标签会清掉其他成员打的标签 | 现状按“整体替换”语义，可能移除创建者标签 | 代码审查 | M5.1.3 决定按成员隔离标签或提示覆盖 | deferred（复查条件：M5.1.3 任务详情） |
| F5 | AI / MCP 工具 | agent 只操作所属用户的列表 | 仍按 owner 过滤，未纳入共享 | `server/services/ai/*` | 共享列表与 agent 的组合不在 M5 范围 | 接受风险（复查条件：后续阶段评估） |
| F6 | 回收站物理清理 | 共享任务由 owner 清理，成员只读可见 | `clearTrash` 仅作用于本人列表；成员看到共享任务但清空不影响 | `server/services/trash/index.ts`；ADR-030 | 保持现状并在文档写明 | 接受风险（复查条件：出现成员清理需求） |
| F7 | JSON 整包导入 | 导出不含他人共享列表，导入可闭环 | JSON 导出默认本人列表；ICS 可选包含共享；`replace` 仅删本人列表 | `tests/unit/lists/sharing-access.spec.ts`「JSON 导出后 replace 导入可闭环」 | — | fixed（verified） |
| F8 | 提醒 ack | viewer 不能取消他人提醒投递 | ack 改为 editor 门槛，viewer / 非成员 404 | 「viewer 不能 ack 提醒投递，editor 可以」 | — | fixed（verified） |
| F9 | 共享指派 | 指派只能指向列表成员，移动 / 移除时一致清理 | 服务层 editor + 成员断言 + 条件 UPDATE；agent 指派保留 | 「共享指派」8 用例、e2e 指派流程 | 竞态负向用例待补 | fixed（verified；竞态复核条件见上） |
| F10 | 离线指派镜像 | 离线“分配给我”不能回落到全部任务 | `readLocalSmartTasks` 按当前用户过滤，无用户 ID 返回空 | 代码审查；离线断言待补 | 补离线读单测 | deferred（复查条件：补 fake-indexeddb 测试） |

## 4. 关键实测值

- `pnpm check` EXIT=0：51 文件 / 310 测试通过；lint / stylelint / lint-md / typecheck / build 全绿。
- 权限矩阵、成员管理、邀请限流 / 上限 / 分页 / 清理、列表载荷按接收者重算等新增用例全通过；既有 sync / calendar / export / batch / reminder 无回归。
- `change_log` 迁移后 pull 用例：成员可见共享变更、无关用户不可见。

## 5. 未覆盖边界与残余风险

- 三账号 e2e 已覆盖共享编辑、viewer 403、非成员 404、移除后离线写与横幅、兑换限流 429；未覆盖角色调整后的实时刷新。
- 成员被移除后仍依赖下一次写入 404 或本地刷新发现，未发送可见性事件。
- 视觉矩阵覆盖 5 档视口 × 亮暗；未覆盖 200% 缩放与 en-US。
- 未验证 Postgres / MySQL；`change_log.list_id` 索引为 SQLite 语法。
- 多实例下 SQLite 单写限制未变。

## 6. 证据路径

- 单测：[tests/unit/lists/sharing-access.spec.ts](../../tests/unit/lists/sharing-access.spec.ts)。
- 实现：[server/services/lists/access.ts](../../server/services/lists/access.ts)、[server/services/sync/index.ts](../../server/services/sync/index.ts)。
- 原始命令输出：`artifacts/security/2026-12-08-share-access/check.log`（gitignored）。
