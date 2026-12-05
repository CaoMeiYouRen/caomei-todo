# 文档规范

> 版本：v1.0 │ 日期：2026-12-06

## 1. 事实源

- 定位与范围：`docs/design/00-charter.md`。
- 需求与验收：`docs/design/01-requirements.md`，新增需求必须带编号、优先级、验收要点。
- 实现方式：`docs/design/02-architecture.md`。
- 决策理由：`docs/design/03-decisions.md`；架构变更先写 ADR，再改架构文档，再改代码。
- 排期：`docs/design/04-roadmap.md`。
- 组件库与 UI：`docs/design/06-*` / `docs/design/07-*` / `docs/design/08-*`。

同一事实只写一处；其他文档用相对链接引用，不复制大段正文。

## 2. 写作

- 标题层级不跳级；表格列数一致；代码块标语言。
- 链接用相对路径；跨文档锚点变更时同步所有引用。
- 中文文档使用中文标点；数字、单位、命令保持可复制。
- 变更事实时更新 `docs/design/03-decisions.md` 的“事实修正”表，不把过时说法留在正文。

## 3. 变更记录

- 需求变化：先改 `docs/design/01-requirements.md`，再改实现与测试。
- 架构变化：先写 ADR，再改 `docs/design/02-architecture.md`。
- 文档自身有版本与日期；同一轮多处修改时更新版本号与变更记录。
- 审计摘要落 `docs/audits/`；原始证据落 `artifacts/`（gitignored）。

## 4. 检查

```bash
pnpm lint:md:check
```

- 提交前必须通过 `lint-md`；链接与锚点在发布前人工或脚本复核。
- 不把未验证的推测写成结论；不确定的项放“待验证”并给验证方法。
