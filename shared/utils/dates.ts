/**
 * 本地日期键与时区工具：到期日期按用户本地日历解释。
 */

export function localDateKey(date: Date = new Date()): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

export function addDaysKey(key: string, days: number): string {
    const [year, month, day] = key.split('-').map(Number)
    const date = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1)
    date.setDate(date.getDate() + days)
    return localDateKey(date)
}

/**
 * 把本地日期键转为该时区当天 00:00 的 UTC 时间，与全天任务存储约定一致。
 */
export function localDayStartIso(key: string): string {
    const [year, month, day] = key.split('-').map(Number)
    return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0).toISOString()
}

export function currentTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function dueDateKey(dueAt: string | null): string {
    return dueAt ? localDateKey(new Date(dueAt)) : ''
}


export function isOverdue(dueAt: string | null): boolean {
    if (!dueAt) {
        return false
    }
    return dueDateKey(dueAt) < localDateKey()
}

/**
 * 到期时间是否带具体时刻：本地 00:00 视为「全天」，不展示时间。
 */
export function hasTimeOfDay(value: Date): boolean {
    return value.getHours() !== 0 || value.getMinutes() !== 0
}
