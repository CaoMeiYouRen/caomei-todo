#!/usr/bin/env node

/**
 * 校验 docs 目录下 markdown 的相对链接指向真实文件（忽略外链、锚点与站内绝对路径）。
 *
 * 用法：node scripts/check-doc-links.mjs
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** 去掉围栏代码块与行内 code，避免示例链接被当成真实链接。 */
export function stripCode(markdown) {
    return markdown
        .replace(/^[ \t]*(```|~~~)[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm, '')
        .replace(/``[^`]*``|`[^`\n]*`/g, '')
}

/**
 * 抽出 markdown 链接目标（含图片），去掉标题部分。
 * 不支持参考式链接、HTML 链接、带空格目标与括号嵌套路径。
 */
export function extractLinks(markdown) {
    const targets = []
    for (const match of stripCode(markdown).matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        targets.push(match[1])
    }
    return targets
}

export function isExternalTarget(target) {
    return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target) || target.startsWith('#') || target.startsWith('/')
}

/**
 * 返回相对链接的失效列表；exists 可注入，便于单测。
 */
export function findMissingLinks(filePath, markdown, exists = existsSync) {
    const missing = []
    for (const raw of extractLinks(markdown)) {
        if (isExternalTarget(raw)) {
            continue
        }
        const withoutFragment = raw.split('#')[0].split('?')[0]
        if (!withoutFragment) {
            continue
        }
        let decoded = withoutFragment
        try {
            decoded = decodeURI(withoutFragment)
        } catch {
            // 保留原始写法，交给存在性校验报错。
        }
        const absolute = resolve(dirname(filePath), decoded)
        if (!exists(absolute)) {
            missing.push(`${filePath.replace(`${projectRoot}/`, '')}: ${raw}`)
        }
    }
    return missing
}

function walk(directory, files = []) {
    for (const entry of readdirSync(directory)) {
        const full = join(directory, entry)
        if (statSync(full).isDirectory()) {
            walk(full, files)
        } else if (entry.endsWith('.md')) {
            files.push(full)
        }
    }
    return files
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
    const files = walk(join(projectRoot, 'docs'))
    if (files.length === 0) {
        console.error('未找到任何 docs markdown 文件，链接校验未执行。')
        process.exit(1)
    }
    const missing = files.flatMap((file) => findMissingLinks(file, readFileSync(file, 'utf8')))
    if (missing.length > 0) {
        console.error(`文档相对链接失效 ${missing.length} 处：`)
        for (const item of missing) {
            console.error(`- ${item}`)
        }
        process.exit(1)
    }
    console.info(`文档链接校验通过：${files.length} 个文件`)
}
