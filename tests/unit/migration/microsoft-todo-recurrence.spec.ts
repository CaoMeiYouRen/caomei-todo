import { describe, expect, it } from 'vitest'
import {
    convertGraphRecurrence,
    graphDateTimeToIso,
    normalizeGraphTimeZone,
    type GraphPatternedRecurrence,
} from '../../../shared/migration/microsoft-todo-recurrence'

describe('Graph 时区与日期时间', () => {
    it('把 Windows 时区名映射为 IANA，并解析墙上时间', () => {
        expect(normalizeGraphTimeZone('China Standard Time')).toEqual({ timeZone: 'Asia/Shanghai' })
        expect(graphDateTimeToIso('2026-12-09T15:00:00.0000000', 'China Standard Time')).toBe('2026-12-09T07:00:00.000Z')
        expect(graphDateTimeToIso('2026-12-09T15:00:00.000Z', 'Asia/Shanghai')).toBe('2026-12-09T15:00:00.000Z')
        expect(graphDateTimeToIso('', 'UTC')).toBeNull()
        expect(graphDateTimeToIso('2026-02-31T10:00:00', 'UTC')).toBeNull()
        expect(graphDateTimeToIso('2026-02-31T10:00:00Z', 'Asia/Shanghai')).toBeNull()
        expect(graphDateTimeToIso('2026-13-01T10:00:00', 'UTC')).toBeNull()
        expect(graphDateTimeToIso('2026-12-09T25:00:00Z', 'UTC')).toBeNull()
        expect(graphDateTimeToIso('2026-03-08T02:30:00', 'America/New_York')).toBeNull()
    })

    it('无法识别的时区回退并告警', () => {
        const result = normalizeGraphTimeZone('Not/AZone', 'Asia/Shanghai')
        expect(result.timeZone).toBe('Asia/Shanghai')
        expect(result.warning?.code).toBe('timezone_fallback')
    })
})

describe('Graph recurrence → RRULE', () => {
    const base: GraphPatternedRecurrence = {
        pattern: { type: 'daily', interval: 2 },
        range: { type: 'numbered', startDate: '2026-12-09', numberOfOccurrences: 5, recurrenceTimeZone: 'China Standard Time' },
    }

    it('daily + numbered 生成 INTERVAL/COUNT 与 UTC DTSTART', () => {
        const result = convertGraphRecurrence(base)
        expect(result.warnings).toEqual([])
        expect(result.recurrence).toEqual({
            rrule: 'FREQ=DAILY;INTERVAL=2;COUNT=5',
            rruleDtstart: '2026-12-08T16:00:00.000Z',
            tz: 'Asia/Shanghai',
        })
    })

    it('weekly 按 daysOfWeek 输出 BYDAY；多星期不产生 relative 告警', () => {
        const result = convertGraphRecurrence({
            pattern: { type: 'weekly', interval: 1, daysOfWeek: ['monday', 'wednesday', 'friday'] },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        })
        expect(result.recurrence?.rrule).toBe('FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR')
        expect(result.warnings).toEqual([])
    })

    it('absoluteMonthly 与 absoluteYearly 输出月日字段', () => {
        expect(convertGraphRecurrence({
            pattern: { type: 'absoluteMonthly', interval: 3, dayOfMonth: 31 },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        }).recurrence?.rrule).toBe('FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=31')
        expect(convertGraphRecurrence({
            pattern: { type: 'absoluteYearly', interval: 1, month: 12, dayOfMonth: 9 },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        }).recurrence?.rrule).toBe('FREQ=YEARLY;INTERVAL=1;BYMONTH=12;BYMONTHDAY=9')
    })

    it('relativeMonthly / relativeYearly 映射 index；多个 daysOfWeek 取第一个并告警', () => {
        const monthly = convertGraphRecurrence({
            pattern: { type: 'relativeMonthly', interval: 1, daysOfWeek: ['thursday', 'friday'], index: 'second' },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        })
        expect(monthly.recurrence?.rrule).toBe('FREQ=MONTHLY;INTERVAL=1;BYDAY=2TH')
        expect(monthly.warnings.map((item) => item.code)).toContain('recurrence_multiple_days_unsupported')

        const yearly = convertGraphRecurrence({
            pattern: { type: 'relativeYearly', interval: 1, month: 11, daysOfWeek: ['friday'], index: 'last' },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        })
        expect(yearly.recurrence?.rrule).toBe('FREQ=YEARLY;INTERVAL=1;BYMONTH=11;BYDAY=-1FR')
    })

    it('endDate 按 recurrenceTimeZone 当地日终转 UTC', () => {
        const result = convertGraphRecurrence({
            pattern: { type: 'daily', interval: 1 },
            range: {
                type: 'endDate',
                startDate: '2026-12-09',
                endDate: '2026-12-31',
                recurrenceTimeZone: 'Asia/Shanghai',
            },
        })
        expect(result.recurrence?.rrule).toContain('UNTIL=20261231T155959Z')
    })

    it('DST 边界 endDate 按当地日终转 UTC', () => {
        const result = convertGraphRecurrence({
            pattern: { type: 'daily', interval: 1 },
            range: {
                type: 'endDate',
                startDate: '2026-03-07',
                endDate: '2026-03-09',
                recurrenceTimeZone: 'America/New_York',
            },
        })
        expect(result.recurrence?.rruleDtstart).toBe('2026-03-07T05:00:00.000Z')
        expect(result.recurrence?.rrule).toContain('UNTIL=20260310T035959Z')
    })

    it('严格校验日历日期与 interval，非法输入返回 null 并告警', () => {
        const invalidDate = convertGraphRecurrence({
            pattern: { type: 'daily', interval: 1 },
            range: { type: 'noEnd', startDate: '2026-02-31' },
        })
        expect(invalidDate.recurrence).toBeNull()
        expect(invalidDate.warnings.map((item) => item.code)).toContain('recurrence_invalid_start')

        const missingInterval = convertGraphRecurrence({
            pattern: { type: 'daily' },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        })
        expect(missingInterval.recurrence).toBeNull()
        expect(missingInterval.warnings.map((item) => item.code)).toContain('recurrence_invalid_interval')

        const invalidInterval = convertGraphRecurrence({
            pattern: { type: 'daily', interval: 0 },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        })
        expect(invalidInterval.recurrence).toBeNull()
        expect(invalidInterval.warnings.map((item) => item.code)).toContain('recurrence_invalid_interval')
    })

    it('无效规则返回 null 并写告警，不猜测规则', () => {
        const weekly = convertGraphRecurrence({
            pattern: { type: 'weekly', interval: 1 },
            range: { type: 'noEnd', startDate: '2026-12-09' },
        })
        expect(weekly.recurrence).toBeNull()
        expect(weekly.warnings.map((item) => item.code)).toContain('recurrence_weekly_missing_days')

        const missingStart = convertGraphRecurrence({
            pattern: { type: 'daily' },
            range: { type: 'noEnd' },
        })
        expect(missingStart.recurrence).toBeNull()
        expect(missingStart.warnings.map((item) => item.code)).toContain('recurrence_missing_start')
    })
})
