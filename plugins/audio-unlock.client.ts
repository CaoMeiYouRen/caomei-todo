import { unlockCompletionChime } from '~~/shared/audio/completion'

const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const

/**
 * 首次用户手势内解锁完成音 AudioContext；之后任务完成经异步请求再播放才不会被自动播放策略挂起。
 */
export default defineNuxtPlugin(() => {
    if (typeof window === 'undefined') {
        return
    }
    let done = false
    const cleanup = (): void => {
        for (const event of UNLOCK_EVENTS) {
            window.removeEventListener(event, unlock, true)
        }
    }
    const unlock = (): void => {
        if (done) {
            return
        }
        done = true
        cleanup()
        unlockCompletionChime()
    }
    for (const event of UNLOCK_EVENTS) {
        window.addEventListener(event, unlock, { capture: true, passive: true })
    }
})
