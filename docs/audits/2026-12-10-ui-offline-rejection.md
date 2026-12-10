# 离线拒绝横幅 UI 专项审计

> 日期：2026-12-10 │ 范围：被移除成员离线写被拒后的横幅、返回入口与 320 / 390 布局
> 审计依据：[审计规范 §2](../standards/audit.md)。

## 1. 结论

- 结论：**Pass**（仅列表访问失效显示返回入口；320 / 390 无溢出、不遮挡主操作）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（状态分支 + 两档移动视口 + 亮暗）。

| 视口 | 亮色 | 暗色 | 结论 |
| --- | --- | --- | --- |
| 320 × 700 | zh / en 截图 + 溢出 + 遮挡量测 | 同左 | 无横向滚动；不与底部导航重叠 |
| 390 × 844 | zh / en 截图 + 溢出 + 遮挡量测 | 同左 | 同上 |
| 1440 × 900 | 真实离线 e2e | — | 返回后 URL `/lists` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | 横幅按钮 | 仅列表已不可见且 403 / 404 时显示 | 初版对全部 403/404 显示，仍可访问列表也会被清理 | 单测「列表仍可见时 403/404 不触发整列表清理」 | 可见性优先判断 | fixed（verified） |
| F2 | 点击返回 | 导航到 `/lists` 且不再显示被移除列表 | 初版列表缓存非强制刷新，仍显示旧列表 | e2e 断言 URL `/lists` 与列表名消失 | 返回前 `refresh(true)`，revision 变化强制刷新 | fixed（verified） |
| F3 | 队列清理 | 仅清目标列表，其他列表保留；>100 条多批后成立 | 初版无隔离断言 | e2e 冻结网络后注入目标 / 其他列表条目，点击后目标 0、其他 1 | `discardOutboxForLists` 按 listId 过滤 | fixed（verified） |
| F4 | 非权限拒绝 | 不显示返回入口 | 初版未区分 | e2e 注入 `invalid` 断言按钮数量 0 | 仅不可见列表的 403 / 404 | fixed（verified） |
| F5 | 320 / 390 | 横幅不与主操作重叠 | 初版无证据 | zh / en 亮暗截图 + 溢出 + 与底部导航矩形不相交 | 沿用 banner flex-wrap | fixed（verified） |
| F6 | `use-offline-sync` | 丢弃队列与飞行中的 push 不能互相覆盖 | 初版可并发改写 outbox | 代码审查 | 上报与丢弃共用串行锁；结果写入前确认条目仍在队列 | fixed（2026-12-10，verified：`rejection.spec.ts` 串行执行器 2 例） |
| F7 | 旧队列条目 | 只有 `payload.listId` 时也要能定位列表 | 初版只看 `entry.listId` | 代码审查 | `outboxEntryListId` 兼容两种形态 | fixed（verified：3 例） |

## 4. 关键实测值

- 320 / 390 zh / en 亮暗：`documentElement.scrollWidth - innerWidth ≤ 1`，横幅与 `.app-tabbar` 矩形不相交。
- e2e：离线完成 → 被移除 → 重连 → 横幅出现；冻结网络后补目标 2 条、其他列表 1 条；点击返回后目标 0、其他 1，横幅消失并回到 `/lists`。

## 5. 未覆盖边界与残余风险

- 真机触屏与系统返回手势未验证。
- 多列表同时失效时一次性清理全部失效列表，未提供逐项确认。
- 旧队列条目现在按 `payload.listId` 兼容匹配；仍无法定位列表的拒绝会在横幅里单独提示「已在本机丢弃」。

## 6. 证据路径

- 截图：`artifacts/ui-check/offline/`（gitignored）
- e2e：`tests/e2e-sharing/offline-rejection.spec.ts`、`tests/e2e/offline-rejection-ui.spec.ts`
- 单测：`tests/unit/offline/rejection.spec.ts`
- 审查记录：`artifacts/review-gate/2026-12-10-m6-2-2.md`（gitignored）
