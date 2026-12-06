import { describe, expect, it } from 'vitest'
import { createReminderSchema, updateReminderSchema } from '../../../shared/validation/reminders'

describe('提醒校验', () => {
    it('相对到期提醒接受偏移量并填充默认值', () => {
        const result = createReminderSchema.parse({
            anchor: 'due',
            offsetSeconds: -900,
        })
        expect(result.channels).toEqual(['webpush'])
        expect(result.escalateAfterSeconds).toBe(300)
    })

    it('绝对时间提醒必须提供 absoluteAt', () => {
        const result = createReminderSchema.safeParse({ anchor: 'absolute' })
        expect(result.success).toBe(false)
    })

    it('相对提醒不能缺少 offsetSeconds', () => {
        const result = createReminderSchema.safeParse({ anchor: 'scheduled_start' })
        expect(result.success).toBe(false)
    })

    it('提醒通道不能重复', () => {
        const result = createReminderSchema.safeParse({
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush', 'webpush'],
        })
        expect(result.success).toBe(false)
    })

    it('更新必须至少提供一个字段', () => {
        const result = updateReminderSchema.safeParse({})
        expect(result.success).toBe(false)
    })
})
