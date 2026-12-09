import type { WeekStart } from '../types/preferences'
import { dateFromKey, weekDays } from './grid'

/**
 * 周视图标题使用闭区间：返回首日与末日 key（不依赖 UTC 解析）。
 */
export function weekTitleRange(anchorKey: string, weekStart: WeekStart = 'monday'): { from: string, to: string } {
    const days = weekDays(anchorKey, weekStart)
    return { from: days[0]!, to: days[6]! }
}

/** 日期 key 的本地星期索引；用 dateFromKey 避免 date-only 字符串按 UTC 解析。 */
export function weekdayIndex(key: string): number {
    return dateFromKey(key).getDay()
}
