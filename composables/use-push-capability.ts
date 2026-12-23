import { evaluatePushCapability, pushModeLabel, type PushCapability } from '~~/shared/push/capability'
interface InstallPromptEvent extends Event {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isStandalone(): boolean {
    if (!import.meta.client) {
        return false
    }
    const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean }
    return window.matchMedia?.('(display-mode: standalone)').matches === true
        || navigatorWithStandalone.standalone === true
}

/**
 * 推送边界与 PWA 能力检测：只读浏览器能力，不发起订阅。
 */
export function usePushCapability() {
    const standalone = ref(false)
    const installPrompt = shallowRef<InstallPromptEvent | null>(null)
    const permission = ref<NotificationPermission | 'unsupported'>('unsupported')
    const detected = ref(false)

    function refresh(): void {
        if (!import.meta.client) {
            return
        }
        standalone.value = isStandalone()
        permission.value = 'Notification' in window ? Notification.permission : 'unsupported'
        detected.value = true
    }

    function onBeforeInstallPrompt(event: Event): void {
        event.preventDefault()
        installPrompt.value = event as InstallPromptEvent
    }

    /** 返回 true 表示用户接受了安装。 */
    async function promptInstall(): Promise<boolean> {
        const event = installPrompt.value
        if (!event) {
            return false
        }
        installPrompt.value = null
        await event.prompt()
        const choice = await event.userChoice
        return choice.outcome === 'accepted'
    }

    const capability = computed<PushCapability>(() => evaluatePushCapability({
        serviceWorker: import.meta.client && 'serviceWorker' in navigator,
        pushManager: import.meta.client && 'PushManager' in window,
        notification: import.meta.client && 'Notification' in window,
        permission: permission.value,
        standalone: standalone.value,
        secureContext: import.meta.client && window.isSecureContext !== false,
    }))

    const statusLabel = computed(() => pushModeLabel(capability.value.mode))

    onMounted(() => {
        refresh()
        window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
        window.matchMedia?.('(display-mode: standalone)').addEventListener('change', refresh)
    })

    onBeforeUnmount(() => {
        window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
        window.matchMedia?.('(display-mode: standalone)').removeEventListener('change', refresh)
    })

    return { capability, statusLabel, detected, standalone, installPrompt, promptInstall, refresh }
}
