import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { collectKeysFromContent, collectRegistryKeys, validateLocales } from '../../../scripts/check-i18n-keys.mjs'
import en from '../../../i18n/locales/en-US.json'
import zh from '../../../i18n/locales/zh-CN.json'

function flatten(messages: Record<string, unknown>, prefix = '', out: string[] = []): string[] {
    for (const [key, value] of Object.entries(messages)) {
        const path = prefix ? `${prefix}.${key}` : key
        if (typeof value === 'string') {
            out.push(path)
        } else if (value && typeof value === 'object') {
            flatten(value as Record<string, unknown>, path, out)
        }
    }
    return out
}

describe('语言包消息可编译', () => {
    for (const [locale, messages] of [['zh-CN', zh], ['en-US', en]] as const) {
        it(`${locale} 全部消息可被 vue-i18n 编译`, () => {
            const i18n = createI18n({ legacy: false, locale, messages: { [locale]: messages } as never })
            const translate = (key: string): string => (i18n.global as unknown as { t: (value: string) => string }).t(key)
            for (const key of flatten(messages as Record<string, unknown>)) {
                expect(() => translate(key), key).not.toThrow()
            }
        })
    }

    it('生产采集路径覆盖 t() 与 registry 的连字符 key', () => {
        const content = `t('notify.channel.wechat-app')\nlabelKey: 'notify.placeholder.wechat-app.touser'`
        const keys = collectKeysFromContent(content)
        expect(keys.has('notify.channel.wechat-app')).toBe(true)
        expect(keys.has('notify.placeholder.wechat-app.touser')).toBe(true)

        const enMap = new Map([['notify.channel.wechat-app', 'WeCom app']])
        const zhMap = new Map([['notify.channel.wechat-app', '企业微信应用']])
        const result = validateLocales({ zh: zhMap, en: enMap, usedKeys: new Set(['notify.channel.wechat-app', 'notify.missing-key']) })
        expect(result.errors.some((error) => error.includes('notify.missing-key'))).toBe(true)
    })

    it('registry key 扫描覆盖带连字符的通道', () => {
        const content = `labelKey: 'notify.channel.wechat-app', placeholderKey: 'notify.placeholder.wechat-app.touser'`
        expect(collectRegistryKeys(content)).toEqual([
            'notify.channel.wechat-app',
            'notify.placeholder.wechat-app.touser',
        ])
    })
})
