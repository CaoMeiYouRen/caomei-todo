# 当前阶段待办

> 版本：v2.0 │ 日期：2026-12-06
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../standards/planning.md)。M0 已归档，见 [M0 归档](./archive/todo-archive-phases-m0.md)。

## 当前状态

**当前进行中阶段：M1 核心 CRUD + 智能清单 + 搜索 + 同步 / 离线**（2026-12-06 启动；M0 已归档；M1.1–M1.4 闭环；M1.5 验收完成，Graph P1 / Thunderbird / 真机 / 远端 CI 遗留，见 [M1 验收](../audits/2026-12-06-m1-acceptance.md)）。

M0 遗留（作为 M1 已知边界，不新增 M1 条目）：

- 真实 Windows / Android 设备验收未执行。
- 远端 CI 未运行；以本地 `pnpm check` 为当前证据。
- 200% 真实浏览器缩放未执行，仅用 720px 视口代理。

### 阶段进度

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
| M1.1 领域模型与列表 / 任务 CRUD | 4 / 4 | 已闭环 | 9df2423 / 8f94889 / 51dcb98 / 9964a4a / c6d9499 / 25f832a | 通过 | 4 → 4 |
| M1.2 智能清单与查找 | 3 / 3 | 已闭环 | d5d4b2e / fa013e6 / eee9452 / cc79d1d / def54a8 | 通过 | 3 → 3 |
| M1.3 捕获与整理 | 3 / 3 | 已闭环 | 9f31cf9 / 87fa97d / d226868 / 24dd48f / b863ea5 / 9e7f0f5 / b1bc845 | 通过 | 3 → 3 |
| M1.4 重复 / 同步 / 离线 | 3 / 3 | 已闭环 | 9f750d3 / 3219c31 | 通过 | 3 → 3 |
| M1.5 导出 / 迁移 / 验收 | 3 / 4 | 验收完成（5.3 阻塞） | 727449c / 00fe933 / 772ce7a / c5c157e | 通过（条件项遗留） | 4 → 3 |

## M1 原子条目

### M1.1 领域模型与列表 / 任务 CRUD

- **M1.1.1 领域模型与 migration（P0）**
    - 目标：新增 `list_groups` / `lists` / `tasks` / `task_steps` / `tags` / `task_tags` / `task_occurrences` EntitySchema 与 migration；包含 owner、软删除、version、sort_order、due 与 scheduled 分离、my_day_on、rrule 字段。
    - 验收：空库冷启动建表；重复启动不重复 migration；任务可按 owner 隔离查询；`pnpm typecheck` / `pnpm build` 通过。
    - 交付物：`server/database/entities/`、`server/database/migrations/`、repository。
    - 依赖：M0 数据库与 better-auth。
- **M1.1.2 列表与分组 CRUD（P0）**
    - 目标：`GET/POST /api/lists`、`PATCH/DELETE /api/lists/:id`、分组 CRUD；首用户空库自动建默认“任务”列表；列表计数与排序。
    - 验收：列表可建 / 改 / 软删 / 恢复；按 owner 隔离；默认列表只建一次；分组折叠不丢数据。
    - 交付物：`server/services/lists/`、`server/api/lists/`、侧栏列表 UI。
    - 依赖：M1.1.1。
- **M1.1.3 任务与步骤 CRUD（P0）**
    - 目标：任务 CRUD（标题、备注、重要、状态、到期 / 计划时间块、my_day_on）；步骤增删改 / 勾选 / 排序；完成与取消完成。
    - 验收：到期与 scheduled 分开存；步骤完成不影响到期；同一任务步步骤顺序稳定；软删除后可恢复。
    - 交付物：`server/services/tasks/`、`server/api/tasks/`、`server/api/steps/`。
    - 依赖：M1.1.2。
- **M1.1.4 任务列表 / 详情 UI（P0）**
    - 目标：列表页接真实任务；底部连续添加；任务行完成 / 星标 / 到期 / 步骤计数 / 备注图标；详情面板快捷卡片、步骤内联添加、保存与删除。
    - 验收：CRUD 闭环；移动端单页头 + 详情独立页；320 / 390 / 1440 无横向溢出；键盘可达。
    - 交付物：`pages/index.vue`、`components/task/`、`components/TaskDetail*`。
    - 依赖：M1.1.3。

### M1.2 智能清单与查找

- **M1.2.1 我的一天与智能清单（P0）**
    - 目标：我的一天加入 / 移除与按日期查询；重要 / 已计划（逾期、今天、明天、以后）/ 全部 / 已完成；侧栏计数；已完成折叠。
    - 验收：跨天不再显示但保留历史；未完成回到全部任务；计数与查询一致；空清单状态可读。
    - 交付物：`server/services/smart-lists/`、`server/api/smart-lists/`、侧栏与列表页。
    - 依赖：M1.1.3。
- **M1.2.2 搜索（P0）**
    - 目标：任务标题、备注、步骤、标签、列表名搜索；默认排除已完成，可切换。
    - 验收：中文 / 英文关键词均可命中；结果可跳转任务或列表；空查询有提示。
    - 交付物：`server/api/search.get.ts`、`pages/search.vue`。
    - 依赖：M1.1.3。
- **M1.2.3 排序模式与已完成折叠（P0）**
    - 目标：手动 / 到期 / 重要 / 字母 / 创建时间；排序偏好按列表保存；与拖拽排序可切换；已完成默认折叠。
    - 验收：切换排序不改数据；刷新保持偏好；拖拽后手动顺序持久化。
    - 交付物：排序服务、`server/api/lists/[id]/sort`、列表页。
    - 依赖：M1.1.2 / M1.1.3。

### M1.3 捕获与整理

- **M1.3.1 标签 CRUD 与任务标签（P0）**
    - 目标：标签 CRUD；任务多标签；按标签筛选；标题 `#tag` 可识别。
    - 验收：标签按 owner 隔离；同标签不重复创建；任务删除后标签仍可复用。
    - 交付物：`server/services/tags/`、`server/api/tags/`、任务详情标签 UI。
    - 依赖：M1.1.3。
- **M1.3.2 快速添加与自然语言（P0）**
    - 目标：底部添加行连续创建；解析 `明天下午 3 点 交周报 #工作 !重要`；解析失败退化为纯标题。
    - 验收：日期 / 时间 / `#列表` / `!重要` 至少各一条用例；解析结果在创建前可预览（P1 高亮不做）。
    - 交付物：`shared/quick-add/`、添加行组件、测试。
    - 依赖：M1.1.3 / M1.3.1。
- **M1.3.3 批量操作与回收站（P0）**
    - 目标：多选完成 / 删除 / 移动 / 加标签；软删除与回收站恢复；删除列表说明任务进回收站。
    - 验收：批量操作幂等；恢复后数据完整；回收站可分页 / 清空（清空需二次确认）。
    - 交付物：`server/api/batch/`、`pages/trash.vue`、多选 UI。
    - 依赖：M1.1.3 / M1.3.1。

### M1.4 重复 / 同步 / 离线

- **M1.4.1 RRULE 与 occurrence 完成（P0）**
    - 目标：RRULE + 时区 + DST；完成本次只推进到下一次；跳过本次；结束重复。
    - 验收：10 条规则抽查；春季 DST 时间不偏移；`task_occurrences` 唯一约束生效。
    - 交付物：`shared/recurrence/`、`task_occurrences`、测试。
    - 依赖：M1.1.1。
- **M1.4.2 增量同步（P0）**
    - 目标：`change_log`、`/api/sync/pull`、`/api/sync/push`、`opId` 幂等、版本冲突。
    - 验收：飞行模式新增 / 修改 / 完成，恢复后 30 秒内同步且不重复；同 `opId` 两次只产生一条。
    - 交付物：`server/services/sync/`、`server/api/sync/`、迁移。
    - 依赖：M1.1.3。
- **M1.4.3 离线镜像与 outbox（P0）**
    - 目标：Dexie 镜像列表 / 任务 / 步骤 / 标签；outbox 自动重试；冲突提示与恢复。
    - 验收：断网打开不白屏；离线完成恢复后不丢；冲突提示可读；清理已同步操作。
    - 交付物：`app/db/` / `composables/useOffline*`、同步状态 UI。
    - 依赖：M1.4.2。

### M1.5 导出 / 迁移 / 验收

- **M1.5.1 JSON 导出 / 导入（P0）**
    - 目标：全量导出 / 导入列表、任务、步骤、标签；带 schema 版本与校验。
    - 验收：导出 → 清库 → 导入后计数一致；非法文件拒绝并说明原因。
    - 交付物：`server/api/export/json`、`server/api/import/json`、测试。
    - 依赖：M1.1.3 / M1.3.1。
- **M1.5.2 ICS VTODO 导出（P0）**
    - 目标：DUE / RRULE / VALARM / PRIORITY / STATUS；时区与全天日期正确。
    - 验收：Thunderbird 可读取；时间不偏移；重复规则可展开。
    - 交付物：`server/services/export/ics.ts`、`/api/export/ics`、测试。
    - 依赖：M1.4.1。
- **M1.5.3 Graph 只读迁移工具（P1，条件触发）**
    - 目标：读取清单 / 任务 / 步骤 / 分类 / 重复 / 提醒 / 附件；输出原始 JSON + 规范化导入包 + 警告。
    - 验收：真实个人账号 `Tasks.Read` 可导出；不可得字段列入报告；token 不入库。
    - 交付物：`scripts/migrate-graph/`、导入包 schema、报告。
    - 依赖：用户提供 Microsoft 账号授权；未授权时仅实现离线样本解析。
- **M1.5.4 M1 验收与视觉基线（P0）**
    - 目标：M1-A1 ~ A10 逐项验收；任务行 / 详情 / 列表头 / 搜索 / 回收站视觉基线；更新路线图与归档。
    - 验收：P0 清单通过；离线 / 同步 / 重复 / ICS 证据完整；真机与远端 CI 遗留显式登记。
    - 交付物：`docs/audits/2026-12-*-m1-acceptance.md`、`tests/visual/`、`todo-archive`。
    - 依赖：M1.1 ~ M1.5 其余条目。

## 相关文档

- [阶段路线图索引](./roadmap.md)
- [Backlog](./backlog.md)
- [规划规范](../standards/planning.md)
- [里程碑 M1](../design/04-roadmap.md#4-m1-核心-crud--离线)
