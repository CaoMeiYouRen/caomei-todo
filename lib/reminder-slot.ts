import type { ReminderAnchor } from '~~/shared/types/reminders'

export interface ReminderSlot {
    anchor: ReminderAnchor
    offsetSeconds?: number | null
    absoluteAt?: string | null
}

/**
 * 同一任务上「同一时间点」的提醒只应存在一条：
 * 相对提醒比较 anchor + 偏移量，绝对提醒比较 anchor + 绝对时间。
 */
export function isSameReminderSlot(left: ReminderSlot, right: ReminderSlot): boolean {
    if (left.anchor !== right.anchor) {
        return false
    }
    if (left.anchor === 'absolute') {
        return normalizeTime(left.absoluteAt) === normalizeTime(right.absoluteAt)
    }
    return (left.offsetSeconds ?? null) === (right.offsetSeconds ?? null)
}

function normalizeTime(value: string | null | undefined): string | null {
    if (!value) {
        return null
    }
    const time = Date.parse(value)
    return Number.isNaN(time) ? String(value) : new Date(time).toISOString()
}

/**
 * 渠道是集合语义：重复勾选 / 重复提交同一渠道只保留一次。
 */
export function uniqueChannels<T extends string>(channels: readonly T[]): T[] {
    return [...new Set(channels)]
}
