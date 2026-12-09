import { describe, expect, it } from 'vitest'
import { channelDefinitions, notificationChannelKinds } from '../../../shared/channels/registry'
import en from '../../../i18n/locales/en-US.json'
import zh from '../../../i18n/locales/zh-CN.json'

const HAN = /[\u4e00-\u9fff]/

function flatten(messages: Record<string, unknown>, prefix = '', out = new Map<string, string>()): Map<string, string> {
    for (const [key, value] of Object.entries(messages)) {
        const path = prefix ? `${prefix}.${key}` : key
        if (typeof value === 'string') {
            out.set(path, value)
        } else if (value && typeof value === 'object') {
            flatten(value as Record<string, unknown>, path, out)
        }
    }
    return out
}

const enKeys = flatten(en as Record<string, unknown>)
const zhKeys = flatten(zh as Record<string, unknown>)

function collectKeys(): string[] {
    const keys: string[] = []
    for (const definition of channelDefinitions) {
        keys.push(definition.labelKey)
        for (const field of definition.fields) {
            keys.push(field.labelKey)
            if (field.placeholderKey) {
                keys.push(field.placeholderKey)
            }
            for (const option of field.options ?? []) {
                keys.push(option.labelKey)
            }
        }
    }
    return [...new Set(keys)]
}

describe('通道 registry 本地化', () => {
    it('覆盖 18 类通道，字段 / 选项 / 占位符 key 在 zh / en 都存在', () => {
        expect(notificationChannelKinds).toHaveLength(18)
        const missingZh = collectKeys().filter((key) => !zhKeys.has(key))
        const missingEn = collectKeys().filter((key) => !enKeys.has(key))
        expect(missingZh).toEqual([])
        expect(missingEn).toEqual([])
    })

    it('en-US 文案不含中文', () => {
        const chinese = collectKeys().filter((key) => HAN.test(enKeys.get(key) ?? ''))
        expect(chinese).toEqual([])
    })

    it('中文文案保持非空', () => {
        expect(collectKeys().filter((key) => !zhKeys.get(key)?.trim())).toEqual([])
    })
})
