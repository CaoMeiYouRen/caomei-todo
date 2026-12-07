import { describe, expect, it } from 'vitest'
import { parseIcs } from '../../../shared/ics/parse'

const sample = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VTODO',
    'UID:external-1@example.com',
    'SUMMARY:交周报\\, 并归档',
    'DESCRIPTION:第一行\\n第二行',
    'DUE;VALUE=DATE:20261211',
    'PRIORITY:1',
    'STATUS:IN-PROCESS',
    'CATEGORIES:工作,重要',
    'CREATED:20261201T000000Z',
    'LAST-MODIFIED:20261202T030000Z',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT15M',
    'END:VALARM',
    'END:VTODO',
    'END:VCALENDAR',
].join('\r\n')

describe('ICS 解析', () => {
    it('解析常用 VTODO 字段并识别提醒', () => {
        const result = parseIcs(sample, 'Asia/Shanghai')
        expect(result.issues).toEqual([])
        expect(result.tasks).toHaveLength(1)
        const task = result.tasks[0]!
        expect(task.uid).toBe('external-1@example.com')
        expect(task.summary).toBe('交周报, 并归档')
        expect(task.description).toBe('第一行\n第二行')
        expect(task.allDay).toBe(true)
        expect(task.dueAt).toBe(new Date(2026, 11, 11, 0, 0, 0, 0).toISOString())
        expect(task.dueTz).toBe('Asia/Shanghai')
        expect(task.status).toBe('doing')
        expect(task.importance).toBe(1)
        expect(task.tagNames).toEqual(['工作', '重要'])
        expect(task.hasAlarm).toBe(true)
        expect(task.createdAt).toBe('2026-12-01T00:00:00.000Z')
    })

    it('有 COMPLETED 但无 STATUS 时视为完成', () => {
        const result = parseIcs('BEGIN:VTODO\nUID:completed-1\nSUMMARY:完成项\nCOMPLETED:20261210T030000Z\nEND:VTODO')
        expect(result.tasks[0]?.status).toBe('done')
        expect(result.tasks[0]?.completedAt).toBe('2026-12-10T03:00:00.000Z')
    })

    it('支持 DUE 的 TZID 参数', () => {
        const result = parseIcs('BEGIN:VTODO\nUID:tzid-1\nSUMMARY:纽约时间\nDUE;TZID=America/New_York:20261211T090000\nEND:VTODO')
        expect(result.tasks[0]?.dueTz).toBe('America/New_York')
        expect(result.tasks[0]?.dueAt).toBe('2026-12-11T14:00:00.000Z')
    })

    it('展开折行并解析 UTC 时间', () => {
        const text = [
            'BEGIN:VTODO',
            'UID:folded-1',
            'SUMMARY:这是一个很长的标题，需要在第七十五个字节之后折行以验证解析器能',
            ' 正确还原',
            'DUE:20261209T160000Z',
            'END:VTODO',
        ].join('\n')
        const result = parseIcs(text)
        expect(result.tasks[0]?.summary).toContain('正确还原')
        expect(result.tasks[0]?.dueAt).toBe('2026-12-09T16:00:00.000Z')
        expect(result.tasks[0]?.dueTz).toBe('UTC')
    })

    it('缺 UID / SUMMARY 与非法行进入报告', () => {
        const text = [
            'BEGIN:VTODO',
            'SUMMARY:没有 UID',
            'END:VTODO',
            'BEGIN:VTODO',
            'UID:no-summary',
            'END:VTODO',
            'BREAK LINE',
        ].join('\n')
        const result = parseIcs(text)
        expect(result.tasks).toHaveLength(0)
        expect(result.issues.map((issue) => issue.message)).toEqual([
            'VTODO 缺少 UID',
            'VTODO no-summary 缺少 SUMMARY',
            '无法解析的属性行',
        ])
    })
})
