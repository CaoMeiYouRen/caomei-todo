import { describe, expect, it } from 'vitest'
import { validateLocales } from '../../../scripts/check-i18n-keys.mjs'

function map(entries: Record<string, string>): Map<string, string> {
    return new Map(Object.entries(entries))
}

describe('i18n 键校验脚本', () => {
    it('一致时通过', () => {
        const result = validateLocales({
            zh: map({ 'a.b': '你好 {name}' }),
            en: map({ 'a.b': 'Hello {name}' }),
            usedKeys: new Set(['a.b']),
        })
        expect(result.errors).toEqual([])
    })

    it('缺失键、占位符不一致、源码引用缺失均被拦截', () => {
        const result = validateLocales({
            zh: map({ 'a.b': '你好 {name}', 'a.c': '独有' }),
            en: map({ 'a.b': 'Hello' }),
            usedKeys: new Set(['a.b', 'a.missing']),
        })
        expect(result.errors).toHaveLength(3)
        expect(result.errors.join('\n')).toContain('a.c')
        expect(result.errors.join('\n')).toContain('占位符不一致')
        expect(result.errors.join('\n')).toContain('a.missing')
    })
})
