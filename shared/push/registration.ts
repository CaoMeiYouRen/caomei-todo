export const PUSH_WORKER_PATH = '/push-worker.js'
export const PUSH_SCOPE = '/push/'

/**
 * 判断 Service Worker registration 是否属于独立的推送 worker。
 *
 * `navigator.serviceWorker.getRegistration('/push/')` 会按最长前缀匹配返回
 * scope 为 `/` 的主 PWA worker，不能仅凭调用成功判断推送 worker 已存在。
 */
export function isPushRegistration<T extends { scope: string }>(
    registration: T | null | undefined,
): registration is T {
    if (!registration) {
        return false
    }
    try {
        return new URL(registration.scope).pathname === PUSH_SCOPE
    } catch {
        return false
    }
}
