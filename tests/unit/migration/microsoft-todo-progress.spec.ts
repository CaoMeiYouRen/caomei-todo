import { describe, expect, it } from 'vitest'
import {
    createProgressReporter,
    formatProgressLine,
    formatRetryLine,
} from '../../../shared/migration/microsoft-todo-progress'

describe('迁移进度输出', () => {
    it('非 TTY 按固定间隔输出纯文本进度行，阶段切换立即输出且不刷屏', () => {
        let current = 0
        const chunks: string[] = []
        const reporter = createProgressReporter({
            isTTY: false,
            write: (chunk) => chunks.push(chunk),
            now: () => current,
            logIntervalMs: 1000,
        })
        reporter.update({ stage: 'lists', counts: { lists: 0, pages: 0 }, force: true })
        current = 400
        reporter.update({ stage: 'lists', counts: { lists: 5, pages: 1 } })
        expect(chunks).toHaveLength(1)

        current = 1000
        reporter.tick()
        expect(chunks).toHaveLength(2)
        expect(chunks[1]).toContain('[拉取清单]')
        expect(chunks[1]).toContain('清单 5')
        expect(chunks[1]).toContain('分页 1')
        expect(chunks[1]).toContain('已用 1.0s')

        current = 1400
        reporter.update({ stage: 'lists', counts: { lists: 6, pages: 2 } })
        expect(chunks).toHaveLength(2)

        current = 1500
        reporter.update({ stage: 'tasks', counts: { lists: 6, listIndex: 1, listTotal: 6, tasks: 0 } })
        expect(chunks).toHaveLength(3)
        expect(chunks[2]).toContain('[拉取任务]')
        expect(chunks[2]).toContain('清单进度 1/6')

        current = 2600
        reporter.tick()
        expect(chunks).toHaveLength(4)
        expect(chunks[3]).toContain('已用 2.6s')

        reporter.update({
            stage: 'steps',
            counts: { tasks: 12, taskIndex: 3, taskTotal: 10, steps: 4 },
            retry: { attempt: 1, maxAttempts: 3, delayMs: 500, reason: 'HTTP 503' },
        })
        expect(chunks).toHaveLength(5)
        expect(chunks[4]).toContain('第 1/3 次重试，等待 500ms（HTTP 503）')
        expect(chunks.every((chunk) => !chunk.includes('\r'))).toBe(true)
        expect(chunks.every((chunk) => !chunk.includes('\x1b['))).toBe(true)
        reporter.finish()
    })

    it('TTY 使用临时状态行并覆盖刷新，阶段切换与重试保留可见记录', () => {
        let current = 0
        const chunks: string[] = []
        const reporter = createProgressReporter({
            isTTY: true,
            write: (chunk) => chunks.push(chunk),
            now: () => current,
            renderIntervalMs: 250,
        })
        reporter.update({ stage: 'lists', counts: { lists: 0, pages: 0 }, force: true })
        expect(chunks.join('')).toContain('\r\x1b[K[拉取清单]')
        expect(chunks.join('')).toContain('清单 0')

        current = 100
        reporter.tick()
        expect(chunks.filter((chunk) => chunk.includes('\r\x1b[K'))).toHaveLength(1)

        current = 300
        reporter.tick()
        expect(chunks.filter((chunk) => chunk.includes('\r\x1b[K'))).toHaveLength(2)
        expect(chunks.at(-1)).toContain('已用 0.3s')

        reporter.update({
            stage: 'tasks',
            counts: { lists: 3, listIndex: 1, listTotal: 3, tasks: 2 },
        })
        const stageOutput = chunks.join('')
        expect(stageOutput).toContain('\n')
        expect(stageOutput).toContain('[拉取任务]')
        expect(stageOutput).toContain('任务 2')

        reporter.update({
            stage: 'tasks',
            retry: { attempt: 2, maxAttempts: 3, delayMs: 2000, reason: '请求超时' },
        })
        const retryOutput = chunks.join('')
        expect(retryOutput).toContain('第 2/3 次重试，等待 2000ms（请求超时）')
        expect(chunks.at(-2)).toContain('第 2/3 次重试')
        expect(chunks.at(-1)).toContain('\r\x1b[K[拉取任务]')

        reporter.breakLine()
        expect(chunks.at(-1)).toBe('\n')
        reporter.finish()
        expect(chunks.join('').endsWith('\n')).toBe(true)
    })

    it('进度行只包含计数、阶段与耗时，snapshot 可用于失败报告', () => {
        let current = 0
        const chunks: string[] = []
        const reporter = createProgressReporter({
            isTTY: false,
            write: (chunk) => chunks.push(chunk),
            now: () => current,
            logIntervalMs: 1000,
        })
        current = 2500
        reporter.update({
            stage: 'normalize',
            counts: { lists: 7, tasks: 1677, steps: 1467, attachments: 0 },
            force: true,
        })
        const line = chunks.join('')
        expect(line).toContain('[规范化]')
        expect(line).toContain('清单 7')
        expect(line).toContain('任务 1677')
        expect(line).toContain('步骤 1467')
        expect(line).toContain('附件元数据 0')
        expect(line).toContain('已用 2.5s')
        expect(reporter.snapshot().stage).toBe('normalize')
        expect(reporter.snapshot().counts.tasks).toBe(1677)
        expect(reporter.snapshot().line).toContain('已用 2.5s')

        expect(formatProgressLine('auth', {}, 0)).toBe('[设备码授权] 已用 0.0s')
        expect(formatRetryLine({
            stage: 'attachments',
            retry: { attempt: 1, maxAttempts: 2, delayMs: 100, reason: '网络错误' },
        })).toBe('[拉取附件元数据] 第 1/2 次重试，等待 100ms（网络错误）')
        reporter.finish()
        expect(reporter.snapshot().line).toContain('已用 2.5s')
    })
})
