# Backlog

> 版本：v1.14 │ 日期：2026-12-19
> 只承载**尚未获得启动授权**的候选；准入、双轴与上收规则见 [规划规范](../standards/planning.md)。已进入当前阶段的条目不在本文件复写。

## 短期候选

| 编号 | 候选 | 重要 | 紧急 | 建议 | 依据 / 触发 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| B03 | 真机验收（iOS `dvh` / 软键盘 / Android 触摸惯性 / 拖拽 / 捏合） | 4 | 3 | 计划 | caomei-ui 1.6.0 仍无真机证据；M0 起应补 | 待决策 |
| B08 | 分组虚拟列表 + 拖拽组合 | 3 | 2 | 暂缓 | `VirtualList` 与 `DragSort` 无组合保证 | 待决策 |
| B09 | ActionSheet 多档高度 | 2 | 1 | 暂缓 | 当前固定 `min(90dvh, 420px)`；用 Drawer 自定义 | 待决策 |
| B10 | 全屏 Dialog | 2 | 1 | 暂缓 | caomei-ui 仍由使用方实现；移动端优先页面 / Drawer | 待决策 |
| B13 | en-US 文案与长文案回归 | 3 | 2 | 计划 | 一期 zh / en；M5 同步，M0 先保证不溢出 | 待决策 |
| B15 | SQLite 跨机器备份 / 恢复演练 | 4 | 2 | 计划 | 架构约束：必须 `.backup` / `VACUUM INTO`；本机恢复 CLI 由 M6.3.1 承接，跨机器演练仍待环境 | 待决策 |
| B16 | CalDAV VTODO | 2 | 1 | 暂缓 | 2026-12-07 用户裁定 M4 本轮不做；保留候选，重启需另立门槛 | 待决策 |
| B17 | M2 遗留：72 小时提醒 soak 与部署观测 | 4 | 2 | 计划 | M2 G-M2-1；需要可长期运行实例与 `CRON_SECRET` | 待决策 |
| B18 | M2 遗留：真实桌面 Chrome Web Push 与真机锁屏到达 | 4 | 2 | 计划 | M2 G-M2-2；容器 Chrome 无系统通知服务 | 待决策 |
| B19 | M2 遗留：真实外部通道实发 | 3 | 2 | 暂缓 | M2 G-M2-5；用户暂不提供凭据 | 待决策 |
| B21 | M3 遗留：真实 MCP 宿主联调（Claude Desktop / Cursor） | 3 | 2 | 计划 | M3 只用官方 SDK e2e；真实宿主验证工具发现与鉴权 | 待决策 |
| B22 | 真实 LLM 运行时与多模型路由 | 3 | 2 | 暂缓 | M3 只记录运行与成本；路由 / 降级不在范围 | 待决策 |
| B23 | 多实例限流与审计分页 | 3 | 1 | 暂缓 | 当前限流为进程内；多实例需共享计数 | 待决策 |
| B24 | AI 验收空队列 / 驳回弹窗视觉基线 | 2 | 1 | 计划 | M3 只覆盖有内容卡片；本项仅剩空队列与驳回弹窗，200% 缩放已转 M6.4.3 | 待决策 |
| B25 | iOS 主屏真机验收与通知能力 | 4 | 2 | 计划 | 2026-12-07 用户裁定 M4 本轮不做 iOS 专项；M4-A3 顺延 | 待决策 |
| B26 | 提醒投递记录分页 | 2 | 1 | 暂缓 | 2026-12-07 用户提出后续分页；当前 UI 限高滚动，API 最多返回 20 条 | 待决策 |
| B27 | M4 遗留：第三方客户端 ICS 验收（G-M4-1） | 4 | 2 | 计划 | M4.2.3 / M4-A1；需用户在 Thunderbird 或 Apple 提醒导入核对 | 待决策 |
| B36 | E2E 工作流漂移机检 | 3 | 2 | 计划 | 周回归与 `e2e.yml` 重复手抄浏览器安装 / 字体 / 性能预算，已连续两轮漂移（run 48779416935、48612372056）；建议脚本校验 `pnpm exec` + 单项目过滤 + CJK 字体 + 预算 env，并覆盖 `test.yml` e2e-smoke 的字体缺口 | 待决策 |
| B37 | E2E hydration 等待推广 | 3 | 2 | 计划 | 59 处 `goto`、约十余处首发即交互；判据：完整文档加载 + 首个动作依赖客户端监听 / `onMounted` 状态 + 无同步屏障。建议升级为 `gotoHydrated` 或 fixture 后分批迁移，不全库无脑套用 | 待决策 |
| B38 | 实例维护者 CLI：用户列表 / 禁用 / 重置密码 / 删除 / 撤销会话 | 4 | 3 | 计划 | FR-DATA-05 要求无 SMTP 时提供 CLI 重置密码；当前只有 `user:create`，账号恢复、清理与禁用需直接改库 | 待决策 |
| B39 | 最小管理后台（用户 / 实例元数据） | 3 | 2 | 暂缓 | 当前自托管可信用户、数据按 `user_id` 隔离；仅开放注册或多人托管时评估；只做用户状态与实例配置，不读任务正文、不做 impersonation | 待决策 |
| B40 | 邮件服务与账户自助（邮箱验证 / 改邮箱 / 找回密码） | 3 | 2 | 暂缓 | 个人中心目前只显示邮箱验证状态；无 SMTP 无法完成验证、改邮箱与找回密码；触发条件：公开注册或非技术用户自助恢复 | 待决策 |
| B41 | 设置页非 auto 主题整页加载 hydration mismatch | 2 | 2 | 暂缓 | 2026-12-16 UI 审计发现：localStorage 主题在 hydration 前写入客户端状态，SSR 仍渲染“跟随系统”，整页加载 `/settings` 时控制台报 hydration mismatch；`auto` 主题无报错，侧栏改动无关 | 待决策 |
| B42 | master 镜像发布恢复（Docker Hub 登录 401） | 5 | 5 | 立即 | 2026-12-19 `Publish Docker Image` run 50478907058：Build (amd64) `Login to Docker Hub` 401 失败，Build (arm64) 成功、merge 跳过；最新 master 未发布，需复核 `DOCKER_USERNAME` / `DOCKER_PASSWORD` 后复跑（见 [M7 验收](../audits/2026-12-19-m7-acceptance.md) §5） | 待决策 |
| B43 | CodeQL 安全告警复扫关闭（#2 high ReDoS、#4 medium workflow permissions） | 5 | 5 | 立即 | 2026-12-19 Code Scanning open：#2 `js/polynomial-redos`（`security_severity_level=high`，`packages/mcp-server/src/api.ts:93`）与 #4 `actions/missing-workflow-permissions`（medium，`docker.yml`）；本地已逐字符去尾斜杠、补顶层 permissions 并补单测，未 push，待推送后复扫确认关闭（见 [M7 验收](../audits/2026-12-19-m7-acceptance.md) §5） | 待决策 |

> B38–B40 来自 2026-12-15 管理员定位评估：当前不做应用内管理员，先补实例维护者 CLI；最小后台仅在开放注册或多人托管时评估。B40 承接个人中心暂缓的邮箱 / 找回密码能力。
> B41 来自 [个人中心反馈 UI 审计](../audits/2026-12-16-ui-profile-feedback.md)，与侧栏 / 个人中心改动无关，留待后续独立处理。
> M7 已于 2026-12-19 收口归档（16 / 16；附 2 项遗留：发布运行阻塞、CodeQL 复扫）；未完环境类验收见 B03 / B15 / B17 / B18 / B19 / B25 / B27，发布恢复见 B42，CodeQL 告警复扫见 B43，见 [M7 验收](../audits/2026-12-19-m7-acceptance.md)。
> B14 已于 2026-12-12 完成 caomei-ui 1.7.0 升级；完整视觉基线 5/5 通过，见 [审计摘要](../audits/2026-12-12-ui-caomei-ui-1.7.md)。
> B01 / B20 / B32–B35 已上收至 M7 并随 [M7 归档](./archive/todo-archive-phases-m7.md) 归档，不在本文件复写。
> B12（MCP server）已随 M3 归档，正文见 [M3 归档](./archive/todo-archive-phases-m3.md)。
> B28 / B29 / B30 / B31 已随 M6 收口，正文见 [M6 归档](./archive/todo-archive-phases-m6.md)。

## 长期主线

| 主线 | 说明 | 当前状态 |
| --- | --- | --- |
| caomei-ui 上游反馈 | 分组虚拟列表、ActionSheet 多档、日历事件视图等组合缺口；命中三条标准再提 issue | 观察 |
| 真机与跨端矩阵 | iOS / Android / Windows 三端关键路径与手势、通知到达率 | 未开始 |
| 性能与包体预算 | 首屏、长列表、MCP / AI 成本与镜像体积 | 未开始 |

## 已决策但尚未登记

暂无。

## 冻结 / 不做

- Microsoft 365 集成：Outlook 标记邮件、Planner“分配给我”、Cortana、多账号切换。
- 像素级复刻 To Do、官方主题图片库、系统级全局热键。
- 自建第二套组件库、第二套状态管理或第二套校验层。

## 相关文档

- [当前阶段待办](./todo.md)
- [阶段路线图索引](./roadmap.md)
- [规划规范](../standards/planning.md)
- [立项文件 §3 退出条件](../design/00-charter.md)
