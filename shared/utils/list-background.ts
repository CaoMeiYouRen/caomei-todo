export interface ListBackgroundPreset {
    /** 持久化 key，形如 `preset:aurora`。 */
    key: string
    /** 构建后可直接引用的静态资源路径。 */
    url: string
    /** i18n 名称 key。 */
    labelKey: string
}

/**
 * 随包预设背景：只存 key，不写入 data 目录、不入备份、不可删除。
 * 资源为项目自绘 SVG 渐变（见 public/backgrounds 与交付说明）。
 */
export const LIST_BACKGROUND_PRESETS: readonly ListBackgroundPreset[] = [
    { key: 'preset:aurora', url: '/backgrounds/preset-aurora.svg', labelKey: 'background.presetAurora' },
    { key: 'preset:sunset', url: '/backgrounds/preset-sunset.svg', labelKey: 'background.presetSunset' },
    { key: 'preset:ocean', url: '/backgrounds/preset-ocean.svg', labelKey: 'background.presetOcean' },
    { key: 'preset:forest', url: '/backgrounds/preset-forest.svg', labelKey: 'background.presetForest' },
    { key: 'preset:lilac', url: '/backgrounds/preset-lilac.svg', labelKey: 'background.presetLilac' },
    { key: 'preset:sand', url: '/backgrounds/preset-sand.svg', labelKey: 'background.presetSand' },
    { key: 'preset:berry', url: '/backgrounds/preset-berry.svg', labelKey: 'background.presetBerry' },
    { key: 'preset:midnight', url: '/backgrounds/preset-midnight.svg', labelKey: 'background.presetMidnight' },
]

const PRESET_MAP = new Map(LIST_BACKGROUND_PRESETS.map((preset) => [preset.key, preset]))

export function isPresetBackgroundKey(key: string | null | undefined): key is string {
    return typeof key === 'string' && PRESET_MAP.has(key)
}

export function isCustomBackgroundKey(key: string | null | undefined): boolean {
    return typeof key === 'string' && key.startsWith('custom:')
}

/**
 * 列表头背景地址：预设走静态资源，自定义走鉴权接口并带版本号避免缓存。
 */
export function listBackgroundUrl(
    key: string | null | undefined,
    listId: string,
    version: string | number,
): string | null {
    if (!key) {
        return null
    }
    if (isPresetBackgroundKey(key)) {
        return PRESET_MAP.get(key)?.url ?? null
    }
    if (isCustomBackgroundKey(key)) {
        return `/api/lists/${listId}/background?v=${encodeURIComponent(String(version))}`
    }
    return null
}
