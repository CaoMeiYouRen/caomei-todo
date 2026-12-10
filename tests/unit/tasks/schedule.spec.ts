import { describe, expect, it } from 'vitest'
import { resolveScheduledEnd } from '../../../lib/task-schedule'

describe('开始时间与结束时间', () => {
    it('原结束晚于新开始时沿用', () => {
        const end = resolveScheduledEnd('2026-12-10T09:00:00.000Z', '2026-12-10T11:00:00.000Z')
        expect(end).toBe('2026-12-10T11:00:00.000Z')
    })

    it('原结束早于新开始时顺延一小时', () => {
        const end = resolveScheduledEnd('2026-12-10T12:00:00.000Z', '2026-12-10T09:00:00.000Z')
        expect(end).toBe('2026-12-10T13:00:00.000Z')
    })

    it('没有结束时按开始加一小时', () => {
        expect(resolveScheduledEnd('2026-12-10T09:30:00.000Z', null)).toBe('2026-12-10T10:30:00.000Z')
    })
})
