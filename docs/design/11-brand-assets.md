# 品牌资产与图标规范

> 版本：v1.2 │ 日期：2026-12-08 │ 状态：已实现，通过专项 UI 复核与 Review Gate；待提交与最终人工验收
> 关联：[UI 设计审计](./08-ui-design-audit.md)、[caomei-ui 评估](./06-caomei-ui-reevaluation.md)、[技术架构](./02-architecture.md) §11.6

## 1. 结论

- 品牌标记（mark）：草莓 + 时钟 + 速度线，3D 玻璃质感；保留大尺寸细节，不扩展为 UI 图标体系。
- 亮暗图标共用同一张透明母版，只更换底板：浅色用奶白 `#f7efe3`，暗色用近黑 `#0e1013`。
- 应用图标与站内 logo 使用精细母版；favicon 使用简化矢量；简化 logo 保留为扁平 / 单色场景备用。
- 主色改为草莓红系，但正文与主按钮使用更深的红，品牌亮红只出现在图标与大尺寸图形。

## 2. 资产位置

| 路径 | 用途 |
| --- | --- |
| `assets/brand/mark-transparent.png` | 抠图后的透明母版，所有图标与 logo 的源文件 |
| `assets/brand/mark-maskable.png` | 去掉速度线的主体，仅用于 maskable 图标 |
| `assets/brand/favicon.svg` | 简化 favicon（红色底板 + 奶白表盘 + 绿叶） |
| `assets/brand/logo.svg` | 透明简化 logo 源文件（扁平 / 单色场景备用） |
| `assets/brand/source/icon-light.jpg` | 原始浅色图，保留用于复核与重新抠图 |
| `assets/brand/source/icon-dark.jpg` | 原始暗色图，保留用于复核与重新抠图 |
| `public/pwa-192x192.png` | PWA 192 安装图标（奶白底板） |
| `public/pwa-512x512.png` | PWA 512 安装图标（奶白底板） |
| `public/maskable-512x512.png` | maskable 图标（奶白底板，无速度线，主体 74% 安全区） |
| `public/apple-touch-icon.png` | Apple touch 图标（180，奶白不透明满版） |
| `public/favicon.svg` | 浏览器 favicon（简化 B 方案） |
| `public/favicon-16x16.png` | 16px favicon |
| `public/favicon-32x32.png` | 32px favicon |
| `public/favicon-48x48.png` | 48px favicon（ICO 源尺寸之一） |
| `public/favicon.ico` | 16 / 32 / 48 多尺寸 ICO |
| `public/brand/logo.svg` | 透明简化 logo（扁平 / 单色备用） |
| `public/brand/mark-96.png` | 侧栏 28px 使用的精细透明标记 |
| `public/brand/mark-128.png` | 登录 / 注册页 64px 使用的精细透明标记 |
| `public/brand/mark-192.png` | README / 中等尺寸使用的精细透明标记 |
| `public/brand/mark-512.png` | 高清透明标记（文档 / 大图） |
| `public/brand/icon-dark-512.png` | 暗色底板备选图标，不写入 manifest |

## 3. 颜色 token

| token | 亮色 | 暗色 | 用途 |
| --- | --- | --- | --- |
| `--caomei-color-primary` | `#c1121f` | `#ef7a7a` | 链接、文字、描边、选中态 |
| `--caomei-color-primary-solid` | `#c8102e` | `#ef7a7a` | 组件实底 / tone-primary |
| `--caomei-color-primary-foreground` | `#fff` | `#18181b` | 主按钮文字 |
| `--caomei-color-primary-text` | `#c1121f` | `#ef7a7a` | 主色文字 |
| 品牌红（图标 / 大图形） | `#e63946` | `#e63946` | 只用于 logo、图标、插画 |
| 奶白底板 | `#f7efe3` | — | 浅色应用图标 |
| 暗色底板 | — | `#0e1013` | 暗色应用图标 / 暗色主题 |

对比度：`#c1121f` / 白 6.22:1；`#c8102e` + 白字 5.88:1；暗色 `#ef7a7a` / `#0b0b0d` 7.24:1；暗色按钮文字 `#18181b` / `#ef7a7a` 6.53:1。品牌红 `#e63946` / 白仅 4.17:1，不用于正文。

> `CaomeiButton variant="primary"` 使用 `--caomei-color-primary`（`#c1121f` / `#ef7a7a`）；`primary-solid` 供 `tone-primary` 或其他需要独立实底的组件。两者都通过白字 / 深字对比。

## 4. 使用规则

1. 应用图标、maskable、Apple touch 必须使用满版不透明底板；不要依赖透明圆角。
2. 透明母版只用于站内 logo、favicon、关于页和宣传物料；不要把透明 PNG 直接当唯一安装图标。
3. 16 / 32px 使用简化 favicon，不缩精细母版；速度线在 favicon 中移除。
4. 同一张母版生成亮暗两套图标；不要在两张原始图之间来回切换，避免细节跳动。
5. Web/PWA 无法按 `prefers-color-scheme` 自动切换安装图标；manifest 默认使用奶白底板，暗色图标作为备选资产。
6. 图标最小留白：普通 `any` 图标主体约占 78%；maskable 使用无速度线主体并缩到 74%，避免圆形遮罩裁出半截速度线。
7. 表单控件焦点表达使用 `caomei-ui 1.8.0` 默认的中性边框加深 + 中性微光（`--caomei-field-focus-border-color: var(--caomei-color-text)`、`--caomei-field-focus-shadow` 12%），应用不再重复覆盖；通用 `:focus-visible` 仍使用 primary。

## 5. 重新生成

```bash
pnpm icons:generate
```

脚本：[`scripts/generate-pwa-icons.mjs`](../../scripts/generate-pwa-icons.mjs)。依赖 `sharp` 处理缩放、合成与 SVG 渲染；源文件变化后重新运行，不要手工导出多套尺寸。

重新抠图后，除 `mark-transparent.png` 外还要同步生成 `mark-maskable.png`：保留透明通道中最大的连通主体，去掉四条速度线。maskable 专用图不参与普通图标生成。

## 6. 审查记录

- 2026-12-08：透明母版人工审查通过；确认去掉粉色底板、底部投影和底部弧线，保留表盘、籽、叶子高光与速度线。
- 2026-12-08：favicon 选择 B（红色底板 + 奶白表盘 + 绿叶），理由是 16 / 32px 可读性明显优于透明 A 方案。
- 2026-12-08：实现阶段专项 UI 复核通过：侧栏 logo 28px、登录页 64px、favicon 16 / 32px 在亮暗背景下均可见；320 / 390 / 768 / 1024 / 1440 无横向溢出。证据见 [`docs/audits/2026-12-08-brand-ui.md`](../audits/2026-12-08-brand-ui.md)。
- 2026-12-08：Review Gate Pass（工作区未提交）。审查记录：`artifacts/review-gate/2026-12-08-brand.md`（gitignored）。
- 2026-12-19：caomei-ui 1.8.0 起默认提供文本控件中性焦点，移除应用层 `.caomei-field` / `.caomei-select` 焦点 token 覆盖；证据见 [caomei-ui 1.8.0 升级视觉回归](../audits/2026-12-19-ui-caomei-ui-1.8.md)。
