import { describe, expect, it } from 'vitest'
import { firstOccurrence, isValidRRule, nextOccurrence, occurrencesBetween } from '../../../shared/recurrence'

describe('重复规则', () => {
    it('校验 RRULE 与非法规则', () => {
        expect(isValidRRule('FREQ=DAILY;INTERVAL=1')).toBe(true)
        expect(isValidRRule('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR')).toBe(true)
        expect(isValidRRule('NOT_A_RULE')).toBe(false)
    })

    it('每天在同一本地时间推进', () => {
        const next = nextOccurrence(
            'FREQ=DAILY',
            '2026-12-06T01:00:00.000Z',
            'Asia/Shanghai',
            '2026-12-06T01:00:00.000Z',
        )
        expect(next).toBe('2026-12-07T01:00:00.000Z')
    })

    it('跨春季 DST 保持本地 09:00', () => {
        const start = '2026-03-07T14:00:00.000Z'
        const next = nextOccurrence('FREQ=DAILY', start, 'America/New_York', start)
        expect(next).toBe('2026-03-08T13:00:00.000Z')
    })

    it('不存在的本地时间向后顺延一小时', () => {
        const start = '2026-03-07T07:30:00.000Z'
        const next = nextOccurrence('FREQ=DAILY', start, 'America/New_York', start)
        expect(next).toBe('2026-03-08T07:30:00.000Z')
    })

    it('重复的本地时间取第一次', () => {
        const start = '2026-10-31T05:30:00.000Z'
        const next = nextOccurrence('FREQ=DAILY', start, 'America/New_York', start)
        expect(next).toBe('2026-11-01T05:30:00.000Z')
    })

    it('支持工作日规则与首次 occurrence', () => {
        const start = '2026-12-04T01:00:00.000Z'
        const first = firstOccurrence('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', start, 'Asia/Shanghai')
        expect(first).toBe(start)
        const next = nextOccurrence('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', start, 'Asia/Shanghai', start)
        expect(next).toBe('2026-12-07T01:00:00.000Z')
    })

    it('COUNT 耗尽后返回 null', () => {
        const start = '2026-12-06T01:00:00.000Z'
        const next = nextOccurrence('FREQ=DAILY;COUNT=1', start, 'Asia/Shanghai', start)
        expect(next).toBeNull()
    })

    it('列出窗口内的 occurrence，含端点并保持本地时间', () => {
        const start = '2026-12-07T01:00:00.000Z'
        const occurrences = occurrencesBetween(
            'FREQ=DAILY',
            start,
            'Asia/Shanghai',
            '2026-12-07T00:00:00.000Z',
            '2026-12-09T01:00:00.000Z',
        )
        expect(occurrences).toEqual([
            '2026-12-07T01:00:00.000Z',
            '2026-12-08T01:00:00.000Z',
            '2026-12-09T01:00:00.000Z',
        ])
    })
})
