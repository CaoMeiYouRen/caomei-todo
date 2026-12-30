interface GainLike {
    gain: {
        setValueAtTime: (value: number, time: number) => unknown
        exponentialRampToValueAtTime: (value: number, time: number) => unknown
    }
    connect: (node: unknown) => unknown
}

interface OscillatorLike {
    type: string
    frequency: { setValueAtTime: (value: number, time: number) => unknown }
    connect: (node: unknown) => unknown
    start: (when?: number) => unknown
    stop: (when?: number) => unknown
}

export interface ChimeContextLike {
    currentTime: number
    destination: unknown
    createGain: () => GainLike
    createOscillator: () => OscillatorLike
    /** 自动播放策略可能让上下文挂起；有则尝试恢复。 */
    state?: 'running' | 'suspended' | 'closed' | string
    resume?: () => unknown
    close?: () => unknown
}

export interface CompletionSoundGate {
    /** 完成音偏好。 */
    enabled: boolean
    /** 是否在浏览器环境。 */
    client: boolean
}

/**
 * 完成音门控：仅在客户端且用户显式开启偏好时播放；不跟随系统“减少动效”静音。
 */
export function shouldPlayCompletionSound(gate: CompletionSoundGate): boolean {
    return gate.client && gate.enabled
}

export interface PlayChimeOptions {
    /** 便于单测注入；省略时使用浏览器共享上下文。 */
    createContext?: () => ChimeContextLike | null
}

interface AudioContextConstructor {
    new (): ChimeContextLike
}

let sharedContext: ChimeContextLike | null = null

function createDefaultContext(): ChimeContextLike | null {
    if (typeof window === 'undefined') {
        return null
    }
    try {
        const constructor = window.AudioContext
            ?? (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
        // AudioContext.connect 的重载签名比最小接口更窄，运行时行为一致，这里按最小接口使用。
        return constructor ? new constructor() as unknown as ChimeContextLike : null
    } catch {
        // 上下文数量超限或受限环境：静默降级，不影响任务操作。
        return null
    }
}

/**
 * 复用一个音频上下文：避免每次完成都新建上下文，
 * 也避免上下文挂起时 onended 不触发导致的资源泄漏。
 */
function getContext(options: PlayChimeOptions): ChimeContextLike | null {
    if (options.createContext) {
        try {
            return options.createContext()
        } catch {
            return null
        }
    }
    if (!sharedContext) {
        sharedContext = createDefaultContext()
    }
    return sharedContext
}

function resumeContext(context: ChimeContextLike): void {
    if (!context.resume) {
        return
    }
    try {
        const result = context.resume()
        if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
            void Promise.resolve(result).catch(() => undefined)
        }
    } catch {
        // 自动播放策略拒绝恢复时按静默处理，不阻断任务完成。
    }
}

function scheduleChime(context: ChimeContextLike): boolean {
    const now = context.currentTime
    const gain = context.createGain()
    gain.connect(context.destination)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)

    const first = context.createOscillator()
    first.type = 'sine'
    first.frequency.setValueAtTime(880, now)
    first.connect(gain)
    first.start(now)
    first.stop(now + 0.12)

    const second = context.createOscillator()
    second.type = 'sine'
    second.frequency.setValueAtTime(1320, now + 0.09)
    second.connect(gain)
    second.start(now + 0.09)
    second.stop(now + 0.28)
    return true
}

/**
 * 在首次用户手势内创建并恢复共享 AudioContext，解除浏览器自动播放策略对后续异步完成的限制。
 */
export function unlockCompletionChime(options: PlayChimeOptions = {}): boolean {
    const context = getContext(options)
    if (!context) {
        return false
    }
    resumeContext(context)
    return true
}

/**
 * 播放一次两个短音；没有音频能力或调用失败时返回 false，不抛错。
 * 上下文处于 suspended 时先恢复再调度，避免首次完成后仍受自动播放策略阻断。
 */
export function playCompletionChime(options: PlayChimeOptions = {}): boolean {
    const context = getContext(options)
    if (!context) {
        return false
    }
    try {
        if (context.state === 'suspended' && context.resume) {
            let resumed: unknown
            try {
                resumed = context.resume()
            } catch {
                return false
            }
            if (resumed && typeof (resumed as PromiseLike<unknown>).then === 'function') {
                void Promise.resolve(resumed)
                    .then(() => {
                        scheduleChime(context)
                    })
                    .catch(() => undefined)
                return true
            }
        }
        resumeContext(context)
        return scheduleChime(context)
    } catch {
        return false
    }
}

/** 单元测试重置共享上下文。 */
export function resetCompletionChimeContext(): void {
    sharedContext = null
}
