# B44 随机边界测试数据生成器安全摘要（U1.1）

> 日期：2026-12-24 │ 范围：`shared/fixtures/boundary-fixture.ts` 纯函数生成器、`scripts/generate-boundary-fixture.ts` 本地 CLI、测试与文档
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。

## 1. 结论

- 结论：**Pass**（本地合成 fixture 生成器，不接触真实数据 / token / 网络 / 数据库）。
- audit-depth：`standard`。覆盖输入输出路径、文件覆盖保护、隐私边界、确定性与依赖面。
- 实现要点：固定 seed PRNG 生成通过 `exportPackageSchema` 校验的纯合成 `ExportPackage`；只写本地 JSON 与场景元信息；默认输出 gitignored `artifacts/fixtures/`；拒绝写入 `migration/`；无网络 / token / 数据库访问；不读取真实导出。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 数据边界 | 仅合成常量与 PRNG；不含真实任务 / 邮件 / token；不读取 `migration/` | 单测断言输出不含 token / migration 路径；源码无网络 / DB 调用 |
| 输出安全 | 默认在 gitignored `artifacts/fixtures/`；拒绝 `migration/`；导出文件或场景元信息任一已存在即拒绝覆盖；`--dry-run` 不写文件 | CLI 单测覆盖拒绝 `migration/`、重复输出与 dry-run |
| 确定性 | 同 seed 字节级可复现，不依赖当前时间 / 随机源 | 单测 `firstText === secondText` 与深比较 |
| Schema 有效性 | 输出通过 `exportPackageSchema.safeParse` | 生成器内校验 + 单测 |
| 测试隔离 | 临时目录写入并在 afterEach 清理；不读写真实数据 | `tests/unit/fixtures/boundary-fixture.spec.ts` |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `scripts/generate-boundary-fixture.ts` 输出路径 | 不得写入真实导出目录 | 已拒绝 `migration/` 路径；默认 gitignored artifacts | CLI 单测 `forbidden` 场景 | 保持；新增敏感目录时同步拒绝清单 | fixed / verified |
| `shared/fixtures/boundary-fixture.ts` 数据隐私 | 仅合成数据、无 token / 真实内容 | 仅使用内置标签 / 任务名模板与 PRNG；无环境变量 / 文件读取 | 源码审阅与单测字符串断言 | 保持 | verified |
| `scripts/generate-boundary-fixture.ts` 覆盖保护 | 不覆盖已有 fixture / 元信息 | 导出文件或场景元信息任一已存在即失败，避免静默覆盖 | CLI 单测重复运行返回 1 | 保持；如需强制覆盖可后续加显式 `--force` | fixed / verified |

## 4. 关键实测值

- 单测：`pnpm exec vitest run tests/unit/fixtures/boundary-fixture.spec.ts` → 1 文件 / 4 测试通过。
- 固定 seed `coverage` 默认生成 24 列表、4 分组、302 任务与 636 步骤；输出通过导出 schema（见单测）。
- CLI：`pnpm fixtures:boundary --seed demo --dry-run` 仅输出摘要；写出路径默认 `artifacts/fixtures/boundary-demo.export.json`。

## 5. 未覆盖边界与残余风险

- 生成器依赖 Node 文件系统写出本地文件；不处理磁盘满 / 权限失败回滚（写失败会直接返回错误；无部分提交保护，测试夹具可重新生成）。
- 步骤 ID 已改为全局递增序列，单测会校验所有实体 ID 唯一并实际调用 `importJsonPackage` 验证可导入；若未来新增实体类型需同步补充唯一性 / 引用断言。
- 未将生成器接入运行时 API / 上传路由；如需 API seeding 由测试自行读取导出包并调用现有 API。
- 仅覆盖合成的 schema 合法包；不承诺导入 app 所有业务校验规则（如自定义唯一名冲突），相关场景由导入 / UI 测试按需断言。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-24-boundary-fixture/`（`tests.txt`、`help.txt`、`controls.txt`）。
- 代码：`shared/fixtures/boundary-fixture.ts`、`scripts/generate-boundary-fixture.ts`、`package.json`。
- 测试：`tests/unit/fixtures/boundary-fixture.spec.ts`。
- 文档：`docs/guides/boundary-fixture.md`。
