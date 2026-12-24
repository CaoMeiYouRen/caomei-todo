interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed', platform: string }>
}

/**
 * PWA 安装引导与更新提示：Chromium beforeinstallprompt + Service Worker controllerchange。
 * 只保存事件句柄与布尔状态，不持久化任何用户数据。
 */
export function usePwa() {
    const installReady = useState<boolean>('pwa-install-ready', () => false)
    const installDismissed = useState<boolean>('pwa-install-dismissed', () => false)
    const updateReady = useState<boolean>('pwa-update-ready', () => false)
    let deferredPrompt: BeforeInstallPromptEvent | null = null
    let bound = false
    let hadController = false

    function bind(): void {
        if (!import.meta.client || bound) {
            return
        }
        bound = true
        window.addEventListener('beforeinstallprompt', (event) => {
            event.preventDefault()
            deferredPrompt = event as BeforeInstallPromptEvent
            installReady.value = true
        })
        window.addEventListener('appinstalled', () => {
            deferredPrompt = null
            installReady.value = false
        })
        if ('serviceWorker' in navigator) {
            hadController = Boolean(navigator.serviceWorker.controller)
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                // 首次注册接管页面不算更新，仅已有 controller 时提示刷新。
                if (hadController) {
                    updateReady.value = true
                }
            })
        }
    }

    async function install(): Promise<boolean> {
        if (!deferredPrompt) {
            return false
        }
        const prompt = deferredPrompt
        deferredPrompt = null
        await prompt.prompt()
        const choice = await prompt.userChoice
        installReady.value = false
        return choice.outcome === 'accepted'
    }

    function dismissInstall(): void {
        installDismissed.value = true
        installReady.value = false
    }

    function applyUpdate(): void {
        updateReady.value = false
        window.location.reload()
    }

    function dismissUpdate(): void {
        updateReady.value = false
    }

    return {
        installReady,
        installDismissed,
        updateReady,
        bind,
        install,
        dismissInstall,
        applyUpdate,
        dismissUpdate,
    }
}
