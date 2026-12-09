# 列表背景图

> 版本：v1.0 │ 日期：2026-12-09
> 对应条目：M6.1.1；门槛 G-M6-1。

## 1. 形态

- **预设背景**：8 张随包 SVG 渐变，key 形如 `preset:aurora`，静态资源在 `public/backgrounds/`，构建后由站点直接提供。预设不写入 `data` 目录、不进入备份、不参与删除。
- **自定义背景**：key 形如 `custom:<uuid>.<jpg|png|webp>`，文件存 `LIST_BACKGROUNDS_DIR`（默认 `./data/list-backgrounds`），纳入备份；单列表仅 1 张，替换 / 清除时删除旧文件。
- **回退**：key 为空、文件缺失或读取失败时回退纯色列表头，不报错。

## 2. 素材来源与授权

| 项 | 说明 |
| --- | --- |
| 生成方式 | 8 张预设由本项目自绘 SVG（`linearGradient` + `radialGradient`），无第三方素材、无外部授权依赖 |
| 文件 | `public/backgrounds/preset-{aurora,sunset,ocean,forest,lilac,sand,berry,midnight}.svg` |
| 尺寸 | 1600 × 480，`background-size: cover` |
| 修改约定 | 直接编辑 SVG；不引入网络图片或需授权的摄影素材 |

## 3. 校验与权限

- 上传上限 5MB；只接受 JPEG / PNG / WebP，按文件头（magic byte）识别，不信任客户端 MIME；类型或大小不符返回 400 且不落盘。
- 写入要求 owner / editor（viewer 403）；非成员与不存在统一 404。
- 自定义文件名由服务端生成 UUID，路径解析限制在背景目录内，拒绝路径穿越。
- 读取接口 `GET /api/lists/:id/background` 需要 viewer 及以上权限。

## 4. 渲染

- 列表头仅在存在背景时加载图片；背景层 + 暗色渐变遮罩（0.58 → 0.68）叠在列表名下方。
- 列表名为白色文字并带轻微阴影；遮罩按最亮背景估算，白字对比度 ≥ 4.5:1。
- ≤1023px（与导航栏断点一致）有背景时隐藏列表头标题，改由导航栏显示列表名；列表头保留计数与操作，标题不重复。桌面宽度下标题允许换行，不截断。
- 背景态按钮与成员徽标使用 55% 深底，保证白字在最亮背景上仍达到 4.5:1；侧栏仍只用颜色与图标，不加载背景图。

## 5. 备份与清理

- `pnpm db:backup` 同时复制数据库、附件目录与背景目录；manifest 记录 `backgroundsDir`、`backgrounds` 与 `backgroundsDirExists`。
- 列表软删除保留自定义文件；`purgeExpiredTrash` 物理删除过期列表时，在事务提交后删除对应文件（预设无需处理）。

## 6. 证据

- 单测：`tests/unit/list-backgrounds/backgrounds.spec.ts`（文件头识别、5MB 上限、预设 / 自定义、替换与清除、缺失回退、权限、路径穿越、清理）。
- e2e：`tests/e2e/backgrounds.spec.ts`（预设、上传、清除、刷新保持、非法类型与超大文件拒绝）。
- 真实浏览器：320 / 390 / 768 / 1024 / 1440 / 1920 亮暗与 720 宽（200% 等效）无横向溢出、无标题截断（截图见 `artifacts/ui-check/backgrounds/`，不入库）。≤1023px 时列表名由导航栏省略号截断，属于导航层既有行为。
