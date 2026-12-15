# caomei-todo 需求与验收

> 版本：v1.6 │ 日期：2026-12-15 │ 关联：[立项文件](00-charter.md) · [技术架构](02-architecture.md) · [里程碑](04-roadmap.md) · [迁移调研](05-migration-microsoft-todo.md) · [To Do 对标](07-microsoft-todo-parity.md) · [UI 设计审计](08-ui-design-audit.md)
> 本文是需求的单一事实源。需求编号在实现、测试与提交信息中复用。

## 1. 术语

| 术语 | 含义 |
| --- | --- |
| 列表（List） | To Do 的清单，任务的容器 |
| 任务（Task） | 最小可执行项 |
| 步骤（Step） | 任务下的一层 checklist，不参与提醒与到期计算 |
| 到期（due） | 截止时间，硬约束，参与逾期判定与提醒 |
| 计划时间块（scheduled） | 打算做这件事的时间段，软约束，可为空 |
| 发生（Occurrence） | 重复任务在某一次重复中的实例 |
| 责任人（owner） | 人类负责人；提醒的接收者 |
| Agent | 非人类执行者，独立 principal，通过 MCP 读写任务 |
| 验收（Acceptance） | 结构化完成标准，供 agent 自检与人类复核 |

## 2. 需求来源映射

| 来源 | 采纳的需求 | 备注 |
| --- | --- | --- |
| 《自研 To Do 替代品》 | 服务端提醒、claim 幂等、RRULE + 时区、离线队列、MCP 7 工具、CalDAV 分级 | 技术形态的主要来源 |
| 《替代方案》 | 背景事实、候选对比、退出条件、迁移与双写、AI 调用分级 | 只保留结论，不复刻对比表 |
| 《立项文件 v1.0》 | 定位、目标、非目标、数据模型、9 个设计决策、成功判据 | 本版逐条拆成可验收需求 |
| 《三个联动设计评估》 | due / scheduled 分离、日历三档、推送三层、AI assignee 7 点 | 作为 FR-REM / FR-CAL / FR-AI 的依据 |

## 3. 角色与权限

| 角色 | 列表权限 | 任务权限 | 备注 |
| --- | --- | --- | --- |
| owner（人类） | 管理成员、删除列表 | 全部 | 默认创建者 |
| editor（人类） | 读写任务 | 增删改、完成 | 不能管理成员 |
| viewer（人类） | 只读 | 只读 | 不能改状态 |
| agent | 按授权范围 | 读、写、提交待验收；不能直接完成，不能改成员 | 独立 token 与审计 |
| 系统任务 | 不适用 | 只处理提醒与导出 | 使用内部密钥，不暴露公网 |

## 4. 功能需求

优先级：**P0** = M0–M2 必须；**P1** = M3/M4；**P2** = M5 或以后。

### 4.1 列表与任务

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-TASK-01 | 列表 CRUD、分组、颜色与图标 | P0 | 新建 / 重命名 / 删除 / 恢复；分组可折叠 |
| FR-TASK-02 | 任务 CRUD：标题、备注、重要、到期、计划时间块 | P0 | 到期与计划时间块分开存、分开显示 |
| FR-TASK-03 | 步骤（一层 checklist） | P0 | 增删改、勾选、排序；不影响任务到期 |
| FR-TASK-04 | 标签 | P0 | 标签 CRUD；任务多标签；按标签筛选 |
| FR-TASK-05 | 我的一天 | P0 | 手动加入 / 移除；按日期查询，跨天不再显示但保留历史；未完成项回到全部任务，并在次日建议中出现；不做物理清空 |
| FR-TASK-06 | 智能清单 | P0 | 我的一天 / 重要 / 已计划（逾期、今天、明天、以后）/ 全部 / 已完成；已计划 = 有到期或提醒；可显示 / 隐藏与空态自动隐藏（P1） |
| FR-TASK-07 | 搜索 | P0 | 任务标题、备注、标签、步骤，以及列表名；默认排除已完成，可切换 |
| FR-TASK-08 | 拖拽排序 | P0 | 列表内与步骤内；多端排序一致；失败可回滚 |
| FR-TASK-09 | 批量操作 | P0 | 多选完成 / 删除 / 移动 / 加标签 |
| FR-TASK-10 | 快速添加 + 自然语言解析 | P0 | 支持 `明天下午 3 点 交周报 #工作 !重要`；解析失败退化为纯标题 |
| FR-TASK-11 | 回收站、软删除、恢复 | P0 | 删除进回收站；30 天后清理可配置；已完成默认折叠可展开 |
| FR-TASK-12 | 附件 | P2 | 单文件大小上限；本地存储默认，S3 可选；删除任务时附件保留策略明确 |
| FR-TASK-13 | 重复任务与"本次完成" | P0 | 完成本次只推进到下一次；"结束重复"才终止整条规则 |
| FR-TASK-14 | 快速添加入口 | P0 | 应用内非保留快捷键 `Alt+N` / `Alt+L` / `Alt+M` / `Alt+Enter` / `/` / `Alt+S` / `Alt+1`（可改键）+ 可被系统快捷方式调起的 URL；单字符快捷键可关闭；纯 PWA 不承诺系统级全局热键 |
| FR-TASK-15 | 列表排序模式 | P0 | 手动 / 到期 / 重要 / 字母 / 创建时间；排序偏好按列表保存；与拖拽排序可切换 |
| FR-TASK-16 | 我的一天的建议 | P1 | 逾期、今天到期、重要、昨日未完成；可加入 / 忽略；先规则后 AI，不承诺黑盒推荐 |
| FR-TASK-17 | 智能日期识别 | P1 | 快速添加时高亮日期 / 时间 / 重复；退格取消单次识别；设置可关闭，或保存后从标题移除 |
| FR-TASK-18 | 任务详情快捷操作 | P0 | 详情内提供"加入我的一天 / 提醒 / 截止日期 / 重复 / 指派 / 附件 / 备注"快捷卡片；提醒、截止、重复支持今天 / 明天 / 自定义预设；步骤支持内联"下一步"添加 |
| FR-TASK-19 | 列表操作菜单 | P0 | 重命名、排序依据、重新排序、主题、显示 / 隐藏已完成、移出分组、删除；复制列表 P1；打印 / 发送副本不做 |

### 4.2 提醒与推送

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-REM-01 | 多提醒规则 | P0 | 相对到期、相对计划开始、绝对时间；同一任务可多条 |
| FR-REM-02 | 服务端计算并物化 | P0 | 生成 `reminder_fires`；查询只扫到期窗口，不逐条展开 RRULE |
| FR-REM-03 | 发送前 claim | P0 | 条件更新抢到才发；双实例并发只发一次；重启不重发 |
| FR-REM-04 | Web Push | P0 | VAPID；订阅注册 / 更新 / 删除；通知点击打开对应任务 |
| FR-REM-05 | 多通道降级 | P0 | 主通道失败或未确认 N 分钟，升级到飞书 / Server 酱 / 邮件 / ntfy |
| FR-REM-06 | 回执与升级 | P0 | 只有用户打开 App 并确认才算已读；不能把"推送到达"当已知 |
| FR-REM-07 | 通知隐私 | P0 | 锁屏默认只显示"3 条任务到期"；用户可显式开启标题 |
| FR-REM-08 | 订阅健康 | P0 | 404 / 410 立即删除；30 天未续订清理；失败计数降级 |
| FR-REM-09 | 通知对象是责任人 | P0 | 人类 assignee 优先；否则列表 owner；assignee 是 agent 时回退 owner，不给 agent 发推送 |
| FR-REM-10 | 提醒可测试 | P0 | 提供"发送测试提醒"入口；记录每次投递结果 |

### 4.3 日历与互操作

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-CAL-01 | 日历视图 | P1 | 渲染到期与计划时间块；AI 任务不占时间块 |
| FR-CAL-02 | ICS 导出 | P0 | VTODO 含 DUE / RRULE / VALARM / PRIORITY / STATUS；可被 Thunderbird 读取 |
| FR-CAL-03 | CalDAV 对外读写 | P1 | 先评估最小实现或旁挂方案；门槛未过可顺延，不阻塞其他里程碑 |
| FR-CAL-04 | 派生 VEVENT + RFC 9253 | P1 | 仅在 Thunderbird / Apple 提醒实测支持后启用；不支持则退回只读 |
| FR-CAL-05 | ICS 导入 | P1 | 至少支持本系统导出的文件；外部 VTODO 尽力解析，失败要给出报告 |

### 4.4 AI 与 MCP

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-AI-01 | Agent principal | P1 | 独立 token、scope、预算、审计；不能使用人类会话 |
| FR-AI-02 | 指派任务给 agent | P1 | 指派时写入上下文快照；后续修改不自动同步，需显式重派 |
| FR-AI-03 | 扩展状态机 | P1 | `blocked_on_agent` / `awaiting_human` 与 todo / doing / done 并存 |
| FR-AI-04 | 人工验收 | P1 | AI 完成不直接 done；人类确认后才 done，可驳回并重新执行 |
| FR-AI-05 | 失败与重试 | P1 | 记录 attempt、last_error、next_retry_at；超过上限转 `awaiting_human` |
| FR-AI-06 | 成本记录 | P1 | 每次运行记录 model、tokens、cost；按 agent 月度汇总与预算 |
| FR-AI-07 | 产出物 | P1 | artifacts 支持 URL / 文件 / 摘要 / diff 引用 |
| FR-AI-08 | MCP server | P1 | 7 个工具；stdio + HTTP；写操作幂等；返回下一步摘要 |
| FR-AI-09 | AI 反向派活 | P2 | agent 可给人类创建任务，必须标记来源与验收标准 |
| FR-AI-10 | 审计 | P1 | 每次 MCP 调用记录 actor、工具、参数摘要、结果、耗时 |

MCP 工具固定为 7 个：

| 工具 | 作用 | 关键约束 |
| --- | --- | --- |
| `tasks_list` | 条件查询 | 支持 status / list_id / due_before / limit |
| `tasks_create` | 创建任务 | 接收 `client_request_id`，重复调用不重复创建 |
| `tasks_update` | 局部更新 | 只允许白名单字段；agent 可提交 artifacts 并转 `awaiting_human` |
| `tasks_complete` | 完成 | 区分本次 occurrence 与整条规则 |
| `tasks_search` | 搜索 | 标题 / 备注 / 标签 |
| `tasks_agenda` | 今日 / 本周概览 | 返回"3 条今天、1 条逾期、逾期是 X"这类结论 |
| `lists_overview` | 全貌 | 一次返回列表与计数，减少往返 |

### 4.5 同步与离线

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-SYNC-01 | 服务端权威 + 增量同步 | P0 | 变更写 `change_log`；客户端按 seq 拉取；断点可续 |
| FR-SYNC-02 | 离线队列 | P0 | 断网可读、可增删改；恢复后自动重试；顺序不乱 |
| FR-SYNC-03 | 幂等与冲突 | P0 | 每个操作带 `op_id`；重复提交不重复执行；冲突按服务端版本 LWW |
| FR-SYNC-04 | 多端近实时 | P0 | 页面可见时可通过 SSE 或轮询在 3 秒内看到其他端变更 |
| FR-SYNC-05 | PWA 安装 | P0 | manifest `display: standalone`；可安装；离线打开不白屏 |

### 4.6 共享

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-SHARE-01 | 共享清单 | P2 | 2–5 人；邀请链接或邀请码 |
| FR-SHARE-02 | 三档权限 | P2 | owner / editor / viewer；前端与 API 都校验 |
| FR-SHARE-03 | 成员管理 | P2 | 移除成员后其离线队列的写操作被拒绝并提示 |
| FR-SHARE-04 | 共享下的提醒 | P2 | 提醒发给任务责任人；共享列表的其他成员默认不接收 |
| FR-SHARE-05 | 共享审计 | P2 | 谁改了什么可查；不做企业级合规报表 |
| FR-SHARE-06 | 共享清单内指派 | P2 | 指派给成员；"分配给我"视图；移动任务到其他列表时清除指派并提示 |
| FR-SHARE-07 | 共享变更通知 | P2 | 他人创建 / 完成 / 删除任务时通知；可在设置中关闭 |

### 4.7 数据、备份与账号

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-DATA-01 | JSON 全量导出 / 导入 | P0 | 导出结构带 schema 版本；导入可跳过冲突或覆盖 |
| FR-DATA-02 | Markdown 镜像 | P0 | 每日生成 `tasks.md`，可 git 版本化；稳定排序 |
| FR-DATA-03 | 在线备份 | P0 | `sqlite3 .backup` 或 `VACUUM INTO`；二期 Postgres 用 `pg_dump`、MySQL 用 `mysqldump` |
| FR-DATA-04 | 恢复演练 | P1 | 至少每季度一次；恢复后校验任务数、附件数与抽样内容 |
| FR-DATA-05 | 本地账号 | P0 | 注册（可关闭）、登录、退出、改密、会话管理；无 SMTP 时提供 CLI 重置密码 |
| FR-DATA-06 | 邀请 / 白名单 | P0 | 默认关闭公开注册；主用户可创建邀请码 |
| FR-DATA-07 | 二期 OIDC | P2 | 绑定 caomei-auth 后 `user_id` 不变；可解绑并保留本地密码 |
| FR-DATA-08 | To Do 迁移（双来源） | P0 | 支持官方导出文件与 Microsoft Graph 只读 API；Graph 输出原始 JSON + 规范化导入包 + 警告；导入幂等 |
| FR-DATA-09 | Graph 迁移安全 | P0 | 只用 delegated `Tasks.Read`；本机运行；token 不落服务端；原始导出目录 gitignored |

### 4.8 界面与交互（To Do 对齐）

> 只做语义与层级对齐，不做像素复刻。具体布局、任务行解剖、色彩与状态见 [To Do 对标 §6](07-microsoft-todo-parity.md)。

| ID | 需求 | 优先级 | 验收要点 |
| --- | --- | --- | --- |
| FR-UI-01 | 桌面三栏 / 移动单栏 | P0 | ≥1280 侧栏 + 列表 + 详情；1024–1279 详情覆盖层；<1024 侧栏抽屉；<768 单列 + Tabbar；<1024 列表头并入 NavBar；侧栏搜索、账号菜单、智能清单 / 自定义列表计数 |
| FR-UI-02 | 列表标识与纯色主题 | P0 | emoji + 纯色主题；每个列表独立；内容区不跟随主题变色；主题头文字按对比度算法自动选色 |
| FR-UI-03 | 任务行信息层级 | P0 | 完成、标题、步骤计数、备注图标、到期、提醒、重复、附件、指派、星标；逾期红色、重要琥珀色；移动端只保留完成 + 标题 + 到期 + 星标，其余进第二行；标题最多 2 行且有全文入口 |
| FR-UI-04 | 任务详情面板 | P0 | 标题 + 完成 / 星标、步骤内联添加、快捷操作卡片、备注、计划详情、组织、附件、创建时间、删除；分组清晰 |
| FR-UI-05 | 明暗主题 | P0 | 亮 / 暗 / 跟随系统；正文对比度 4.5:1、控件边界 3:1；主题切换不丢状态 |
| FR-UI-06 | 键盘快捷键 | P0 | 桌面用非浏览器保留组合（`Alt+N/L/M/Enter/S/1`、`/`、`J/K`）完成新建 / 完成 / 搜索 / 同步 / 侧栏切换；单字符快捷键可关闭，冲突项可改键；不承诺系统级全局热键 |
| FR-UI-07 | 移动壳 | P0 | Tabbar / NavBar / ActionSheet / Cell / List / SearchBar；单一移动页头；安全区；主操作 ≥44×44；列表页提供 FAB 添加入口 |
| FR-UI-08 | 状态与反馈 | P0 | 空态、骨架、离线、同步中、错误重试、删除与完成撤销；动效 120–180ms，尊重减少动效 |
| FR-UI-09 | 视觉回归基线 | P0 | 320 / 390 / 768 / 1024 / 1440 / 1920 六档、亮 / 暗两套；任务行、详情、列表头、移动壳各一张；200% 缩放；caomei-ui 升级后对比 |
| FR-UI-10 | 列表背景图 | P1 | 预设图 + 可选自定义；暗色叠层；不支持时回退纯色 |
| FR-UI-11 | 设置页 | P1 | 常规（顶部添加、星标置顶、完成音、删除确认、周开始、快捷键）、主题、智能清单开关 / 空态隐藏 / My Day 今天到期、账号与版本；Planner / 社交 / 诊断不做 |
| FR-UI-12 | 个人中心 | P1 | 头像上传 / 移除（JPEG / PNG / WebP，默认 5MB 上限，`AVATAR_MAX_SIZE_MB` 可配）、显示名称修改、邮箱与验证状态展示、修改密码；邮箱验证 / 找回密码依赖邮件服务，未配置时明确说明 |

## 5. 非功能需求

| ID | 类别 | 要求 | 验收方式 |
| --- | --- | --- | --- |
| NFR-01 | 性能 | 常规列表 / 任务操作 p95 < 300ms（单实例，2–5 人，人均 1000 任务） | 压测脚本 + 日志 |
| NFR-02 | 性能 | 三端看到同一变更 < 3 秒 | 双端手动 + E2E |
| NFR-03 | 可靠性 | 手机端到点 ±60 秒；桌面在浏览器运行时可收，休眠或浏览器退出后允许延迟到唤醒 / 下次启动；服务重启不重发；双实例不重发 | 集成测试 + 真机 |
| NFR-04 | 可靠性 | 备份 RPO ≤ 24 小时，RTO ≤ 1 小时 | 恢复演练 |
| NFR-05 | 离线 | 断网可读、可写；恢复后 30 秒内同步完成 | Playwright 离线用例 |
| NFR-06 | 安全 | 密码用 argon2id 或 scrypt；token 只存哈希；频道密钥加密存储 | 代码审查 + 单测 |
| NFR-07 | 安全 | 登录限流；会话 httpOnly + Secure + SameSite；修改请求校验 Origin | 集成测试 |
| NFR-08 | 隐私 | 通知默认不露任务内容；AI 快照默认排除附件正文与疑似密钥 | 配置项 + 审查 |
| NFR-09 | 可访问性 | 键盘可达；焦点可见；触摸目标 ≥ 44×44（应用层关键操作） | 手动 + axe |
| NFR-10 | 国际化 | zh-CN 默认，en-US 同步；日期 / 数字跟随 locale | 文案检查 + 截图 |
| NFR-11 | 可维护 | 核心引擎（RRULE / DST / claim / 同步）有单测；关键路径有 E2E | CI 覆盖率与用例清单 |
| NFR-12 | 可观测 | 结构化日志；健康检查；提醒、推送、AI 成本指标 | `/api/health` + 日志 |
| NFR-13 | 部署 | 单镜像；一期仅 SQLite；二期 Postgres / MySQL 为可选 profile；HTTPS 必需 | Docker 冒烟 |
| NFR-14 | 兼容 | Node.js 24 LTS（≥22.22.3）；现代 evergreen 浏览器 | CI + 手动 |

## 6. 关键验收场景

### 场景 A：离线添加不丢不重

1. 手机飞行模式下打开已加载过的应用。
2. 新建任务"买牛奶"，勾选一个步骤。
3. 恢复网络。
4. **期望**：任务与步骤各出现一次；`op_id` 重复提交不产生副本；顺序与本地一致。

### 场景 B：手机关屏收到提醒

1. Android Chrome 授权通知，订阅成功。
2. 创建 2 分钟后到期的任务。
3. 锁屏等待。
4. **期望**：准时收到通知；点击打开任务；`reminder_fires` 状态为 sent 且 acked；不重复发送。

### 场景 C：双实例并发只发一次

1. 同一数据库启动两个 worker。
2. 同时触发同一批到期提醒。
3. **期望**：每条提醒只产生一次实际投递；另一个 worker 的 claim 返回 0 行。

### 场景 D：重复任务本次完成

1. 创建每周一 09:00 重复任务。
2. 本周完成后查看下周。
3. **期望**：本周标记完成；下周仍存在；"结束重复"后不再生成。

### 场景 E：AI 指派到验收

1. 创建任务"调研 X 并写一页摘要"，指派给 agent，填写验收标准。
2. agent 通过 MCP 读取任务并回写 artifact。
3. **期望**：任务进入 `awaiting_human`；人类确认后才 `done`；`ai_runs` 有 tokens 与 cost。

### 场景 F：导出与第三方读取

1. 导出 ICS。
2. 用 Thunderbird 导入。
3. **期望**：任务标题、到期、优先级、重复规则可见；不出现时区偏移。

### 场景 G：备份可恢复

1. 执行在线备份。
2. 在空目录恢复。
3. **期望**：任务数、列表数、附件索引一致；抽样任务内容一致；应用可启动。

### 场景 H：iOS 主屏可用

1. Safari 打开站点，按引导"添加到主屏幕"。
2. 从主屏图标打开。
3. **期望**：可登录、可增删任务、可离线打开；通知权限入口按系统能力显示或隐藏。

### 场景 I：Microsoft Graph 迁移

1. 用个人 Microsoft 账号完成只读授权（`Tasks.Read`）。
2. 导出清单、任务、步骤、提醒、重复规则、分类与附件。
3. 导入空库。
4. **期望**：清单 / 任务 / 步骤 / 附件计数一致；10 条重复规则与 10 条提醒抽查通过；My Day、列表分组、手动排序、共享成员等不可得项出现在警告报告中，不静默丢失。

## 7. Microsoft To Do 字段映射

> Microsoft Graph v1.0 的字段已按官方文档核对；"不可得"表示 v1.0 资源未暴露，等官方导出工具发布后再对比。Graph 映射细节、重复规则转换与已知丢失项见 [Microsoft To Do 迁移调研](05-migration-microsoft-todo.md)。

| To Do 概念 | Graph v1.0 字段 | caomei-todo 字段 | 说明 | 可得性 |
| --- | --- | --- | --- | --- |
| 列表名称 | `todoTaskList.displayName` | `lists.name` | 唯一性按 owner 维度 | 可得 |
| 列表主题 / 颜色 | 未暴露 | `lists.color` / `lists.icon` | 主题可能只存在客户端 | 不可得 |
| 列表分组 | 未暴露 | `list_groups` | `todoTaskList` 无 group 字段 | 不可得 |
| 任务标题 | `todoTask.title` | `tasks.title` | 纯文本 | 可得 |
| 任务备注 | `todoTask.body` | `tasks.notes` | HTML 需净化 | 可得 |
| 重要 | `todoTask.importance` | `tasks.importance` | high = 1，normal / low = 0；low 丢失 | 部分 |
| 到期 | `todoTask.dueDateTime` | `tasks.due_at` + `due_tz` | `dateTimeTimeZone`，保留原时区 | 可得 |
| 计划开始 | `todoTask.startDateTime` | `tasks.scheduled_start` | 只映射开始，结束为空 | 可得 |
| 提醒 | `isReminderOn` / `reminderDateTime` | `reminders` | 映射为绝对时间提醒 | 可得 |
| 重复 | `todoTask.recurrence` | `tasks.rrule` / `rrule_dtstart` / `tz` | `patternedRecurrence` 需转换；多 `daysOfWeek` 有边界 | 可得（需转换） |
| 步骤 | `checklistItems` | `task_steps` | 无顺序字段，按 `createdDateTime` 排序 | 可得（顺序丢失） |
| 状态 | `todoTask.status` | `tasks.status` | waitingOnOthers / deferred 需映射 + 标签 | 部分 |
| 完成时间 | `completedDateTime` | `tasks.completed_at` | | 可得 |
| 我的一天 | 未暴露 | `tasks.my_day_on` | 客户端视图，不是列表 | 不可得 |
| 附件 | `attachments` | `attachments` | 列表不含 `contentBytes`，需逐个 get | 可得 |
| 标签 / 分类 | `todoTask.categories` | `tags` / `task_tags` | Outlook categories | 可得 |
| 关联资源 | `linkedResources` | `tasks.notes` / 链接 | 无独立字段，写入备注或保留原始 JSON | 部分 |
| 创建 / 修改时间 | `createdDateTime` / `lastModifiedDateTime` | `created_at` / `updated_at` | 保留原时间 | 可得 |
| 共享成员 | `isShared` | `list_members` | 无成员 / 角色字段 | 不可得 |
| 共享指派 | 未暴露 | `assignee_type` / `assignee_id` | 无 assignee 字段；只能导入后手工重建 | 不可得 |
| 标签（`#tag`） | 标题内文本 | `tags` / `task_tags` | 与 Outlook `categories` 不是一回事；需从标题解析或保留文本 | 部分 |
| 手动排序 | 未暴露 | `sort_order` | 任务、步骤、列表都没有 order 字段 | 不可得 |
| 已删除 / 回收站 | 未暴露 | `deleted_at` | 普通查询不返回回收站 | 不可得 |

## 8. 待定问题

| 编号 | 问题 | 影响 | 截止点 | 默认处理 |
| --- | --- | --- | --- | --- |
| Q1 | 官方导出工具与 Graph 导出的差异（My Day、共享成员、排序） | 迁移完整性 | 官方工具发布后 | 先用 Graph；发布后补差异 |
| Q2 | 首版是否需要"单用户模式"隐藏注册 | 账号流程 | M0 | 提供 `ALLOW_REGISTRATION=false`，首用户由 CLI 创建 |
| Q3 | 附件默认本地还是 S3 | 部署与备份 | M2 前 | 本地 `/data/attachments`，S3 作为可选 |
| Q4 | 是否提供 PWA 之外的桌面通知（托盘） | 体验 | M4 评估 | 不承诺；先依赖浏览器通知 |
| Q5 | CalDAV 自建还是旁挂 | M4 工作量 | M4 开始前 | 先交付 ICS 导出，再评估最小实现 |
| Q6 | 共享是否需要"任务级"权限 | 数据模型 | M5 前 | 只做列表级三档权限 |
| Q7 | 是否为 agent 提供 Webhook 回调 | AI 集成方式 | M3 后 | 首版只做轮询 / MCP 拉取 |
| Q8 | 二期 Postgres / MySQL 的接入顺序与验收范围 | 迁移脚本与 CI 矩阵 | M5 结束前 | 先 Postgres（与 momei 同构），MySQL 用同一套实体验证 |
| Q9 | Graph API 在 To Do 服务退役后的可用性 | 迁移时间窗 | M2 前完成迁移 | 官方称 API 晚于 App，日期未定；一次性使用，不做长期依赖 |
| Q10 | 我的一天按哪个时区重置、建议如何排序 | FR-TASK-05 / 16 | M1 前 | 先按用户时区 00:00；建议用逾期 / 今天 / 重要 / 昨日未完成规则 |
| Q11 | To Do 的 `#hashtag` 标签在各平台的支持范围 | FR-TASK-04 / 17 | M1 前 | 独立标签模型；标题解析作为输入便利，不作为唯一事实源 |
