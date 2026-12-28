# 当前阶段待办

> 版本：v18.8 │ 日期：2026-12-29
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../standards/planning.md)。

## 当前状态

**当前无进行中阶段。** M10 实例维护者 CLI 与测试基建已于 2026-12-26 验收通过并归档（6 / 6；M10.1 3 / 3 + M10.2 3 / 3）；验收见 [M10 验收](../audits/2026-12-26-m10-acceptance.md)，正文见 [M10 归档](./archive/todo-archive-phases-m10.md)。

- 2026-12-29 用户明确授权追加 2 项临时待办（按 [规划规范 §7 D](../standards/planning.md#7-中途发现事项) 不占阶段编号、不重开 M10），已完成：
  1. 用户 2026-12-29 授权 K1.3 匿名化 / 物理清理：`user:delete --anonymize`（`54a71ca`）与 `user:delete --purge`（`6628bfa`）；两阶段（先软删除）、默认 dry-run、`--apply --confirm --backup <path>`、事务回滚、审计与文件清理边界已落地；security-guardian / code-reviewer 均 Pass，见 [安全摘要](../audits/2026-12-29-security-user-maintenance-cleanup.md)。
  2. 用户 2026-12-29 授权 gotoHydrated 迁移：`6f97874` / `555a2fb` / `d99fab1` 三批迁移剩余裸 `goto` 首次交互与 reload 后等待；Review Gate 均 Pass，真实 Chromium 定向复跑通过，见 [E2E 清单](../standards/e2e-known-skips.md#5-ssr-hydration-与交互时机)。
- K1.3 默认路径仍为软删除（禁用 + 撤销会话 + 保留数据）；`--anonymize` / `--purge` 仅用于用户单独授权的清理场景，必须显式备份与确认。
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
- [K1.3 清理安全摘要](../audits/2026-12-29-security-user-maintenance-cleanup.md) · [E2E hydration 清单](../standards/e2e-known-skips.md#5-ssr-hydration-与交互时机)
- [规划规范](../standards/planning.md)
- [M10 路线图](../design/04-roadmap.md#14-m10-实例维护者-cli-与测试基建)

## 3. 追加临时待办（2026-12-29 用户授权）

| 条目 | 状态 | 提交 | 审计 / 证据 |
| --- | --- | --- | --- |
| K1.3 匿名化 / 物理清理（两阶段清理） | 已完成 | `54a71ca`、`6628bfa` | security R2/R3 Pass、code-reviewer R2/R3 Pass；见 [安全摘要](../audits/2026-12-29-security-user-maintenance-cleanup.md) |
| gotoHydrated 迁移（裸 goto 首次交互 + reload 等待） | 已完成 | `6f97874`、`555a2fb`、`d99fab1` | G1–G3 Review Gate Pass；Chromium 定向复跑；见 [E2E 清单](../standards/e2e-known-skips.md#5-ssr-hydration-与交互时机) |

> 两项均为 [规划规范 §7 D](../standards/planning.md#7-中途发现事项) 的用户授权追加，不占阶段编号；B26 后置与 K3–K7 候选未被上收。
