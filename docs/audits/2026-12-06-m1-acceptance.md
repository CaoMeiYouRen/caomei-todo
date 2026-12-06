# M1 验收记录

> 版本：v1.0 │ 日期：2026-12-06 │ 阶段：M1 核心 CRUD + 智能清单 + 搜索 + 同步 / 离线
> 关联：[里程碑 M1](../design/04-roadmap.md#4-m1-核心-crud--离线) · [需求与验收](../design/01-requirements.md) · [M1 归档](../plan/archive/todo-archive-phases-m1.md)

## 1. 结论

M1.1 – M1.4 与 M1.5 的导出 / 视觉基线已闭环；M1-A5（Thunderbird 实机）、M1-A8（Graph 迁移）、M1-A9（提醒抽查）与真机 / 远端 CI 仍存在阻塞或范围调整，按已知边界登记，不伪装为已验证。

## 2. 验证环境与命令

| 项目 | 结果 |
| --- | --- |
| `pnpm check` | 通过：AI 资产、ESLint、Stylelint、Markdown、typecheck、71 个单测、构建 |
| `pnpm test:e2e` | 42 passed / 11 skipped（Chromium-only、桌面-only 用例按项目跳过） |
| `pnpm test:visual` | 2 passed；壳层 48 张 + 管理页 12 张基线 |
| 横向溢出 e2e | 320 / 390 / 768 / 1024 / 1440 下关键页面 scrollWidth 不超出 |
| 数据 | 本地 SQLite + 测试账号 `admin@example.com` |

## 3. 验收对照

| 编号 | 结论 | 证据 / 说明 |
| --- | --- | --- |
| M1-A1 | 通过 | `tests/e2e/offline.spec.ts`：离线打开、离线新增、离线完成，恢复网络后 8 秒内同步且无重复 |
| M1-A2 | 通过 | `tests/unit/sync/sync-service.spec.ts`：同一 `opId` 二次提交返回 `duplicate`，version 不再变化 |
| M1-A3 | 通过 | 单测与 `tests/e2e/recurrence.spec.ts`：完成一次后仍为待办，dueAt / nextOccurrenceAt 推进 |
| M1-A4 | 通过 | `tests/unit/recurrence/recurrence.spec.ts`：America/New_York 春季 DST 保持本地 09:00；不存在时间顺延；秋季重复时间取第一次 |
| M1-A5 | 部分 | ICS 生成、全天 DUE、RRULE、转义与 75 字节折叠有单测；环境无 Thunderbird，未做客户端实机读取 |
| M1-A6 | 通过 | `tests/unit/export/export.spec.ts`：导出 → 替换导入后列表 / 任务 / 步骤 / 标签计数一致；非法引用被拒绝 |
| M1-A7 | 通过 | `tests/e2e/sort.spec.ts`：排序模式切换、拖拽重排、刷新后顺序持久化；Chromium / Firefox / WebKit 通过 |
| M1-A8 | 阻塞 | 未提供 Microsoft 个人账号授权与导出样本；`scripts/migrate-graph/` 未实现，按 P1 条件项登记 |
| M1-A9 | 部分 | 重复规则 7 组单测覆盖 DAILY / WEEKLY / BYDAY / COUNT / DST；提醒属于 M2，未做 10 条提醒抽查 |
| M1-A10 | 部分 | To Do P0 主路径已覆盖；视觉基线覆盖壳层与列表 / 搜索 / 设置 390 与 1440，管理页 320 / 768 / 1024 由溢出 e2e 覆盖；真机未验 |

## 4. P0 能力覆盖

- 列表 / 分组、颜色 / emoji、重命名、软删除与恢复。
- 任务标题、备注、重要、到期、计划时间块、我的一天、步骤、标签、重复规则。
- 智能清单：我的一天 / 重要 / 已计划 / 全部 / 已完成与侧栏计数。
- 搜索：标题、备注、步骤、标签、列表名；默认排除已完成。
- 排序：手动 / 到期 / 重要 / 字母 / 创建时间；手动模式拖拽持久化。
- 批量完成 / 删除 / 移动 / 加标签；回收站分页、恢复、清空。
- 快速添加解析日期、时间、`#标签`、`!重要`，解析失败回退纯标题。
- 增量同步与离线：Dexie 镜像、outbox 合并、3 秒轮询、冲突提示、会话离线回退。
- JSON / ICS 导出与 JSON 导入；设置页导出 / 导入入口；应用内快捷键。

## 5. 已知边界

1. **真机与远端 CI**：未执行真实 Windows / Android 设备验收；提交未推送，远端 Actions 未运行。
2. **Thunderbird**：环境未安装，M1-A5 仅有生成侧证据。
3. **Graph 迁移**：无 Microsoft 账号授权与真实导出样本，M1-A8 阻塞；不进入 M2 的前置条件之一仍未满足。
4. **提醒**：M1-A9 中提醒属于 M2，M1 只验证重复规则。
5. **离线范围**：任务创建 / 修改 / 完成 / 删除已入 outbox；步骤、标签绑定、批量操作与拖拽排序离线时明确提示不支持，不进入 outbox。
6. **冲突处理**：以服务端为准并显示冲突条数；未实现逐字段合并或冲突副本导出。
7. **视觉基线**：列表 / 搜索 / 设置覆盖 390 与 1440；320 / 768 / 1024 由溢出检查覆盖，未做逐像素基线。
8. **键盘快捷键**：仅应用内快捷键；不承诺系统级全局热键，设置页已说明。

## 6. 后续输入

- 提供 Microsoft 个人账号授权或导出样本后，补 Graph 只读工具与 M1-A8。
- 推送 master 并取得远端 CI 结论；执行真实 Windows / Android 验收。
- M2 开始前确认提醒规则的 10 条抽查样本。
