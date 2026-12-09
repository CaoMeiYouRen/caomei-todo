import { describe, expect, it } from 'vitest'
import {
    addDaysKey,
    addMonthsKey,
    dateFromKey,
    dateKeyOf,
    dayNumber,
    formatMonthTitle,
    formatWeekTitle,
    monthGridDays,
    monthRange,
    startOfWeekKey,
    weekDays,
    weekRange,
} from '../../../shared/calendar/grid'

describe('日历网格', () => {
    it('以周一为一周起点', () => {
        expect(startOfWeekKey('2026-12-07')).toBe('2026-12-07')
        expect(startOfWeekKey('2026-12-13')).toBe('2026-12-07')
        expect(weekDays('2026-12-09')).toEqual([
            '2026-12-07',
            '2026-12-08',
            '2026-12-09',
            '2026-12-10',
            '2026-12-11',
            '2026-12-12',
            '2026-12-13',
        ])
    })

    it('周日为一周起点时网格与区间整体偏移一天', () => {
        expect(startOfWeekKey('2026-12-09', 'sunday')).toBe('2026-12-06')
        expect(weekDays('2026-12-09', 'sunday')).toEqual([
            '2026-12-06',
            '2026-12-07',
            '2026-12-08',
            '2026-12-09',
            '2026-12-10',
            '2026-12-11',
            '2026-12-12',
        ])
        const days = monthGridDays('2026-12-15', 'sunday')
        expect(days).toHaveLength(42)
        expect(days[0]).toBe('2026-11-29')
        expect(days[41]).toBe('2027-01-09')
        expect(weekRange('2026-12-09', 'sunday')).toEqual({
            from: new Date(2026, 11, 6, 0, 0, 0, 0).toISOString(),
            to: new Date(2026, 11, 13, 0, 0, 0, 0).toISOString(),
        })
        expect(monthRange('2026-12-15', 'sunday').from).toBe(new Date(2026, 10, 29, 0, 0, 0, 0).toISOString())
        expect(formatWeekTitle('2026-12-09', 'sunday')).toBe('12月6日 – 12日')
    })

    it('月视图固定 42 天并从周一开始', () => {
        const days = monthGridDays('2026-12-15')
        expect(days).toHaveLength(42)
        expect(days[0]).toBe('2026-11-30')
        expect(days[41]).toBe('2027-01-10')
    })

    it('跨月与跨年加减保持日期有效', () => {
        expect(addMonthsKey('2026-01-31', 1)).toBe('2026-02-28')
        expect(addMonthsKey('2026-12-31', 1)).toBe('2027-01-31')
        expect(addDaysKey('2026-12-31', 1)).toBe('2027-01-01')
    })

    it('区间覆盖整周 / 整月网格', () => {
        expect(weekRange('2026-12-09')).toEqual({
            from: new Date(2026, 11, 7, 0, 0, 0, 0).toISOString(),
            to: new Date(2026, 11, 14, 0, 0, 0, 0).toISOString(),
        })
        const range = monthRange('2026-12-15')
        expect(new Date(range.from).getDate()).toBe(30)
        expect(new Date(range.from).getMonth()).toBe(10)
    })

    it('标题与日期数字可读', () => {
        expect(formatMonthTitle('2026-12-07')).toBe('2026年12月')
        expect(dayNumber('2026-12-07')).toBe(7)
        expect(dateKeyOf(dateFromKey('2026-12-07'))).toBe('2026-12-07')
    })
})
