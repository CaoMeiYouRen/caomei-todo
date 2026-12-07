import { describe, expect, it } from 'vitest'
import { describeQuickAdd, parseQuickAdd } from '../../../shared/quick-add'

const now = new Date(2026, 11, 6, 10, 0, 0)

describe('快速添加解析', () => {
    it('解析完整示例：明天下午 3 点 + 标签 + 重要', () => {
        const parsed = parseQuickAdd('明天下午 3 点 交周报 #工作 !重要', { now, timeZone: 'Asia/Shanghai' })
        expect(parsed.title).toBe('交周报')
        expect(parsed.importance).toBe(1)
        expect(parsed.tagNames).toEqual(['工作'])
        expect(parsed.dueTz).toBe('Asia/Shanghai')
        expect(parsed.dueAt).not.toBeNull()
        const due = new Date(parsed.dueAt!)
        expect(due.getFullYear()).toBe(2026)
        expect(due.getMonth()).toBe(11)
        expect(due.getDate()).toBe(7)
        expect(due.getHours()).toBe(15)
        expect(describeQuickAdd(parsed)).toHaveLength(3)
    })

    it('解析今天和 24 小时时间', () => {
        const parsed = parseQuickAdd('今天 9:30 晨会', { now })
        expect(parsed.title).toBe('晨会')
        const due = new Date(parsed.dueAt!)
        expect(due.getDate()).toBe(6)
        expect(due.getHours()).toBe(9)
        expect(due.getMinutes()).toBe(30)
    })

    it('解析绝对日期为全天', () => {
        const parsed = parseQuickAdd('2026-12-20 提交报告', { now })
        expect(parsed.title).toBe('提交报告')
        const due = new Date(parsed.dueAt!)
        expect(due.getFullYear()).toBe(2026)
        expect(due.getMonth()).toBe(11)
        expect(due.getDate()).toBe(20)
        expect(due.getHours()).toBe(0)
        expect(due.getMinutes()).toBe(0)
    })

    it('解析下周某天', () => {
        const parsed = parseQuickAdd('下周一 10点 站会', { now })
        expect(parsed.title).toBe('站会')
        const due = new Date(parsed.dueAt!)
        expect(due.getDate()).toBe(7)
        expect(due.getHours()).toBe(10)
    })

    it('保留普通标题，不误删内容', () => {
        const parsed = parseQuickAdd('整理资料并发送给同事', { now })
        expect(parsed.title).toBe('整理资料并发送给同事')
        expect(parsed.dueAt).toBeNull()
        expect(parsed.importance).toBeNull()
        expect(parsed.tagNames).toEqual([])
    })

    it('多个标签去重且移除后标题可读', () => {
        const parsed = parseQuickAdd('#工作 #生活 整理行李', { now })
        expect(parsed.title).toBe('整理行李')
        expect(parsed.tagNames).toEqual(['工作', '生活'])
    })

    it('仅有时间标记时保留原输入为标题', () => {
        const parsed = parseQuickAdd('明天', { now })
        expect(parsed.dueAt).not.toBeNull()
        expect(parsed.title).toBe('明天')
    })
})

describe('快速添加 token 区间', () => {
    it('日期、时间、标签与重要各自返回原始区间', () => {
        const input = '明天下午 3 点 交周报 #工作 !重要'
        const parsed = parseQuickAdd(input, { now, timeZone: 'Asia/Shanghai' })
        const slices = parsed.tokens.map((token) => [token.type, input.slice(token.start, token.end)])
        expect(slices).toEqual([
            ['date', '明天'],
            ['time', '下午 3 点'],
            ['tag', '#工作'],
            ['important', '!重要'],
        ])
    })

    it('识别重复规则并移除 token', () => {
        const parsed = parseQuickAdd('每周 复盘', { now })
        expect(parsed.title).toBe('复盘')
        expect(parsed.rrule).toBe('FREQ=WEEKLY')
        expect(parsed.tokens.map((token) => token.type)).toContain('repeat')
    })

    it('不误拆包含「每周」的普通标题', () => {
        const parsed = parseQuickAdd('每周复盘', { now })
        expect(parsed.title).toBe('每周复盘')
        expect(parsed.rrule).toBeNull()
    })

    it('普通标题不产生 token', () => {
        expect(parseQuickAdd('整理资料', { now }).tokens).toEqual([])
    })
})
