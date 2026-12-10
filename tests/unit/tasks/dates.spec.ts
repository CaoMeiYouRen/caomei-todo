import { describe, expect, it } from 'vitest'
import { hasTimeOfDay, localDayStartIso } from '../../../shared/utils/dates'

describe('到期时间展示', () => {
    it('本地 00:00 视为全天，不显示时刻', () => {
        const midnight = new Date(localDayStartIso('2026-12-10'))
        expect(hasTimeOfDay(midnight)).toBe(false)
    })

    it('带具体时刻时显示时间', () => {
        expect(hasTimeOfDay(new Date(2026, 11, 10, 18, 30))).toBe(true)
        expect(hasTimeOfDay(new Date(2026, 11, 10, 0, 15))).toBe(true)
    })
})
