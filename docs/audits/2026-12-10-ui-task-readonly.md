# viewer 任务详情只读 UI 专项审计

> 日期：2026-12-10 │ 范围：`/tasks/:id`、列表内嵌详情、移动端详情；viewer 角色
> 审计依据：[审计规范 §2](../standards/audit.md)。

## 1. 结论

- 结论：**Pass**（viewer 无任何可编辑入口；editor / owner 行为不变；320 / 390 / 1440 无溢出）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（角色矩阵 + 桌面 / 移动 + 亮暗；en-US 由通用 i18n 覆盖）。

| 视口 | viewer 只读 | editor 可编辑 | 结论 |
| --- | --- | --- | --- |
| 320 × 700 亮 / 暗 | 截图 + 可编辑输入计数 0 | — | 无溢出 |
| 390 × 844 亮 / 暗 | 截图 + 计数 0 | — | 无溢出 |
| 768 × 1024 亮 / 暗 | 截图 + 计数 0 | — | 无溢出 |
| 1440 × 900 亮 / 暗 | 截图 | 标题输入 / 删除入口可见 | 正常 |
| 列表内嵌详情 | 只读 | 可编辑 | 正常 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | 详情标题 / 完成 / 星标 | viewer 无输入与按钮 | 初版全部可见（before 见审查记录） | e2e `/tasks/:id` viewer 断言 title input / star / complete 为 0 | 条件渲染只读文本与静态勾选 | fixed（verified，after 证据） |
| F2 | 步骤 / 标签 / 备注 | viewer 无编辑入口 | 初版有输入框与添加表单 | e2e 断言 `.step-add` / `.tag-add` / `textarea` 为 0 | 只读时渲染文本，隐藏表单 | fixed（verified） |
| F3 | 提醒 / 附件 | 可查看，不可编辑 | 初版有编辑与上传 | 组件 `readonly` 隐藏操作，保留列表与下载 | 传 `:readonly` | fixed（verified） |
| F4 | 服务端兜底 | viewer 直接写 403 | 既有实现 | e2e PUT 403 | — | fixed（verified） |
| F5 | 移动端 | 无隐藏可编辑输入 | 初版同桌面可编辑 | 390 视口断言可编辑输入 0 | 同一只读分支 | fixed（verified） |
| F6 | 只读说明 | 显示角色说明 | 初版无提示 | 截图 `.task-detail__readonly` | 增加只读横幅 | fixed（verified） |

## 4. 关键实测值

- 320 / 390 / 768 / 1440 亮暗：`scrollWidth - innerWidth = 0`，可编辑输入计数 0，只读横幅可见。
- 列表内嵌详情（`/lists/:id` 选中任务）与 owner 详情均已在 e2e 中断言只读 / 可编辑分支。
- editor：标题输入、删除按钮可见；列表内嵌详情保持可编辑。

## 5. 未覆盖边界与残余风险

- 真机 Safari 未复核。
- 共享列表内 viewer 直接深链 `/lists/:id?task=` 与 `/tasks/:id` 共用组件，已覆盖后者。

## 6. 证据路径

- 截图：`artifacts/ui-check/readonly/`（gitignored）
- e2e：`tests/e2e-sharing/readonly.spec.ts`
- 审查记录：`artifacts/review-gate/2026-12-10-m6-2-1.md`（gitignored）
