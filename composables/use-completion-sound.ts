import { playCompletionChime, shouldPlayCompletionSound } from '~~/shared/audio/completion'

/**
 * 完成任务提示音：受完成音偏好与“减少动效”约束，关闭时静默。
 */
export function useCompletionSound() {
    const { settings } = useUserPreferences()

    function play(): void {
        const reducedMotion = import.meta.client
            ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
            : false
        if (!shouldPlayCompletionSound({
            enabled: settings.value.completionSound,
            client: import.meta.client,
            reducedMotion,
        })) {
            return
        }
        playCompletionChime()
    }

    return { play }
}
