import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface Messages {
    [key: string]: string | Messages
}

function load(locale: string): Messages {
    return JSON.parse(readFileSync(`i18n/locales/${locale}.json`, 'utf8')) as Messages
}

function flatten(messages: Messages, prefix = ''): Map<string, string> {
    const map = new Map<string, string>()
    for (const [key, value] of Object.entries(messages)) {
        const path = prefix ? `${prefix}.${key}` : key
        if (typeof value === 'string') {
            map.set(path, value)
        } else {
            for (const [nested, nestedValue] of flatten(value, path)) {
                map.set(nested, nestedValue)
            }
        }
    }
    return map
}

function placeholders(value: string): string[] {
    return [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort()
}

const zh = flatten(load('zh-CN'))
const en = flatten(load('en-US'))

describe('语言包一致性', () => {
    it('中英键完全一致', () => {
        expect([...zh.keys()].sort()).toEqual([...en.keys()].sort())
    })

    it('占位符集合一致', () => {
        for (const [key, value] of zh) {
            expect(placeholders(en.get(key) ?? ''), key).toEqual(placeholders(value))
        }
    })

    it('英文语言包不含中文与全角标点', () => {
        const chinese = /[\u4e00-\u9fff\u3001\u3002\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f\u300a\u300b\u300c\u300d]/
        for (const [key, value] of en) {
            expect(chinese.test(value), `${key}: ${value}`).toBe(false)
        }
    })
})
