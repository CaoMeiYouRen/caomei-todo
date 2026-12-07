import { describe, expect, it } from 'vitest'
import { buildTaskSnapshot, redactSecrets } from '../../../shared/ai/snapshot'

describe('上下文快照', () => {
    it('包含标题、备注、步骤与默认验收标准', () => {
        const snapshot = buildTaskSnapshot({
            title: '调研 X 并写一页摘要',
            notes: '优先引用官方文档',
            steps: [{ title: '收集 3 个来源' }, { title: '写 500 字摘要' }],
        }, new Date('2026-12-07T10:00:00.000Z'))

        expect(snapshot).toEqual({
            capturedAt: '2026-12-07T10:00:00.000Z',
            title: '调研 X 并写一页摘要',
            notes: '优先引用官方文档',
            steps: ['收集 3 个来源', '写 500 字摘要'],
            acceptance: [{ type: 'assertion', value: '人类确认任务已完成' }],
            attachments: [],
        })
    })

    it('附件只保留名称引用，不包含正文', () => {
        const snapshot = buildTaskSnapshot({
            title: '带附件的任务',
            attachments: [{ name: 'report.pdf' }],
        })
        expect(snapshot.attachments).toEqual(['report.pdf'])
    })

    it('脱敏 sk-、Bearer、password、token 等疑似密钥', () => {
        const snapshot = buildTaskSnapshot({
            title: '使用 sk-abcdefgh12345678 调试',
            notes: 'Authorization: Bearer abcdefghijklmnop\npassword=hunter2\ntoken: xyz987654',
            steps: [{ title: '把 api_key=my-secret-key 换成环境变量' }],
            acceptance: [{ type: 'assertion', value: 'secret: super-secret-value 不再出现' }],
        })

        const serialized = JSON.stringify(snapshot)
        expect(serialized).not.toContain('sk-abcdefgh12345678')
        expect(serialized).not.toContain('abcdefghijklmnop')
        expect(serialized).not.toContain('hunter2')
        expect(serialized).not.toContain('xyz987654')
        expect(serialized).not.toContain('my-secret-key')
        expect(serialized).not.toContain('super-secret-value')
        expect(serialized).toContain('[REDACTED]')
    })

    it('保留字段名，便于 agent 理解脱敏位置', () => {
        expect(redactSecrets('password=hunter2')).toBe('password=[REDACTED]')
        expect(redactSecrets('{"token": "abcdefgh"}')).toBe('{"token": "[REDACTED]"}')
    })

    it('接受显式验收标准且不修改输入', () => {
        const steps = [{ title: '只读步骤' }]
        const acceptance = [{ type: 'url' as const, value: 'https://example.com/report' }]
        const snapshot = buildTaskSnapshot({ title: '任务', steps, acceptance })

        expect(snapshot.acceptance).toEqual(acceptance)
        expect(steps).toEqual([{ title: '只读步骤' }])
        expect(acceptance[0]?.value).toBe('https://example.com/report')
    })
})
