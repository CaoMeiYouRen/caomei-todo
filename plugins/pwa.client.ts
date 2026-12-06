/**
 * 注册 PWA Service Worker；开发环境不注册（devOptions 未开启）。
 */
export default defineNuxtPlugin(() => {
    if (import.meta.dev || !('serviceWorker' in navigator)) {
        return
    }
    const register = (): void => {
        navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
            console.warn('[pwa] Service Worker 注册失败', error)
        })
    }
    if (document.readyState === 'complete') {
        register()
    } else {
        window.addEventListener('load', register, { once: true })
    }
})
