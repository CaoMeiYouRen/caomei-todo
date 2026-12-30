import { playCompletionChime, shouldPlayCompletionSound } from '~~/shared/audio/completion'

/**
 * 完成任务提示音：仅在用户开启偏好且位于客户端时播放，关闭或失败时静默；自动播放解锁由客户端插件完成。
 */
export function useCompletionSound() {
    const { settings } = useUserPreferences()

    function play(): boolean {
        if (!shouldPlayCompletionSound({
            enabled: settings.value.completionSound,
            client: import.meta.client,
        })) {
            return false
        }
        return playCompletionChime()
    }

    return { play }
}
