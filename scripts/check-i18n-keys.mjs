#!/usr/bin/env node

/**
 * 校验语言包：zh/en 键一致、占位符一致、源码 t('key') 无缺失键。
 *
 * 用法：node scripts/check-i18n-keys.mjs
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function flatten(messages, prefix = '', out = new Map()) {
    for (const [key, value] of Object.entries(messages)) {
        const path = prefix ? `${prefix}.${key}` : key
        if (typeof value === 'string') {
            out.set(path, value)
        } else {
            flatten(value, path, out)
        }
    }
    return out
}

function placeholders(value) {
    return [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
}

function loadLocale(locale) {
    return flatten(JSON.parse(readFileSync(resolve(projectRoot, `i18n/locales/${locale}.json`), 'utf8')))
}

function sourceFiles(directory, out = []) {
    for (const entry of readdirSync(directory)) {
        if (entry === 'node_modules' || entry === '.nuxt' || entry === '.output' || entry === 'artifacts') {
            continue
        }
        const path = join(directory, entry)
        const stat = statSync(path)
        if (stat.isDirectory()) {
            sourceFiles(path, out)
        } else if (['.vue', '.ts', '.mts'].includes(extname(path))) {
            out.push(path)
        }
    }
    return out
}

export function validateLocales({ zh, en, usedKeys }) {
    const errors = []
    const zhKeys = [...zh.keys()].sort()
    const enKeys = [...en.keys()].sort()
    const missingEn = zhKeys.filter((key) => !en.has(key))
    const extraEn = enKeys.filter((key) => !zh.has(key))
    if (missingEn.length > 0) {
        errors.push(`英文缺失键：${missingEn.join(', ')}`)
    }
    if (extraEn.length > 0) {
        errors.push(`英文多余键：${extraEn.join(', ')}`)
    }
    for (const [key, value] of zh) {
        if (!en.has(key)) {
            continue
        }
        const left = placeholders(value).join(',')
        const right = placeholders(en.get(key)).join(',')
        if (left !== right) {
            errors.push(`占位符不一致：${key} (${left} ≠ ${right})`)
        }
    }
    const missingUsed = [...usedKeys].filter((key) => !zh.has(key)).sort()
    if (missingUsed.length > 0) {
        errors.push(`源码引用缺失键：${missingUsed.join(', ')}`)
    }
    return { errors, stats: { zh: zhKeys.length, en: enKeys.length, used: usedKeys.size } }
}

export function collectKeysFromContent(content) {
    const keys = new Set()
    for (const match of content.matchAll(/\bt\(\s*['"]([\w.-]+)['"]/g)) {
        keys.add(match[1])
    }
    for (const key of collectRegistryKeys(content)) {
        keys.add(key)
    }
    return keys
}

export function collectRegistryKeys(content) {
    const keys = []
    for (const match of content.matchAll(/\b(?:labelKey|descriptionKey|placeholderKey):\s*'([^']+)'/g)) {
        keys.push(match[1])
    }
    return keys
}

function collectUsedKeys() {
    const keys = new Set()
    for (const file of sourceFiles(projectRoot)) {
        if (!file.includes(`${join('i18n', 'locales')}`) && file.includes('node_modules')) {
            continue
        }
        const content = readFileSync(file, 'utf8')
        for (const key of collectKeysFromContent(content)) {
            keys.add(key)
        }
    }
    return keys
}

function main() {
    const zh = loadLocale('zh-CN')
    const en = loadLocale('en-US')
    const used = collectUsedKeys()
    const { errors, stats } = validateLocales({ zh, en, usedKeys: used })
    if (errors.length > 0) {
        console.error('i18n 键校验失败：')
        for (const error of errors) {
            console.error(`- ${error}`)
        }
        process.exitCode = 1
        return
    }
    console.info(`i18n 键校验通过：zh ${stats.zh} / en ${stats.en}，源码引用 ${stats.used}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
