# 审计规范

> 版本：v1.0 │ 日期：2026-12-06
> 通用方法见全局 `security-guardian` / `ui-validator`；项目差异见 `.ai/overrides/skills/`。

## 1. 项目声明

| 项 | 值 |
| --- | --- |
| `tier` | `normal` |
| `externalExposure` | `public`（公网 PWA + 自托管 API） |
| 安全审计 | 依赖告警持续；发布前一次专项；高风险改动即时 |
| UI 审计 | 设计阶段先审；页面 / 组件新改后一次专项；发布前一次 |
| 证据目录 | 摘要 `docs/audits/`；原始证据 `artifacts/`（gitignored） |

`tier=important` 需要用户确认后才能升级；当前不声明。

## 2. UI 审计

- 设计阶段：任何 UI 设计文档进入实现前，先做一次设计阶段审计，检查方向性错误（快捷键、窄屏信息优先级、对比度、壳层结构、主内容截断）。
- 实现阶段：以真实浏览器渲染为准；无截图 / 计算样式 / a11y 证据不得判 `Pass`。
- 覆盖至少：320 / 390 / 768 / 1024 / 1440，亮 / 暗；涉及 i18n 时覆盖 zh-CN / en-US 长文案；另查 200% 缩放。
- 设计审计样例见 [UI 设计审计](../design/08-ui-design-audit.md)。

## 3. 安全审计

- 覆盖：本地账号、API 写入、MCP HTTP、提醒 claim、SQLite 备份、频道密钥、Graph 迁移工具、依赖与 Actions。
- 发布前确认：无 critical / high 未处置；密钥未入库；日志无敏感字段；备份命令可恢复。
- 发现漏洞先研判影响面与可达性，再给修复与复验；不以版本号变化代替验证。

## 4. 门禁与闭环

- blocker 必须修复；warning 必须修复或登记例外（原因、载体、复查条件）。
- `fixed` 只表示代码已改；`verified` 必须有受影响矩阵的 before / after 证据。
- 审计摘要必须写：结论、深度、覆盖矩阵、finding 状态、关键实测值、未覆盖边界、证据路径。
- Review Gate 必查项：审计摘要中的规划进度数字（如 `todo M10.x（x / N）`）与证据计数须与 `docs/plan/todo.md` 及实际测试输出对账，由 `scripts/check-audit-docs.mjs` 校验并保留负例测试。
- 发布前审计未通过时，不触发 Release。
