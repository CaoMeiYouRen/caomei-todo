# 审计记录

> 本目录存放**纳入版本控制**的审计摘要；原始截图、JSON、trace 与日志放 `artifacts/`（gitignored）。

## 命名

- UI：`YYYY-MM-DD-ui-<scope>.md`
- 安全：`YYYY-MM-DD-security-<scope>.md`
- 依赖：`YYYY-MM-DD-deps-<scope>.md`
- 架构 / 预研：`YYYY-MM-DD-arch-<scope>.md`

## 摘要至少包含

1. 结论：`Pass` / `Reject`。
2. audit-depth 与覆盖矩阵（视口 / 主题 / 语言 / 状态）。
3. findings：位置、期望、实际、证据、修复方向、状态。
4. 未覆盖边界与残余风险。
5. 证据路径（原始文件在 `artifacts/` 下的相对路径）。

设计阶段的样例见 [UI 设计审计](../design/08-ui-design-audit.md)。
