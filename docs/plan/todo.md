# 当前阶段待办

> 版本：v18.7 │ 日期：2026-12-26
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../standards/planning.md)。

## 当前状态

**当前无进行中阶段。** M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收通过并归档（6 / 6；M10.1 3 / 3 + M10.2 3 / 3）；验收见 [M10 验收](../audits/2026-12-26-m10-acceptance.md)，正文见 [M10 归档](./archive/todo-archive-phases-m10.md)。

- K1.3 匿名化 / 物理清理未授权：`user:delete` 仅软删除（禁用 + 撤销会话），`--purge` / `--anonymize` 明确拒绝；后续物理清理需用户单独授权、先备份并明确保留策略，详见 [M10 验收](../audits/2026-12-26-m10-acceptance.md)。
- 下阶段候选（K3–K7、B26 后置等）仍为未授权候选，未登记、未启动；K3–K7 见 [2026-12-25 下一阶段规划草案](./drafts/2026-12-25-next-stage-planning.md)，环境类 / 真机与 B26 继续留 [Backlog](./backlog.md)。
- B13 / B36 / B37 / B38 已随 M10 闭环，不再留 Backlog；M9 及之前阶段已归档，见 [待办归档](./todo-archive.md)。
- 阶段索引见 [阶段路线图索引](./roadmap.md)。

## 1. 下阶段候选（未授权）

- 下一阶段候选与未授权项见 [2026-12-25 下一阶段规划草案](./drafts/2026-12-25-next-stage-planning.md)（M10 已验收归档；K3–K7 仍为未授权候选，不自动启动）。
- 规划规范见 [规划规范](../standards/planning.md)；Backlog 见 [Backlog](./backlog.md)。

## 2. 相关文档

- [阶段路线图索引](./roadmap.md)
- [Backlog](./backlog.md)
- [待办归档](./todo-archive.md)
- [M10 验收](../audits/2026-12-26-m10-acceptance.md) · [M10 归档](./archive/todo-archive-phases-m10.md)
- [规划规范](../standards/planning.md)
- [M10 路线图](../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)
