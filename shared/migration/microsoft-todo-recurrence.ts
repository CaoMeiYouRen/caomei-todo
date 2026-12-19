import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'
import { isValidTimeZone } from '../recurrence'

dayjs.extend(utc)
dayjs.extend(timezone)

export interface GraphRecurrencePattern {
    type?: string
    interval?: number
    daysOfWeek?: string[]
    dayOfMonth?: number
    index?: string
    firstDayOfWeek?: string
    month?: number
}

export interface GraphRecurrenceRange {
    type?: string
    startDate?: string
    endDate?: string
    numberOfOccurrences?: number
    recurrenceTimeZone?: string
}

export interface GraphPatternedRecurrence {
    pattern?: GraphRecurrencePattern
    range?: GraphRecurrenceRange
}

export interface RecurrenceWarning {
    code: string
    message: string
}

export interface ConvertedRecurrence {
    rrule: string
    rruleDtstart: string
    tz: string
}

export interface ConvertRecurrenceResult {
    recurrence: ConvertedRecurrence | null
    warnings: RecurrenceWarning[]
}

const WINDOWS_TO_IANA: Record<string, string> = {
    UTC: 'UTC',
    'Coordinated Universal Time': 'UTC',
    'GMT Standard Time': 'Europe/London',
    'W. Europe Standard Time': 'Europe/Berlin',
    'Central Europe Standard Time': 'Europe/Budapest',
    'Romance Standard Time': 'Europe/Paris',
    'China Standard Time': 'Asia/Shanghai',
    'Tokyo Standard Time': 'Asia/Tokyo',
    'Singapore Standard Time': 'Asia/Singapore',
    'India Standard Time': 'Asia/Kolkata',
    'Eastern Standard Time': 'America/New_York',
    'Central Standard Time': 'America/Chicago',
    'Pacific Standard Time': 'America/Los_Angeles',
    'AUS Eastern Standard Time': 'Australia/Sydney',
}

const DAY_NAMES: Record<string, string> = {
    sunday: 'SU',
    monday: 'MO',
    tuesday: 'TU',
    wednesday: 'WE',
    thursday: 'TH',
    friday: 'FR',
    saturday: 'SA',
}

const INDEX_NAMES: Record<string, number> = {
    first: 1,
    second: 2,
    third: 3,
    fourth: 4,
    last: -1,
}

/** 把 Graph 的 Windows / IANA 时区名归一为 IANA；无效或无值时回退并给出告警。 */
export function normalizeGraphTimeZone(
    value: string | undefined | null,
    fallback = 'UTC',
): { timeZone: string, warning?: RecurrenceWarning } {
    const trimmed = value?.trim()
    if (!trimmed) {
        return { timeZone: fallback }
    }
    if (isValidTimeZone(trimmed)) {
        return { timeZone: trimmed }
    }
    const mapped = WINDOWS_TO_IANA[trimmed]
    if (mapped) {
        return { timeZone: mapped }
    }
    if (isValidTimeZone(fallback)) {
        return {
            timeZone: fallback,
            warning: {
                code: 'timezone_fallback',
                message: `无法识别时区「${trimmed}」，已回退为 ${fallback}`,
            },
        }
    }
    return {
        timeZone: 'UTC',
        warning: {
            code: 'timezone_fallback',
            message: `无法识别时区「${trimmed}」与回退时区「${fallback}」，已回退为 UTC`,
        },
    }
}

function normalizeGraphDateTime(value: string): string {
    return value
        .trim()
        .replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})\.(\d{1,3})\d*/, '$1.$2')
}

function isValidCalendarDate(dateKey: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        return false
    }
    const [year, month, day] = dateKey.split('-').map(Number) as [number, number, number]
    const calendar = new Date(Date.UTC(year, month - 1, day))
    return calendar.getUTCFullYear() === year
        && calendar.getUTCMonth() === month - 1
        && calendar.getUTCDate() === day
}

/** 解析 Graph 的 dateTimeTimeZone；无偏移时按指定时区墙上时间转 UTC，非法日期 / 时间返回 null。 */
export function graphDateTimeToIso(
    value: string | undefined | null,
    timeZone: string | undefined | null,
    fallbackTimeZone = 'UTC',
): string | null {
    const trimmed = value?.trim()
    if (!trimmed) {
        return null
    }
    const normalized = normalizeGraphDateTime(trimmed)
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})?$/.exec(normalized)
    if (!match) {
        return null
    }
    const [, dateKey, hourText, minuteText, secondText, , offsetText] = match
    if (!dateKey || !hourText || !minuteText || !secondText || !isValidCalendarDate(dateKey)) {
        return null
    }
    const hour = Number(hourText)
    const minute = Number(minuteText)
    const second = Number(secondText)
    if (hour > 23 || minute > 59 || second > 59) {
        return null
    }
    if (offsetText) {
        if (offsetText.toUpperCase() !== 'Z') {
            const offset = /^([+-])(\d{2}):(\d{2})$/.exec(offsetText)
            if (!offset || Number(offset[2]) > 23 || Number(offset[3]) > 59) {
                return null
            }
        }
        const parsed = Date.parse(normalized)
        return Number.isNaN(parsed) ? null : new Date(parsed).toISOString()
    }
    const zone = normalizeGraphTimeZone(timeZone, fallbackTimeZone).timeZone
    try {
        const parsed = dayjs.tz(normalized, zone)
        if (!parsed.isValid()) {
            return null
        }
        if (parsed.format('YYYY-MM-DD') !== dateKey || parsed.hour() !== hour
            || parsed.minute() !== minute || parsed.second() !== second) {
            return null
        }
        return parsed.toISOString()
    } catch {
        return null
    }
}

function dateKeyToIso(dateKey: string, timeZone: string, endOfDay = false): string | null {
    if (!isValidCalendarDate(dateKey)) {
        return null
    }
    const wall = `${dateKey}T${endOfDay ? '23:59:59' : '00:00:00'}`
    try {
        const parsed = dayjs.tz(wall, timeZone)
        return parsed.isValid() && parsed.format('YYYY-MM-DD') === dateKey ? parsed.toISOString() : null
    } catch {
        return null
    }
}

function toRruleDay(day: string): string | null {
    return DAY_NAMES[day.trim().toLowerCase()] ?? null
}

function normalizeDays(days: string[] | undefined, warnings: RecurrenceWarning[]): string[] {
    const mapped: string[] = []
    for (const day of days ?? []) {
        const value = toRruleDay(day)
        if (!value) {
            warnings.push({ code: 'recurrence_invalid_day', message: `无法识别星期值「${day}」，已忽略` })
            continue
        }
        if (!mapped.includes(value)) {
            mapped.push(value)
        }
    }
    return mapped
}

/**
 * 把 Graph patternedRecurrence 转为项目 RRULE 三件套。
 *
 * 多个 daysOfWeek 的 relativeMonthly / relativeYearly 无法等价表达时，取第一个星期并写告警；
 * 无法确认的规则返回 null，不静默生成错误规则。
 */
export function convertGraphRecurrence(
    recurrence: GraphPatternedRecurrence | null | undefined,
    options: { defaultTimeZone?: string } = {},
): ConvertRecurrenceResult {
    const warnings: RecurrenceWarning[] = []
    if (!recurrence?.pattern || !recurrence.range) {
        return { recurrence: null, warnings: [{ code: 'recurrence_missing', message: '缺少 pattern 或 range' }] }
    }
    const fallbackTimeZone = options.defaultTimeZone ?? 'UTC'
    const timeZoneResult = normalizeGraphTimeZone(
        recurrence.range.recurrenceTimeZone,
        fallbackTimeZone,
    )
    if (timeZoneResult.warning) {
        warnings.push(timeZoneResult.warning)
    }
    const tz = timeZoneResult.timeZone
    const startDate = recurrence.range.startDate?.trim()
    if (!startDate) {
        return { recurrence: null, warnings: [...warnings, { code: 'recurrence_missing_start', message: '缺少 range.startDate' }] }
    }
    const dtstart = dateKeyToIso(startDate, tz)
    if (!dtstart) {
        return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_start', message: `无效开始日期「${startDate}」` }] }
    }

    const pattern = recurrence.pattern
    const rawInterval = pattern.interval
    if (typeof rawInterval !== 'number' || !Number.isFinite(rawInterval) || !Number.isInteger(rawInterval) || rawInterval < 1) {
        return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_interval', message: '重复规则缺少有效的正整数 interval' }] }
    }
    const interval = rawInterval
    const parts: string[] = []
    const days = normalizeDays(pattern.daysOfWeek, warnings)
    const index = pattern.index ? INDEX_NAMES[pattern.index.trim().toLowerCase()] : undefined
    const getRelativeDay = (): string | undefined => {
        if (days.length === 0) {
            return undefined
        }
        if (days.length > 1) {
            warnings.push({
                code: 'recurrence_multiple_days_unsupported',
                message: `relative 规则包含多个 daysOfWeek（${pattern.daysOfWeek?.join(', ')}），已取第一个 ${days[0]}`,
            })
        }
        return days[0]
    }

    switch (pattern.type?.trim()) {
        case 'daily':
            parts.push('FREQ=DAILY', `INTERVAL=${interval}`)
            break
        case 'weekly':
            if (days.length === 0) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_weekly_missing_days', message: '每周重复缺少 daysOfWeek' }] }
            }
            parts.push('FREQ=WEEKLY', `INTERVAL=${interval}`, `BYDAY=${days.join(',')}`)
            break
        case 'absoluteMonthly':
            if (typeof pattern.dayOfMonth !== 'number' || pattern.dayOfMonth < 1 || pattern.dayOfMonth > 31) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_day_of_month', message: '每月重复缺少有效 dayOfMonth' }] }
            }
            parts.push('FREQ=MONTHLY', `INTERVAL=${interval}`, `BYMONTHDAY=${pattern.dayOfMonth}`)
            break
        case 'relativeMonthly': {
            const relativeDay = getRelativeDay()
            if (!relativeDay || index === undefined) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_relative', message: 'relativeMonthly 缺少有效 daysOfWeek 或 index' }] }
            }
            parts.push('FREQ=MONTHLY', `INTERVAL=${interval}`, `BYDAY=${index}${relativeDay}`)
            break
        }
        case 'absoluteYearly':
            if (typeof pattern.month !== 'number' || pattern.month < 1 || pattern.month > 12
                || typeof pattern.dayOfMonth !== 'number' || pattern.dayOfMonth < 1 || pattern.dayOfMonth > 31) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_yearly', message: 'absoluteYearly 缺少有效 month 或 dayOfMonth' }] }
            }
            parts.push('FREQ=YEARLY', `INTERVAL=${interval}`, `BYMONTH=${pattern.month}`, `BYMONTHDAY=${pattern.dayOfMonth}`)
            break
        case 'relativeYearly': {
            const relativeDay = getRelativeDay()
            if (!relativeDay || index === undefined
                || typeof pattern.month !== 'number' || pattern.month < 1 || pattern.month > 12) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_relative_yearly', message: 'relativeYearly 缺少有效 month、daysOfWeek 或 index' }] }
            }
            parts.push('FREQ=YEARLY', `INTERVAL=${interval}`, `BYMONTH=${pattern.month}`, `BYDAY=${index}${relativeDay}`)
            break
        }
        default:
            return { recurrence: null, warnings: [...warnings, { code: 'recurrence_unknown_pattern', message: `不支持的重复类型「${pattern.type ?? ''}」` }] }
    }

    switch (recurrence.range.type?.trim()) {
        case 'noEnd':
            break
        case 'numbered': {
            const count = recurrence.range.numberOfOccurrences
            if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_count', message: 'numbered 重复缺少有效 numberOfOccurrences' }] }
            }
            parts.push(`COUNT=${count}`)
            break
        }
        case 'endDate': {
            const endDate = recurrence.range.endDate?.trim()
            if (!endDate) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_missing_end', message: 'endDate 重复缺少 endDate' }] }
            }
            if (endDate < startDate) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_end_before_start', message: `结束日期 ${endDate} 早于开始日期 ${startDate}` }] }
            }
            const endIso = dateKeyToIso(endDate, tz, true)
            if (!endIso) {
                return { recurrence: null, warnings: [...warnings, { code: 'recurrence_invalid_end', message: `无效结束日期「${endDate}」` }] }
            }
            const until = dayjs(endIso).utc().format('YYYYMMDD[T]HHmmss[Z]')
            parts.push(`UNTIL=${until}`)
            break
        }
        default:
            return { recurrence: null, warnings: [...warnings, { code: 'recurrence_unknown_range', message: `不支持的重复范围「${recurrence.range.type ?? ''}」` }] }
    }

    return { recurrence: { rrule: parts.join(';'), rruleDtstart: dtstart, tz }, warnings }
}
