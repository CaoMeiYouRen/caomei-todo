# caomei-ui 重新评估（1.6.0 基线，1.9.2 复核）

> 版本：v1.3 │ 日期：2027-01-02 │ 关联：[技术架构](02-architecture.md) · [决策记录](03-decisions.md) · [里程碑](04-roadmap.md) · [Microsoft To Do 对标](07-microsoft-todo-parity.md) · [UI 设计审计](08-ui-design-audit.md)
> 本文只回答一件事：caomei-ui 当前能力是否还支撑"应用层移动壳 + 上游优先"的原判断。结论以仓库、npm 与组件文档实测为准。

## 1. 结论先行

1. **1.6.0 补齐了移动手势与列表组件**：新增 11 个组件（`Collapsible`、`Combobox`、`DragSort`、`SwipeAction`、`PullRefresh`、`InfiniteScroll`、`SearchBar`、`List`、`NoticeBar`、`VirtualList`、`PinchZoom`）。本项目此前判定的 P0 组件缺口（拖拽排序 / 滑动操作 / 下拉刷新 / 上拉加载）已全部关闭。
2. **通用虚拟列表已交付**：`CaomeiVirtualList` 可承接上千条任务；但分组头、拖拽组合与动态行高需要应用层约束，不能直接当作"开箱即用的任务列表"。
3. **版本事实需要修正**：上一版把 `SwipeAction` / `DragSort` / `SearchBar` / `List` / `NoticeBar` / `PullRefresh` / `InfiniteScroll` / `VirtualList` 记为 `1.5.0` 已交付，实际这些组件在 `1.5.0` 并不存在，而是 `1.6.0`（2026-12-05）才发布；上一版应是把 1.6.0 开发期的能力提前计入了。结论现在成立，但版本归属必须改正。
4. **继续只用一个组件库**：依赖面收敛为 `caomei-ui ^1.9.2`；不引入 PrimeVue / Vant，也不在应用层复制一套私有组件库。
5. **剩余缺口从"组件缺失"转为"组合契约"**：日历事件视图、跨容器拖拽取证与真机手感仍属应用层或待验证项；分组虚拟列表、ActionSheet 多档高度与全屏 Dialog 已分别于 1.8.0 / 1.9.0 补齐。
6. **风险从"缺组件"转为"升级基线"**：`Chart` / `RichTextEditor` 的 peer 改为运行期内核注入，`Button` 行高与 8 处边框对比度变化会影响视觉基线；升级必须按小版本读 release notes 并重采基线。
7. **1.9.1 复核（2026-12-26）**：1.7.0–1.9.1 无破坏性 API；1.9.0 新增 Dialog `maximizable`、Select / AutoComplete `required`、`--caomei-z-global`、DataTable `tableStyle`、Rating 半星 24px 目标并修复 MultiSelect 宽度上限；1.9.1 修复 DataTable 分页回写与 reduced-motion 加载指示，Node engines 收紧为 `^22.13.0 || >=24`。本项目升级到 `^1.9.1`，复核无应用层代码适配，完整视觉基线 5/5 无变化；见 [1.9.1 UI 审计](../audits/2026-12-26-ui-caomei-ui-1.9.1.md)。
8. **1.9.2 复核（2027-01-02）**：1.9.2 无公共 props / events / slots / CSS 变量 / 类名变更、无 BREAKING；FormItem 标签点击跳过 `aria-hidden` / `hidden` / `inert` 隐藏控件并聚焦可见控件；`SelectButton` 在 ≤768 档超长标签段内折行、`Slider` 在极窄容器轨道最小宽收敛为 `min(120px, 100%)`；运行时 `reka-ui` 2.13.1、`@tanstack/vue-table` 9.3.8。本项目升级到 `^1.9.2`，未使用 FormItem / SelectButton / Slider，复核无应用层代码适配，完整视觉基线 5/5 无变化；见 [1.9.2 UI 审计](../audits/2027-01-02-ui-caomei-ui-1.9.2.md)。

## 2. 版本与事实核对

| 项 | 事实 | 来源 |
| --- | --- | --- |
| 最新版本 | `1.9.2`（本项目依赖 `^1.9.2`） | `package.json`、Git tag `v1.9.2`、`npm view caomei-ui version` |
| 发布时间 | `1.9.2`：2027-01-02；`1.9.1`：2026-12-26；`1.9.0`：2026-12-20；`1.8.0`：2026-12-19；`1.7.0`：2026-12-12；`1.6.0`：2026-12-05；`1.5.0`：2026-11-29；`1.4.0`：2026-11-21 | `CHANGELOG.md`、npm `time` |
| 组件数量 | `1.6.0` 基线 102 个；`1.7.0` 新增 `PageHeader` / `NotificationPanel` / `LanguageSwitcher` 3 个管理端骨架组件；`1.8.0`–`1.9.2` 无新增组件（以能力增强为主） | `src/components/`、release notes |
| Vue peer | `^3.5.22` | `package.json` |
| Node engines | `^22.13.0 \|\| >=24`（1.9.1 收紧；`1.8.0` 为 `>=22`） | `package.json` |
| Nuxt 模块 | `caomei-ui/nuxt`，要求 Nuxt 4；`@nuxt/kit` 为可选 peer | 快速上手 / 架构设计 |
| 可选 peer | `echarts`、`vue-echarts`、`md-editor-v3`（`1.6.0` 起浏览器构建需显式注入 `kernel`） | `peerDependenciesMeta`、1.6.0 升级指南 |
| 语言 | `zh-CN` / `en-US` 预注册 + 15 个 locale 子路径，共 17 种语言（`1.5.0` 为 10 种） | `package.json` exports、1.6.0 发布说明 |
| 文档覆盖 | 移动端就绪矩阵 102 行，覆盖全部组件页 | 移动端就绪矩阵 |

> `1.6.0` 同时包含原计划下一版本的增量（`VirtualList`、Combobox 命中区、文档站 landmark、动效 token 回收）。发布范围为"当前 main 上已验收的全部内容"，不是只做版本号递增。

## 3. 与 caomei-todo 直接相关的能力

### 3.1 1.6.0 新增的 11 个组件

| 组件 | 能力 | 对本项目的用法 |
| --- | --- | --- |
| `CaomeiSwipeAction` | 行内左 / 右滑操作，方向锁定，键盘聚焦动作区自动展开 | 任务行"完成 / 删除 / 排程"；必须保留详情页可见入口 |
| `CaomeiDragSort` | 桌面原生拖拽 + 触屏长按（默认 250ms）；自带上移 / 下移按钮与位置播报 | 任务、步骤、列表排序；移动端用 44×44 手柄，避免与滑动、滚动争手势 |
| `CaomeiPullRefresh` | 自身即滚动容器，顶部下拉刷新，`overscroll-behavior-y: contain` | 任务列表刷新；不要与页面滚动容器再套一层 |
| `CaomeiInfiniteScroll` | `IntersectionObserver` 哨兵 + idle / loading / finished / error 状态机 | 长列表分页；不接管渲染，不与 `VirtualList` 同时使用 |
| `CaomeiSearchBar` | 输入、清除、取消、回车提交、加载与空态插槽 | 搜索页 / 列表页搜索；空提交用行内 `role="status"`，不用 toast |
| `CaomeiList` | 标题、内容区、加载态、空态、页脚容器 | 任务列表 / 设置 / 选择器外层；条目仍用 `Cell` 或任务行 |
| `CaomeiNoticeBar` | 语义色调、图标、关闭与操作区 | 离线、同步失败、存储告警；即时反馈仍用 `Message` / `Toast` |
| `CaomeiVirtualList` | 固定高度窗口化，默认 20rem，行高由 `item-height` / `estimate-size` 给定 | 1000 条以上任务 / 搜索结果；单根插槽，分组与拖拽需另行设计 |
| `CaomeiPinchZoom` | 双指缩放、放大拖动、双击复位、按钮与键盘兜底 | 附件图片预览；触控目标 40×40，真机手感未验收 |
| `CaomeiCollapsible` | 单面板折叠，默认收起卸载内容 | "已完成"分组、详情元信息、设置高级项 |
| `CaomeiCombobox` | 可键入筛选的单值组合框，值必须来自 `options` | 移动任务到其他列表、共享清单指派；不接受自由文本 |

### 3.2 移动壳：组件已齐，组合仍需应用层定义

- 官方壳层示例：`NavBar` + `SearchBar` + `List` + 底部操作条 + `Tabbar`，可直接作为布局起点。
- `1.6.0` 打磨了触摸反馈与键盘避让：`Cell` 可点击行补 `:active` 背景反馈；`SearchBar` 增加 `scroll-margin-block`，窄视口聚焦时输入框完整进入视口。
- 触摸密度、安全区、动态视口口径不变：`data-density="touch"`（36 / 44 / 52px）、`--caomei-safe-area-*`、`dvh`。
- **仍需应用层决定**：页面滚动与 `PullRefresh` / `VirtualList` 谁做滚动容器；`SwipeAction` / `DragSort` / 纵向滚动三者的手势优先级；移动端页头与列表头是否合并。设计结论见 [07 §6.9](07-microsoft-todo-parity.md#69-响应式)。

### 3.3 表单、日期与选择

- **`CaomeiForm` 最小校验层**：声明 `validate` 时，校验失败不 emit `submit`，焦点移到首个无效字段；`errors` 支持服务端回填。
- **`DatePicker`**：`1.6.0` 新增 `month-range` / `year-range` 月 / 年区间；单值仍支持 `single` / `range` / `month` / `year`。
- **`TimePicker`**：默认展示秒，段位输入为 `inputmode="numeric"`；不需要秒时显式 `:show-seconds="false"`。
- **`Combobox` 与 `Select` / `AutoComplete` 的边界**：`Combobox` 输入可筛选但不接受自由文本；`AutoComplete` 接受自由文本；`Select` 只能点选。任务详情的"所属列表 / 指派"用 `Combobox`，纯枚举用 `Select`。
- **`Picker`**：通用滚轮，行高必须与 `--caomei-picker-item-height` 一致；日期 / 时间优先用 `DatePicker` / `TimePicker`。

### 3.4 虚拟列表：能力与约束

- 适用：上千行、行高稳定、单一滚动容器的日志 / 搜索结果 / 长任务列表。
- 约束：
  - 默认插槽必须返回**单个元素**，组件只克隆首个非符号节点并写入 `data-index` 与定位样式。
  - 行高必须与 `item-height` 一致；动态行高把 `measureElement` 绑到插槽根。
  - 纯 CSS 切换 `data-density` 不会自动改变行高估算，需同步改 `item-height` 或调用 `measure()`。
  - 不提供 `DataTable` / `DataView` 的虚拟版；RTL 横向虚拟化未验证。
  - 与 `InfiniteScroll` 二选一；与 `DragSort` 同时使用需要应用层验证（当前无组合保证）。

### 3.5 主题、暗色、动效与国际化

- **预设**：`minimal`（默认）、`caomei`、`momei`、`sakura`、`forest`、`ink`；根元素 `data-preset` 切换。
- **暗色**：`.dark` / `[data-theme="dark"]`；系统跟随用 `data-scheme="auto"`；默认亮色。
- **动效**：`data-motion="expressive"` 与默认 `minimal`；`AutoComplete` / `Button` / `Image` / `ProgressBar` 的循环时长改为组件级 CSS 变量；`Breadcrumb` / `Carousel` 补 `prefers-reduced-motion`。
- **边框对比度**：`1.6.0` 把 8 处必需面的默认边框提到 3:1（亮 3.41 / 暗 3.49），但全局 `--caomei-color-border` 仍是装饰性分隔线，输入框必须用 `--caomei-color-control-border`。见 [UI 审计 D 域](08-ui-design-audit.md)。
- **国际化**：17 种语言；新增 7 语未做母语审校；`nl` / `vi` / `th` 的编辑器与 `id` 的图表为缺包回落。本项目只用 `zh-CN` / `en-US`，不受缺包影响。
- **`Button` 行高**：单行内容层 `line-height` 收敛为 `1.25`，修复 12 / 14 / 16px 字号下的 1px 裁字；依赖旧内容盒高度的基线需重采。

### 3.6 图表与富文本

- `CaomeiChart` / `CaomeiRichTextEditor` 自 `1.6.0` 起优先接收 `kernel` 注入，缺省回退运行期说明符；浏览器构建不静态打包 peer。
- 未传 `kernel` 时，浏览器中会显示"内核不可用 / 加载失败"占位。本项目不把图表与富文本放进 M1 关键路径；若使用，按 1.6.0 升级指南注入 `VChart` / `MdEditor`。

### 3.7 性能与真机

- 1.6.0 提供移动端性能探针（首屏 / 500 行追加与布局 / 动画帧 / 整库 gzip），预算见 caomei-ui 仓库；这是夹具级基线，不是生产 RUM。
- 真机验收仍未执行：iOS `dvh` 真实收缩、软键盘顶起、触摸惯性、OTP 自动填充、触摸拖拽与捏合手感均无设备证据。本项目不得把"模拟通过"写成"真机通过"。

### 3.8 1.9.x 升级相关变化（1.9.2 复核）

- **Dialog `maximizable`**：1.9.0 新增可选 `maximizable` / `maximizeLabel` / `restoreLabel` 与 `maximize` / `unmaximize` 事件；最大化铺满视口、叠加 `--caomei-safe-area-*` 并暂停 `breakpoints`，关闭或关闭 prop 恢复默认尺寸；头部新增 `.caomei-dialog__actions` 包裹层（默认 `false` 时外观不变）。本项目无全屏场景，现有样式与测试不依赖头部直接子选择器。
- **Select / AutoComplete `required`**：默认 `false`，原有 `aria-required` 输出不变；`FormItem` 插槽可直接绑定 `required`。本项目未使用 `CaomeiFormItem`，`Select` 用法无需调整。
- **MultiSelect 宽度上限**：1.9.0 移除 `--caomei-multi-select-max-width` 的根 / 触摸密度派生声明，祖先覆盖 `--caomei-select-max-width` 可直接带动 MultiSelect。本仓未使用 `CaomeiMultiSelect`，也未写过双变量覆盖；`components/task-detail-view.vue` 的 `.quick-repeat { --caomei-select-max-width: none; }` 针对单个 `Select`，1.9.1 下仍有效并保留。
- **`--caomei-z-global`**：1.9.0 新增 `--caomei-z-global: 2000` 预留档位，供应用级常驻浮层位于自动模态堆栈之上。本仓无应用级常驻浮层需求，未改动既有 `skip-link` 层级。
- **DataTable / Rating / Button reduced-motion**：1.9.0 新增 `tableStyle` 与 Rating 半星 24px 指针目标，1.9.1 修复 DataTable 分页回写并将 reduced-motion 下 Button 加载指示改为静态虚线环；本仓未使用 DataTable / Rating，Button reduced-motion 由既有 `a11y.spec.ts` 回归。
- **运行环境**：1.9.1 `engines.node` 为 `^22.13.0 || >=24`；项目 `package.json`、README、CONTRIBUTING 与部署文档已同步，当前 `.nvmrc` 为 `26.13.1`；1.9.2 engines 不变。
- **1.9.2 行为与窄屏修复**：FormItem 标签点击跳过隐藏控件（`aria-hidden` / `hidden` / `inert`）聚焦可见控件；`SelectButton` ≤768 档超长选项标签段内折行；`Slider` 极窄容器轨道最小宽收敛为 `min(120px, 100%)`。本仓未使用 FormItem / SelectButton / Slider，无应用层适配需求。
- **1.9.2 依赖与供应链**：锁定 `reka-ui` 2.13.1（新增可选 peer `@nuxt/kit` / `@nuxt/schema`）、`@tanstack/vue-table` 与 `@tanstack/table-core` 9.3.8；上游 release notes 同时记录安全 override 上修与开发依赖升级，本仓锁文件仅上述传递依赖随 `caomei-ui@1.9.2` 变化。

## 4. 对原架构结论的修正

| 原说法 | 现状 | 处置 |
| --- | --- | --- |
| caomei-ui 1.x 是响应式基线，不提供移动专属组件 | `1.6.0` 已提供 ActionSheet / Cell / List / Tabbar / NavBar / SearchBar / Picker / SwipeAction / PullRefresh / InfiniteScroll / DragSort / VirtualList / PinchZoom | 架构 §11.5 的缺口表更新为"1.6.0 已交付 + 剩余组合缺口" |
| `1.5.0` 已提供 SwipeAction / DragSort / SearchBar / List / NoticeBar / PullRefresh / InfiniteScroll / VirtualList | **不成立**：`1.5.0` 只有 91 个组件，不含上述 8 个；它们随 `1.6.0` 发布 | 上一版评估提前计入了 1.6.0 开发期能力；本文按 `1.6.0` 重新落位，历史表述在 §9 登记 |
| `1.5.0` 已支持 17 种语言 | **不成立**：`1.5.0` 为 10 种；`1.6.0` 才扩到 17 种 | 版本归属改为 `1.6.0` |
| 移动壳在应用层实现，因为库没有组件 | 壳层仍需应用层组装，但组件已齐备 | 应用层只做布局与业务组合，不复制组件 |
| 通用虚拟列表是缺口 | `1.6.0` 已交付 `VirtualList` | 长列表可用；分组 / 拖拽 / 动态行高仍由应用层约束 |
| SwipeCell 是明确非目标 | `1.6.0` 提供 `SwipeAction`，键盘可展开动作区 | 可以用；仍保留可见按钮作为兜底 |
| 安全区没有 token | 已有四个安全区 token 与工具类 | 应用层直接消费 |
| 移动端触摸目标只能应用层补 | 24×24 已覆盖 P0/P1/P2；44px 主操作仍由应用层决定 | 主操作按钮用 `size="lg"` 或 `data-density="touch"` |

**E2 退出条件同步调整**：原条件是"移动端刚需组件必须大量在应用层自建，且上游不接受"。现在应改为"剩余组合缺口（日历事件视图、分组虚拟列表 + 拖拽）在 3 个页面重复实现，且上游 1 个月无响应"。

## 5. 剩余缺口与处置

| 缺口 | 现状 | 处置 |
| --- | --- | --- |
| 日历事件视图 | `Calendar` 是日期选择，不是事件渲染；官方只给移动端配方 | M4 按官方配方在应用层实现"日期 → 事件"只读视图，不改造 `Calendar` 语义 |
| 分组虚拟列表 | 1.8.0 起 `VirtualList` 支持 `groups` / `groupHeaderHeight` / `stickyGroupHeaders` 与 `#group-header` 插槽 | 一期仍用 `InfiniteScroll` + 分页；1000 条基准后再评估 `VirtualList` 分组与粘性组头 |
| 虚拟列表 + 拖拽 | `DragSort` 与 `VirtualList` 无组合保证 | 两者不要同时接管同一列表；排序模式改用普通 `DragSort`，或关闭虚拟化 |
| 跨容器拖拽 | `DragSort` 支持 `group`，但跨容器 E2E 未取证 | 用于"任务移入其他列表"前先自测；失败则退回菜单操作 |
| 底部面板多档高度 | 1.8.0 起 `ActionSheet` 支持 `size` / `height` 多档高度 | 需要特殊形态时仍可用 `Drawer` 自定义，不 fork ActionSheet |
| 全屏 Dialog | 1.9.0 起 `Dialog` 提供 `maximizable`（最大化 / 还原、安全区、暂停 `breakpoints`） | 当前无全屏场景；需要时直接使用 `maximizable`，移动端仍优先页面或 Drawer，B10 保留 Backlog |
| 列表背景图 | 不是组件能力 | 应用层用列表头 / 背景层 CSS 实现；先做纯色，图片 P1 |
| Combobox 面板省略号 | 矩阵登记"省略号未实现" | 列表名 / 成员名在应用层截断并给全文；必要时提上游 |
| 真机手感 | 触摸拖拽 / 捏合 / `dvh` / 键盘避让均无真机证据 | M1 起在 Windows / Android 真机各跑一次；结果写回验收记录 |

## 6. 接入建议

### 6.1 Nuxt 配置

```ts
// nuxt.config.ts
export default defineNuxtConfig({
    modules: ['caomei-ui/nuxt'],
    caomeiUI: {
        prefix: 'Caomei',
        darkMode: 'class',
        injectStyles: true,
        theme: { primary: '#c1121f' },
    },
})
```

非 Nuxt 场景才需要显式 `import 'caomei-ui/theme.css'`。

### 6.2 样式纪律

- 只用 CSS 变量与公开的 `--caomei-*` token；不覆盖组件内部类名的布局。
- 输入框 / 复选框 / 开关的边界用 `--caomei-color-control-border`；`--caomei-color-border` 只做装饰性分隔线。
- 父级 `scoped` 样式命中子组件根时用 `:deep()`；`Button` 从 1.4 起可能多根。
- 移动端触摸密集区再加 `data-density="touch"`；不要在桌面全局开启。
- 安全区只由最底部的固定件承担，避免双重留白；`Tabbar` 上方再有固定操作条时，操作条不再叠加底部安全区。
- 每个列表的主题色只作用于列表头 / 背景；语义色（逾期、危险、重要、成功）保持全局一致。

### 6.3 升级纪律

- 依赖写 `^1.9.2`，只在 1.x 内升级。
- 每次升级先读 release notes 的"消费方可见变化"与升级指南（1.9.0 起关注 `Select` / `AutoComplete` `required`、`Dialog` `maximizable`、MultiSelect 宽度变量与 `--caomei-z-global`），重点看 `Button` / `Form` / `DatePicker` / `TimePicker` / `VirtualList` / `Chart` / `RichTextEditor`。
- M0 就建立任务行、任务详情、列表头、移动壳四张视觉基线；升级后跑对比。
- 不为规避小版本变化而复制组件；确需覆盖时在项目 `styles/` 内集中写，并记录原因。

### 6.4 1.6.0 已知注意事项

| 项 | 注意 |
| --- | --- |
| `Chart` / `RichTextEditor` | 浏览器构建必须传 `kernel`；不传会显示"内核不可用"占位 |
| `Button` | 单行内容行高改为 `1.25`；依赖旧内容盒高度的布局需复核 |
| `Password` / `Combobox` | 清除 / 显隐按钮命中区与间距调整；依赖固定 suffix 位置的基线需重采 |
| 默认边框 | 8 处必需面按 3:1 调整；像素级颜色断言需重采 |
| `VirtualList` | 插槽根必须单元素；密度切换需同步行高估算 |
| `DatePicker` | `month-range` / `year-range` 的 `v-model` 为 `[Date, Date]`，类型需放宽联合 |
| `Form` 提交 | 声明 `validate` 时，校验失败不会 emit `submit` |
| `TimePicker` | 默认展示秒；不需要时显式 `:show-seconds="false"` |
| `ActionSheet` | 默认高度上限 420px；内容多时内部滚动，取消项常驻 |
| 浮层首击 | 非模态浮层外部第一次点击即激活背景控件；自动化测试按新语义写 |

## 7. 验收清单

| 阶段 | 检查项 |
| --- | --- |
| M0 | 安装 1.6.0；Nuxt 模块生效；暗色 / 预设 / 密度可切换；320 / 390 / 768 / 1024 / 1440 无横向溢出 |
| M0 | ActionSheet / Tabbar / NavBar / Cell / List / SearchBar 在移动壳内可渲染；安全区生效；主操作 ≥44×44 |
| M1 | DragSort 触屏长按与键盘按钮都可用；SwipeAction 键盘可展开；Picker / DatePicker / TimePicker 可用；Form 校验与错误回填可用 |
| M1 | 任务行、任务详情、列表头、移动壳四张视觉基线建立；深色 / 浅色各一份 |
| M1 | 1000 条任务基准：冷启动、滚动、完成操作 p95；超过预算再引入 VirtualList |
| M4 | 移动壳全部由 caomei-ui 组件组合；没有私有重复组件；日历事件视图按官方配方实现 |
| M4 | 真机验收：iOS `dvh` / 软键盘、Android 触摸惯性、拖拽与捏合手感各一次 |

## 8. 来源

- 仓库：`/root/projects/caomei-ui`，`package.json`、Git tags `v1.6.0` / `v1.9.2`、`CHANGELOG.md`
- [1.6.0 发布说明](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/release-notes/1.6.0.md)
- [1.6.0 升级指南](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/release-notes/1.6.0-upgrade.md)
- [1.9.0 升级指南](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/release-notes/1.9.0-upgrade.md)
- [1.9.1 发布说明](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/release-notes/1.9.1.md)
- [1.9.1 UI 审计](../audits/2026-12-26-ui-caomei-ui-1.9.1.md)
- [1.9.2 发布说明](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/release-notes/1.9.2.md)
- [1.9.2 UI 审计](../audits/2027-01-02-ui-caomei-ui-1.9.2.md)
- [移动端与响应式](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/guide/mobile.md)
- [移动端就绪矩阵](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/guide/mobile-readiness.md)
- [主题与样式](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/design/theming.md)
- [1.6.0 移动手势组件调研](https://github.com/CaoMeiYouRen/caomei-ui/blob/master/docs/design/governance/2026-12-01-caomei-todo-mobile-component-research.md)

## 9. 变更记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-12-04 | v1.0 | 初版：按 1.5.0 重新评估移动能力、主题与剩余缺口 |
| 2026-12-06 | v1.1 | 按 1.6.0 重评：新增 11 组件、虚拟列表、17 语言；修正 1.5.0 能力面被提前计入的事实；剩余缺口改为组合契约 |
| 2026-12-26 | v1.2 | 按 1.9.1 复核：依赖面更新为 `^1.9.1`；补充 1.9.x 的 Dialog `maximizable`、Select `required`、MultiSelect 宽度修复、`--caomei-z-global`、DataTable / Rating 与 engines 收紧；同步 1.8.0 已交付的分组虚拟列表与 ActionSheet 多档高度 |
| 2027-01-02 | v1.3 | 按 1.9.2 复核：依赖面更新为 `^1.9.2`；补充 FormItem 标签聚焦可见控件、SelectButton / Slider 窄屏边界修复与 reka-ui / vue-table 传递更新；无应用层适配，视觉基线 5/5 通过 |
