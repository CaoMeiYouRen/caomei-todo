#!/usr/bin/env node
/**
 * 扫描 server/ 下面向用户的中文 createError message，确保已在 shared/api-errors 注册。
 * 动态插值消息由运行时按状态码回退通用英文，这里只校验静态字面量。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { translateApiError } from '../shared/api-errors.ts'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CJK = /[\u4e00-\u9fff]/
const CREATE_ERROR = /\bcreateError\(\s*\{([\s\S]*?)\}\s*\)/g
const MESSAGE_LITERAL = /\bmessage:\s*(?:`([^`]+)`|'([^']+)'|"([^"]+)")/g
const HELPER_MESSAGE = /\b(?:badRequest|forbidden|notFound|conflict)\(\s*(?:'([^']+)'|"([^"]+)")/g

function sourceFiles(directory, out = []) {
    for (const entry of readdirSync(directory)) {
        const path = join(directory, entry)
        if (statSync(path).isDirectory()) {
            sourceFiles(path, out)
        } else if (extname(path) === '.ts') {
            out.push(path)
        }
    }
    return out
}

export function collectUnmapped(files) {
    const unmapped = []
    for (const file of files) {
        const content = readFileSync(file, 'utf8')
        const messages = []
        for (const call of content.matchAll(CREATE_ERROR)) {
            for (const match of (call[1] ?? '').matchAll(MESSAGE_LITERAL)) {
                messages.push(match[1] ?? match[2] ?? match[3] ?? '')
            }
        }
        for (const match of content.matchAll(HELPER_MESSAGE)) {
            messages.push(match[1] ?? match[2] ?? '')
        }
        for (const message of messages) {
            if (!CJK.test(message) || message.includes('${')) {
                continue
            }
            if (!translateApiError(message)) {
                unmapped.push(`${file.replace(`${projectRoot}/`, '')}: ${message}`)
            }
        }
    }
    return [...new Set(unmapped)]
}

const unmapped = collectUnmapped(sourceFiles(resolve(projectRoot, 'server')))
if (unmapped.length > 0) {
    console.error('未映射的 API 错误消息：')
    for (const item of unmapped) {
        console.error(`- ${item}`)
    }
    process.exitCode = 1
} else {
    console.info('API 错误消息映射校验通过')
}
