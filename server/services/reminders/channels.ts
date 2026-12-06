import type { ReminderChannel } from '../../../shared/types/reminders'
import { reminderChannelsSchema } from '../../../shared/validation/reminders'

/**
 * 解析数据库中的通道 JSON；非法或空值退化为空数组。
 */
export function parseReminderChannels(raw: string): ReminderChannel[] {
    try {
        const parsed: unknown = JSON.parse(raw)
        const result = reminderChannelsSchema.safeParse(parsed)
        return result.success ? result.data : []
    } catch {
        return []
    }
}

export function serializeReminderChannels(channels: ReminderChannel[]): string {
    return JSON.stringify(channels)
}
