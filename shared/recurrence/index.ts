import * as rrule from 'rrule'
import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'

dayjs.extend(utc)
dayjs.extend(timezone)

const { RRule } = rrule

function normalizeRule(rule: string): string {
    return rule.replace(/^RRULE:/i, '').trim()
}

function wallDate(iso: string, timeZone: string): Date {
    const local = dayjs(iso).tz(timeZone)
    return new Date(Date.UTC(
        local.year(),
        local.month(),
        local.date(),
        local.hour(),
        local.minute(),
        local.second(),
    ))
}

function wallToInstant(wall: Date, timeZone: string): string {
    const pad = (value: number): string => String(value).padStart(2, '0')
    const naive = [
        `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}`,
        `${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}:${pad(wall.getUTCSeconds())}`,
    ].join('T')
    const base = dayjs.tz(naive, timeZone)
    // 秋季 DST 回拨时同一墙上时间出现两次；取第一次（更早的 UTC 时刻）。
    const candidates = [base.valueOf()]
    for (const deltaMinutes of [-120, -90, -60, -45, -30, 30, 45, 60, 90, 120]) {
        const instant = base.valueOf() + deltaMinutes * 60_000
        if (dayjs(instant).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss') === naive) {
            candidates.push(instant)
        }
    }
    return new Date(Math.min(...candidates)).toISOString()
}

export function isValidTimeZone(timeZone: string): boolean {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone })
        return true
    } catch {
        return false
    }
}

export function isValidRRule(rule: string): boolean {
    try {
        const parsed = RRule.parseString(normalizeRule(rule))
        new RRule(parsed)
        return true
    } catch {
        return false
    }
}

/**
 * 计算当前 occurrence 之后的下一次 occurrence。
 *
 * 以 IANA 时区的墙上时间展开，再转回 UTC；跨 DST 时本地时间保持不变。
 */
export function nextOccurrence(
    rule: string,
    dtstart: string,
    timeZone: string,
    after: string,
): string | null {
    const parsed = RRule.parseString(normalizeRule(rule))
    const recurrence = new RRule({
        ...parsed,
        dtstart: wallDate(dtstart, timeZone),
    })
    const next = recurrence.after(wallDate(after, timeZone), false)
    return next ? wallToInstant(next, timeZone) : null
}

/**
 * 规则在 dtstart 之后的第一次 occurrence；DTSTART 本身视为第一次。
 */
export function firstOccurrence(rule: string, dtstart: string, timeZone: string): string | null {
    const parsed = RRule.parseString(normalizeRule(rule))
    const recurrence = new RRule({
        ...parsed,
        dtstart: wallDate(dtstart, timeZone),
    })
    const next = recurrence.after(wallDate(dtstart, timeZone), true)
    return next ? wallToInstant(next, timeZone) : null
}

/**
 * 列出 [from, to] 内的 occurrence（含端点），按时间升序。
 *
 * 与 nextOccurrence 一致：先按任务时区的墙上时间展开，再转回 UTC。
 */
export function occurrencesBetween(
    rule: string,
    dtstart: string,
    timeZone: string,
    from: string,
    to: string,
): string[] {
    const parsed = RRule.parseString(normalizeRule(rule))
    const recurrence = new RRule({
        ...parsed,
        dtstart: wallDate(dtstart, timeZone),
    })
    const occurrences = recurrence.between(wallDate(from, timeZone), wallDate(to, timeZone), true)
    return occurrences.slice(0, 1000).map((occurrence) => wallToInstant(occurrence, timeZone))
}
