import { describe, expect, it } from 'vitest'
import { weekDays } from '../../../shared/calendar/grid'
import { weekTitleRange, weekdayIndex } from '../../../shared/calendar/labels'

describe('日历本地化辅助', () => {
    it('周标题使用 7 天闭区间，与网格末日一致', () => {
        const range = weekTitleRange('2026-12-09')
        const days = weekDays('2026-12-09')
        expect(range.from).toBe(days[0])
        expect(range.to).toBe(days[6])
        expect(range.to).toBe('2026-12-13')
    })

    it('周日开始时标题区间随网格偏移', () => {
        const range = weekTitleRange('2026-12-09', 'sunday')
        const days = weekDays('2026-12-09', 'sunday')
        expect(range.from).toBe(days[0])
        expect(range.to).toBe(days[6])
        expect(range.from).toBe('2026-12-06')
        expect(range.to).toBe('2026-12-12')
    })

    it('日期 key 的星期按本地时间计算，不受 UTC 解析偏移影响', () => {
        expect(weekdayIndex('2026-12-09')).toBe(new Date(2026, 11, 9).getDay())
        expect(weekdayIndex('2026-12-01')).toBe(new Date(2026, 11, 1).getDay())
    })
})
