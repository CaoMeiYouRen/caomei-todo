import type { DispatchResult, FireDispatcher, ReminderFireRow } from './types'

/**
 * M2.3 / M2.4 接入 Web Push 与外部通道前，tick 的占位投递器。
 *
 * 返回不可重试失败，避免把 fire 永久留在 sending；测试通过 dispatcher 注入替换。
 */
export const dispatchFire: FireDispatcher = async (fire: ReminderFireRow): Promise<DispatchResult> => ({
    ok: false,
    error: `通道 ${fire.channel} 尚未配置投递器`,
    retryable: false,
})
