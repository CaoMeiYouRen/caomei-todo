/**
 * 推送能力矩阵：把浏览器能力与权限折算成可展示的状态，UI 不自行拼条件。
 */

export type PushPermission = NotificationPermission | 'unsupported'
export type PushMode = 'unsupported' | 'denied' | 'granted' | 'prompt'

export interface PushCapabilityInput {
    serviceWorker: boolean
    pushManager: boolean
    notification: boolean
    permission: PushPermission
    standalone: boolean
    /** 默认 true；非 HTTPS 安全上下文不能订阅 Web Push */
    secureContext?: boolean
}

export interface PushCapability {
    mode: PushMode
    pushSupported: boolean
    standalone: boolean
    insecureContext: boolean
    /** 可以发起订阅（支持且未被拒绝） */
    canSubscribe: boolean
    /** 需要在浏览器设置里恢复权限 */
    needsBrowserSettings: boolean
    /** 建议安装到桌面以获得更稳定的后台行为 */
    suggestInstall: boolean
}

export function evaluatePushCapability(input: PushCapabilityInput): PushCapability {
    const secureContext = input.secureContext !== false
    const pushSupported = secureContext && input.serviceWorker && input.pushManager && input.notification
    if (!pushSupported || input.permission === 'unsupported') {
        return {
            mode: 'unsupported',
            pushSupported: false,
            standalone: input.standalone,
            insecureContext: !secureContext,
            canSubscribe: false,
            needsBrowserSettings: false,
            suggestInstall: false,
        }
    }
    if (input.permission === 'denied') {
        return {
            mode: 'denied',
            pushSupported: true,
            standalone: input.standalone,
            insecureContext: false,
            canSubscribe: false,
            needsBrowserSettings: true,
            suggestInstall: !input.standalone,
        }
    }
    if (input.permission === 'granted') {
        return {
            mode: 'granted',
            pushSupported: true,
            standalone: input.standalone,
            insecureContext: false,
            canSubscribe: true,
            needsBrowserSettings: false,
            suggestInstall: !input.standalone,
        }
    }
    return {
        mode: 'prompt',
        pushSupported: true,
        standalone: input.standalone,
        insecureContext: false,
        canSubscribe: true,
        needsBrowserSettings: false,
        suggestInstall: !input.standalone,
    }
}

export function pushModeLabel(mode: PushMode): string {
    switch (mode) {
        case 'unsupported':
            return '当前浏览器不支持 Web Push'
        case 'denied':
            return '通知权限已拒绝'
        case 'granted':
            return '通知权限已授权'
        case 'prompt':
            return '通知权限未授权'
    }
}
