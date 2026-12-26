#!/usr/bin/env node

/**
 * 校验 docs/audits 下的安全审计摘要是否具备最小内容。
 *
 * 依据 docs/audits/README.md：结论、audit-depth 与覆盖矩阵、findings（位置 / 期望 / 实际 / 证据 / 修复方向 / 状态）、未覆盖边界与残余风险、证据路径。
 * 校验 `YYYY-MM-DD-security-*.md` 与 `YYYY-MM-DD-ui-*.md`；早期 UI 摘要在白名单内。
 *
 * 用法：node scripts/check-audit-docs.mjs
 */

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const AUDIT_DOC_PATTERN = /^\d{4}-\d{2}-\d{2}-(security|ui)-.+\.md$/
// 早期 UI 摘要沿用旧格式；新摘要在通过前先按本节要求的六段式书写。
const LEGACY_UI_DOCS = new Set(['2026-12-06-ui-m0.md', '2026-12-06-ui-m2.md'])
const FINDINGS_COLUMNS = ['位置', '期望', '实际', '证据', '修复方向', '状态']
const TODO_PROGRESS = /进行中（\s*(\d+)\s*\/\s*(\d+)\s*）/
const TODO_PROGRESS_CLAIM = /\btodo\s+M\d+(?:\.\d+)*\s*（\s*(\d+)\s*\/\s*(\d+)\s*）/g

function section(content, title) {
    const pattern = new RegExp(`^##\\s*(?:\\d+\\.\\s*)?${title}.*$`, 'm')
    const match = pattern.exec(content)
    if (!match) {
        return ''
    }
    const rest = content.slice(match.index + match[0].length)
    const end = rest.search(/^##\s/m)
    return end === -1 ? rest : rest.slice(0, end)
}

function findingsHeader(content) {
    const findings = section(content, 'Findings')
    const header = findings.split('\n').find((line) => line.trim().startsWith('|'))
    return header ? header.split('|').map((cell) => cell.trim()) : []
}

const REQUIRED_SECTIONS = [
    {
        key: '结论',
        test: (content) => /\bPass\b|\bReject\b/.test(section(content, '结论')),
    },
    { key: 'audit-depth', test: (content) => /audit-depth/i.test(content) },
    { key: '覆盖矩阵', test: (content) => /覆盖矩阵|检查项/.test(content) },
    {
        key: 'findings',
        test: (content) => {
            const header = findingsHeader(content)
            return FINDINGS_COLUMNS.every((column) => header.includes(column))
        },
    },
    { key: '未覆盖边界与残余风险', test: (content) => /未覆盖/.test(content) && /残余风险/.test(content) },
    { key: '证据路径', test: (content) => /证据路径/.test(content) },
]

/**
 * 返回缺失的小节名；空数组表示符合要求。
 */
export function checkAuditDoc(content) {
    return REQUIRED_SECTIONS.filter((item) => !item.test(content)).map((item) => item.key)
}

/**
 * 读取 todo.md 当前阶段进行中进度；无进行中阶段返回 null。
 */
function readTodoProgress(root) {
    try {
        const todo = readFileSync(join(root, 'docs/plan/todo.md'), 'utf8')
        const match = TODO_PROGRESS.exec(todo)
        return match ? { done: Number(match[1]), total: Number(match[2]) } : null
    } catch {
        return null
    }
}

/**
 * 对账审计摘要中的 `todo M10.x（x / N）` 进度声明与当前 todo.md 阶段进度，防止摘要与事实源漂移。
 */
function checkProgressClaims(content, todoProgress) {
    if (!todoProgress) {
        return []
    }
    const mismatches = []
    for (const match of content.matchAll(TODO_PROGRESS_CLAIM)) {
        const done = Number(match[1])
        const total = Number(match[2])
        if (done !== todoProgress.done || total !== todoProgress.total) {
            mismatches.push(match[0])
        }
    }
    return mismatches.length > 0
        ? [`进度声明 ${mismatches.join('、')} 与 todo.md 当前阶段 ${todoProgress.done} / ${todoProgress.total} 不一致`]
        : []
}

/**
 * 扫描目录并返回错误列表，便于单测复用。
 */
export function runAuditDocsCheck(root = projectRoot) {
    const directory = join(root, 'docs/audits')
    const errors = []
    let checked = 0
    const todoProgress = readTodoProgress(root)
    for (const filename of readdirSync(directory).sort()) {
        if (!AUDIT_DOC_PATTERN.test(filename) || LEGACY_UI_DOCS.has(filename)) {
            continue
        }
        checked += 1
        const content = readFileSync(join(directory, filename), 'utf8')
        const missing = checkAuditDoc(content)
        if (missing.length > 0) {
            errors.push(`${filename}: 缺少 ${missing.join(' / ')}`)
        }
        for (const message of checkProgressClaims(content, todoProgress)) {
            errors.push(`${filename}: ${message}`)
        }
    }
    return { errors, checked }
}

function main() {
    const { errors, checked } = runAuditDocsCheck()
    if (errors.length > 0) {
        console.error('审计摘要校验失败：')
        for (const error of errors) {
            console.error(`- ${error}`)
        }
        process.exitCode = 1
        return
    }
    console.info(`审计摘要校验通过（安全与 UI 摘要 ${checked} 个）`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
