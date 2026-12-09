import type { WeekStart } from '../types/preferences'

/**
 * 日历网格的纯日期计算；全部按本地日期键处理，避免 UTC 与用户时区错位。
 */

export function dateKeyOf(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

export function dateFromKey(key: string): Date {
    const [year, month, day] = key.split('-').map(Number)
    return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12, 0, 0, 0)
}

export function addDaysKey(key: string, days: number): string {
    const date = dateFromKey(key)
    date.setDate(date.getDate() + days)
    return dateKeyOf(date)
}

export function addMonthsKey(key: string, months: number): string {
    const date = dateFromKey(key)
    const day = date.getDate()
    date.setDate(1)
    date.setMonth(date.getMonth() + months)
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
    date.setDate(Math.min(day, lastDay))
    return dateKeyOf(date)
}

/** 默认周一为一周起点；周日开始时按 getDay() 回退。 */
export function startOfWeekKey(key: string, weekStart: WeekStart = 'monday'): string {
    const date = dateFromKey(key)
    const offset = weekStart === 'sunday' ? date.getDay() : (date.getDay() + 6) % 7
    date.setDate(date.getDate() - offset)
    return dateKeyOf(date)
}

export function weekDays(key: string, weekStart: WeekStart = 'monday'): string[] {
    const start = startOfWeekKey(key, weekStart)
    return Array.from({ length: 7 }, (_, index) => addDaysKey(start, index))
}

/** 月视图固定 6 行 × 7 列，从包含 1 号的周首日（按 weekStart）开到 42 天。 */
export function monthGridDays(key: string, weekStart: WeekStart = 'monday'): string[] {
    const date = dateFromKey(key)
    const first = new Date(date.getFullYear(), date.getMonth(), 1, 12)
    const start = startOfWeekKey(dateKeyOf(first), weekStart)
    return Array.from({ length: 42 }, (_, index) => addDaysKey(start, index))
}

export function isSameMonth(key: string, monthKey: string): boolean {
    return key.slice(0, 7) === monthKey.slice(0, 7)
}

function startIso(key: string): string {
    const date = dateFromKey(key)
    date.setHours(0, 0, 0, 0)
    return date.toISOString()
}

export function weekRange(key: string, weekStart: WeekStart = 'monday'): { from: string, to: string } {
    const start = startOfWeekKey(key, weekStart)
    return { from: startIso(start), to: startIso(addDaysKey(start, 7)) }
}

export function monthRange(key: string, weekStart: WeekStart = 'monday'): { from: string, to: string } {
    const days = monthGridDays(key, weekStart)
    const start = days[0] ?? key
    return { from: startIso(start), to: startIso(addDaysKey(start, 42)) }
}

export function formatMonthTitle(key: string): string {
    const date = dateFromKey(key)
    return `${date.getFullYear()}年${date.getMonth() + 1}月`
}

export function formatWeekTitle(key: string, weekStart: WeekStart = 'monday'): string {
    const days = weekDays(key, weekStart)
    const start = dateFromKey(days[0] ?? key)
    const end = dateFromKey(days[6] ?? key)
    const startLabel = `${start.getMonth() + 1}月${start.getDate()}日`
    const endLabel = end.getMonth() === start.getMonth()
        ? `${end.getDate()}日`
        : `${end.getMonth() + 1}月${end.getDate()}日`
    return `${startLabel} – ${endLabel}`
}

export function weekdayLabel(key: string): string {
    return ['日', '一', '二', '三', '四', '五', '六'][dateFromKey(key).getDay()] ?? ''
}

export function dayNumber(key: string): number {
    return dateFromKey(key).getDate()
}
