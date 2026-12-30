import { describe, expect, it, vi } from 'vitest'
import {
    playCompletionChime,
    resetCompletionChimeContext,
    shouldPlayCompletionSound,
    unlockCompletionChime,
} from '../../../shared/audio/completion'

function makeOscillator() {
    return {
        type: '',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
    }
}

function makeContext() {
    const gain = {
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
    }
    const oscillators: Array<ReturnType<typeof makeOscillator>> = []
    const resume = vi.fn()
    const close = vi.fn()
    const context = {
        currentTime: 1,
        destination: {},
        state: 'running' as string,
        createGain: vi.fn(() => gain),
        createOscillator: vi.fn(() => {
            const oscillator = makeOscillator()
            oscillators.push(oscillator)
            return oscillator
        }),
        resume,
        close,
    }
    return { context, gain, oscillators, resume, close }
}

describe('完成音', () => {
    it('播放两个短音，尝试恢复挂起的上下文且不关闭上下文', () => {
        resetCompletionChimeContext()
        const { context, gain, oscillators, resume, close } = makeContext()
        expect(playCompletionChime({ createContext: () => context })).toBe(true)

        expect(resume).toHaveBeenCalledTimes(1)
        expect(context.createGain).toHaveBeenCalledTimes(1)
        expect(gain.connect).toHaveBeenCalledWith(context.destination)
        expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalled()
        expect(oscillators).toHaveLength(2)
        expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(880, 1)
        expect(oscillators[1]?.frequency.setValueAtTime).toHaveBeenCalledWith(1320, 1.09)
        expect(oscillators[0]?.start).toHaveBeenCalled()
        expect(oscillators[1]?.stop).toHaveBeenCalled()
        expect(close).not.toHaveBeenCalled()
    })

    it('没有音频上下文时静默返回 false', () => {
        expect(playCompletionChime({ createContext: () => null })).toBe(false)
    })

    it('非浏览器环境使用默认上下文时返回 false', () => {
        resetCompletionChimeContext()
        expect(playCompletionChime()).toBe(false)
    })

    it('创建或播放失败时不抛出', () => {
        expect(playCompletionChime({
            createContext: () => {
                throw new Error('blocked')
            },
        })).toBe(false)
        const broken = makeContext()
        broken.context.createGain = vi.fn(() => {
            throw new Error('no audio')
        })
        expect(playCompletionChime({ createContext: () => broken.context })).toBe(false)
    })

    it('自动播放解锁在手势内创建并恢复上下文；挂起上下文恢复后再调度', async () => {
        const unlocked = makeContext()
        expect(unlockCompletionChime({ createContext: () => unlocked.context })).toBe(true)
        expect(unlocked.resume).toHaveBeenCalledTimes(1)

        let resolveResume: () => void = () => undefined
        const pending = makeContext()
        const resumePromise = new Promise<void>((resolve) => {
            resolveResume = resolve
        })
        pending.context.state = 'suspended'
        pending.resume.mockImplementation(() => resumePromise)
        expect(playCompletionChime({ createContext: () => pending.context })).toBe(true)
        expect(pending.resume).toHaveBeenCalledTimes(1)
        expect(pending.context.createOscillator).not.toHaveBeenCalled()
        resolveResume()
        await resumePromise
        await Promise.resolve()
        expect(pending.oscillators).toHaveLength(2)

        expect(unlockCompletionChime({ createContext: () => null })).toBe(false)
        const rejected = makeContext()
        rejected.resume.mockImplementation(() => Promise.reject(new Error('blocked')))
        expect(unlockCompletionChime({ createContext: () => rejected.context })).toBe(true)
    })
})

describe('完成音门控', () => {
    it('仅在客户端且偏好开启时播放，不受减少动效静音', () => {
        const base = { enabled: true, client: true }
        expect(shouldPlayCompletionSound(base)).toBe(true)
        expect(shouldPlayCompletionSound({ ...base, enabled: false })).toBe(false)
        expect(shouldPlayCompletionSound({ ...base, client: false })).toBe(false)
    })
})
