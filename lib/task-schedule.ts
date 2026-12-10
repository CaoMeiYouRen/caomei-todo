/**
 * 开始时间与结束时间的最小一致性约束：结束不早于开始。
 * 用户只改开始时，沿用原结束；原结束缺失或早于新开始则顺延一小时。
 */
export function resolveScheduledEnd(startIso: string, currentEndIso: string | null | undefined): string {
    const start = Date.parse(startIso)
    const currentEnd = currentEndIso ? Date.parse(currentEndIso) : Number.NaN
    if (!Number.isNaN(currentEnd) && currentEnd >= start) {
        return new Date(currentEnd).toISOString()
    }
    return new Date(start + 3_600_000).toISOString()
}
