# caomei-todo 开发约定

> 本文件是项目级约定，补充全局 `~/.config/opencode/AGENTS.md`。冲突时以本文件的项目特有条款为准。
> 当前阶段：模板与 AI 基建已初始化（2026-12-06），应用骨架从 M0 开始；已落地的命令见 §2.1。

## 0. AI 资产与规范入口

- **唯一权威**：`AGENTS.md`；`CLAUDE.md` 与 `.github/copilot-instructions.md` 只做平台适配，不并列定义规则。
- **规范索引**：[docs/standards/index.md](docs/standards/index.md)。
- **技能 / 代理**：`.github/skills/`、`.github/agents/` 是上游 `CaoMeiYouRen/cmyr-skills-agents` 的快照，不手工改；更新用 `npx cmyr-template-cli ai-update -p .`。
- **项目覆盖**：`.ai/overrides/skills/`；只写项目差异，冲突时以覆盖层为准。
- **平台镜像**：`.claude/`、`.agents/`、`.opencode/` 指向 `.github/`，不手工维护副本。
- **协作流程**：[docs/standards/ai-collaboration.md](docs/standards/ai-collaboration.md)；**审计**：[docs/standards/audit.md](docs/standards/audit.md)。

## 1. 先读什么

- 改需求：先读 [立项文件](docs/00-charter.md) 与 [需求与验收](docs/01-requirements.md)。
- 改实现：先读 [技术架构](docs/02-architecture.md) 与 [决策记录](docs/03-decisions.md)。
- 改移动端 / 视觉：先读 [caomei-ui 评估](docs/06-caomei-ui-reevaluation.md) 与 [To Do 对标](docs/07-microsoft-todo-parity.md)。
- 排期：看 [里程碑](docs/04-roadmap.md)。
- 任何"文档说 A、代码做 B"的情况，先停下来确认，不要默默按代码走。

## 2. 技术栈约束

- Nuxt 4 + Vue 3 + TypeScript strict；禁止 `any` 逃逸。
- 组件库只用 `caomei-ui ^1.6.0`；**不引入 PrimeVue / Vant / Element Plus**。
- 样式用 SCSS + BEM / CSS 变量；**不使用 Tailwind / UnoCSS**。
- 状态用 Pinia；持久化以 IndexedDB（Dexie）为准。
- 校验用 Zod；API 入参与 MCP 入参共用 schema。
- ORM 用 TypeORM；一期只实现 SQLite，Postgres / MySQL 二期接入，实体与查询保持可移植；不写只有单一数据库支持的 SQL。
- 时间统一存 UTC ISO 文本；禁止在 SQL 里做时区转换。
- 主键用 UUIDv7；排序用整数间隙（步长 1024）。

### 2.1 常用命令

| 用途 | 命令 |
| --- | --- |
| 开发 | `pnpm dev` |
| 构建 / 预览 | `pnpm build` / `pnpm preview` |
| ESLint | `pnpm lint`（自动修复）/ `pnpm lint:check` |
| Stylelint | `pnpm lint:css`（自动修复）/ `pnpm lint:css:check` |
| Markdown | `pnpm lint:md`（自动修复）/ `pnpm lint:md:check` |
| 类型检查 | `pnpm typecheck` |
| 单元测试 | `pnpm test` / `pnpm test:coverage` |
| 全量质量门 | `pnpm check` |

## 3. 不可违反的规则

1. **提醒必须服务端算**，客户端不跑定时；发送前必须 claim。
2. **同一套重复规则引擎**：提醒、日历、ICS 导出不得各写一套。
3. **due 与 scheduled 分离**；不要把提醒时间写进 `due_at`。
4. **通知默认不露任务内容**；AI 快照默认脱敏。
5. **agent 不能直接把任务置为 done**；必须经过 `awaiting_human`。
6. **MCP server 不直连数据库**，只调用 REST API。
7. **备份必须用 `sqlite3 .backup` / `VACUUM INTO`**，禁止裸拷 WAL 数据库文件。
8. **不删除用户数据**：删除一律软删除 + 可恢复；物理清理走独立任务。
9. **不批量删除文件**；删除单个明确路径。
10. **未经用户要求不执行 `git push`**。
11. **桌面推送不承诺必达**：浏览器退出 / 休眠时允许延迟，必须有兜底通道与文案。
12. **不承诺系统级全局热键**：纯 PWA 只做应用内快捷键、manifest 快捷方式或可绑定的 URL。

## 4. 移动端与 caomei-ui

- caomei-ui 1.6.0 已提供 ActionSheet / Cell / List / Tabbar / NavBar / SearchBar / Picker / SwipeAction / PullRefresh / InfiniteScroll / DragSort / VirtualList / PinchZoom / Collapsible / Combobox、安全区与触摸密度；移动壳在应用层组装，不复制组件。
- 通用虚拟列表已由 `VirtualList` 提供；剩余缺口是日历事件视图、分组虚拟列表 + 拖拽、全屏 Dialog、ActionSheet 多档高度，先在应用层用现有原语组合。
- 判定"移动端刚需组件"的三条标准（全部满足才提上游）：
  1. 桌面形态在触屏上明显不可用；
  2. 没有现成替代（例如底部弹层可先用 `ActionSheet` / `Drawer position="bottom"`）；
  3. 在本应用至少 2 个高频页面复用。
- 满足条件时：先在 `caomei-ui` 提 issue / 需求，附使用场景与截图；不要在应用层先复制一套。
- 手势类（滑动、下拉刷新、拖拽）用库内 `SwipeAction` / `PullRefresh` / `DragSort`；仍保留可见按钮兜底；同一行不同时启用横滑与拖拽。
- 视觉以 [To Do 对标](docs/07-microsoft-todo-parity.md) 的语义与层级为准，不做像素复刻；设计阶段结论见 [UI 设计审计](docs/08-ui-design-audit.md)。

## 5. 质量门

以下命令必须全绿（当前已可用）：

```bash
pnpm lint:check
pnpm lint:css:check
pnpm lint:md:check
pnpm typecheck
pnpm test
pnpm build
```

- 提交前跑 `lint-staged` / husky；禁止 `--no-verify`。
- 核心逻辑必须有单测：RRULE / DST、occurrence 完成、claim、升级、同步冲突、ICS 映射、MCP 幂等。
- 关键路径必须有 Playwright 用例：登录、CRUD、离线、导出、冲突。
- 数据库变更必须有 migration；一期在 SQLite 上验证，二期再加 Postgres / MySQL 矩阵。

## 6. 提交与分支

- Conventional Commits：`feat` / `fix` / `docs` / `refactor` / `test` / `chore` / `perf` / `ci`。
- 一个提交一个逻辑变更；文档修正与代码实现分开提交。
- 提交消息用中文或用户使用的语言。
- 开始改动前检查 `git status` 与远程分支；有未提交改动或远程新提交先处理。
- 未经用户明确要求不得 `git push`；推送后监控 Actions，失败先修复再重试。

## 7. 文档维护

- 新增需求：先改 `docs/01-requirements.md`，带编号与验收要点。
- 架构变更：先写 ADR（`docs/03-decisions.md`），再改 `docs/02-architecture.md`。
- 事实变更：更新 `docs/03-decisions.md` 的"事实修正"表，不把过时说法留在正文。
- 文档之间用相对链接；不要复制大段内容造成多份事实源。

## 8. 安全与隐私

- 密钥只走环境变量；`.env` 不入库；日志脱敏。
- 密码 argon2id（或 scrypt）；token 只存哈希。
- 频道配置加密存储（AES-256-GCM）。
- MCP HTTP 必须鉴权、限流、可撤销；不允许匿名。
- AI 上下文默认排除附件正文与疑似密钥；成本可审计。
- Microsoft Graph 迁移工具只读、本机运行；token 与原始导出不入库、不提交；不把 Graph 作为运行时依赖。

## 9. 当前待办

- [x] Git 初始化与 `nuxt-latest-template` 项目骨架（2026-12-06）。
- [x] AI 基建：`.github/skills` / `.github/agents` 快照、平台链接、`.ai/overrides`、`docs/standards`（2026-12-06）。
- [ ] M0 应用骨架：本地账号、SQLite / TypeORM、PWA、Docker、基础布局（见 [里程碑](docs/04-roadmap.md) §3）。
- [ ] 按 [To Do P0 清单](docs/07-microsoft-todo-parity.md) 补齐需求与验收（已加入 FR-TASK-15 ~ 17、FR-UI-01 ~ 10、FR-SHARE-06/07；UI 审计修正已回写 FR-TASK-14、FR-UI-01/03/05 ~ 09）。
- [ ] 按 [UI 设计审计](docs/08-ui-design-audit.md) 的 finding 建立 M0 视觉基线并做渲染层复查（320 / 390 / 768 / 1024 / 1440 / 1920，亮 / 暗，200% 缩放）。
- [ ] 跑一次 Microsoft Graph 迁移 spike，确认个人账号与 `Tasks.Read` 可用（见 [迁移调研](docs/05-migration-microsoft-todo.md)）。
- [ ] 确认首用户创建方式与 `ALLOW_REGISTRATION` 默认值。
