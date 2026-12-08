import { describe, expect, it } from 'vitest'
import { DATETIME_FORMATS, NUMBER_FORMATS } from '../../../shared/i18n/formats'

const date = new Date('2026-12-09T12:00:00.000Z')

describe('i18n 日期与数字格式', () => {
    it('英文 short 使用英文月份与 AM/PM', () => {
        const text = new Intl.DateTimeFormat('en-US', DATETIME_FORMATS['en-US'].short).format(date)
        expect(text).toMatch(/Dec/)
        expect(text).toMatch(/PM|AM/)
    })

    it('中文 short 使用中文日期顺序', () => {
        const text = new Intl.DateTimeFormat('zh-CN', DATETIME_FORMATS['zh-CN'].short).format(date)
        expect(text).toMatch(/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/)
    })

    it('数字格式最多两位小数', () => {
        const value = new Intl.NumberFormat('en-US', NUMBER_FORMATS['en-US'].decimal).format(1.234)
        expect(value).toBe('1.23')
    })
})
