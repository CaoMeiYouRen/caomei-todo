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
    resume?: () => unknown
    close?: () => unknown
}

export interface CompletionSoundGate {
    /** 完成音偏好。 */
    enabled: boolean
    /** 是否在浏览器环境。 */
    client: boolean
    /** 系统“减少动效”偏好，作为静音与低干扰的近似约束。 */
    reducedMotion: boolean
}

/**
 * 完成音的三重门控：客户端、偏好开启、未要求减少动效。
 */
export function shouldPlayCompletionSound(gate: CompletionSoundGate): boolean {
    return gate.client && gate.enabled && !gate.reducedMotion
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

/**
 * 播放一次两个短音；没有音频能力或调用失败时返回 false，不抛错。
 */
export function playCompletionChime(options: PlayChimeOptions = {}): boolean {
    const context = getContext(options)
    if (!context) {
        return false
    }
    try {
        if (context.resume) {
            try {
                void Promise.resolve(context.resume()).catch(() => undefined)
            } catch {
                // 恢复失败时按静默处理。
            }
        }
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
    } catch {
        return false
    }
}

/** 单元测试重置共享上下文。 */
export function resetCompletionChimeContext(): void {
    sharedContext = null
}
