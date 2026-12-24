# 随机边界测试数据生成器（B44 / U1.1）

> 日期：2026-12-24 │ 适用：本地 E2E / 视觉 / 性能夹具与边界回归；不依赖真实 Microsoft To Do 数据或 token。

## 1. 用途与边界

- 按固定 seed 生成合成 `ExportPackage`（符合 [`shared/validation/export.ts`](../../shared/validation/export.ts) 的 `exportPackageSchema`），用于验证 20+ 列表、长中英文名、多级计数（0 / 1 / 两位 / 三位）、分组与空分组、空清单、已完成列表、共享场景标记、多标签、多步骤与长备注等边界。
- 只在本地 / 测试生成，不作为运行时功能；不访问网络、不读取 `migration/` 或生产数据库、不包含任何真实任务、邮件、附件或 token。
- 输出默认写入 gitignored 的 `artifacts/fixtures/`；脚本拒绝写入 `migration/`；测试夹具命名固定为 `boundary-<seed>.export.json` 与 `.scenarios.json`。

## 2. 使用方式

```bash
# 默认 24 个列表，输出到 artifacts/fixtures/boundary-demo.export.json
pnpm fixtures:boundary --seed demo --dry-run
pnpm fixtures:boundary --seed demo

# 指定输出与列表数量（列表数量不少于 20）
pnpm fixtures:boundary --seed demo-2 --list-count 28 --out artifacts/fixtures/demo-2.json
```

- 同一 `--seed` 的导出 JSON 与场景元信息逐字节可复现；`--list-count` 最少 20。
- 导出 JSON 可直接用于现有 JSON 导入能力 / E2E 夹具；场景元信息 `<out>.scenarios.json` 提供 `emptyListIds`、`singleTaskListIds`、`twoDigitListIds`、`threeDigitListIds`、`groupedListIds`、`ungroupedListIds`、`emptyGroupIds`、`completedOnlyListIds`、`sharedListIds`、`longTitleTaskIds`、`multiTagTaskIds`、`noTagTaskIds`、`manyStepTaskIds` 与计数。
- 共享场景不在导出包内伪造所属 / 成员字段；测试可读取 `sharedListIds` 后通过项目分享 API 创建真实共享关系。

## 3. 覆盖矩阵

| 边界 | 覆盖 |
| --- | --- |
| 列表数量 | 默认 24（最少 20）；含分组、未分组与空分组 |
| 计数层级 | 0 条空清单、1 条清单、12 条（两位）与 105 条（三位）清单 |
| 长名称 | 119 字符长中文 / 英文清单名、480 字符中英文任务标题、420 字符步骤、4000 字符备注、接近 40 字符中英文标签 |
| 空态 / 已完成 | 空清单、空分组、全完成任务清单、混合完成 / 取消 / 阻塞 / 待验收状态 |
| 多标签 / 步骤 | 5 标签任务、3 标签任务、0 标签任务；最多 12 个步骤与长短步骤 |
| 时间 / 重复 | dueAt / scheduled / myDay / rrule 混合与空值 |
| 共享候选 | `scenarios.sharedListIds`（3 个列表）供 API 测试创建分享 |

## 4. 安全与维护

- 生成器为纯函数 + 本地 CLI；不读取环境变量中的 token、不发起 HTTP、不连接 SQLite；输出仅合成数据。
- 单测：`pnpm exec vitest run tests/unit/fixtures/boundary-fixture.spec.ts`（复现性、schema 校验、边界覆盖、CLI 写出 / 防覆盖 / 拒绝 `migration/`）。
- 相关计划：M9.3.1（U1.1）；未纳入的 UI 候选 B13 继续留 [Backlog](../plan/backlog.md)。
