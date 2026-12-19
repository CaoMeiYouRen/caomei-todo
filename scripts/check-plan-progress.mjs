#!/usr/bin/env node

/**
 * 校验规划进度自洽：段首完成数、进度表分子 / 审计列、容量上限与归档链接。
 *
 * 依据 docs/standards/planning.md §6：只有审计列为 `Review Gate Pass` 的条目才计入完成数。
 *
 * 用法：node scripts/check-plan-progress.mjs [--plan-dir docs/plan]
 *
 * 例外：在 todo.md 写 `<!-- plan-progress: allow <规则编号> 原因 -->` 可跳过该规则，
 * 输出会列出全部生效例外，便于 Review Gate 复核。
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_PLAN_DIR = join(projectRoot, 'docs/plan')
const COMPLETED_STATUS = new Set(['已完成', '已闭环'])
const EMPTY_CELL = new Set(['—', '-', ''])
const PHASE_PROGRESS = /进行中（\s*(\d+)\s*\/\s*(\d+)\s*）/
const NO_ACTIVE_PHASE = /当前无进行中阶段/
const ROW_COUNTS = /(\d+)\s*\/\s*(\d+)/
const ROW_CAPACITY = /计划\s*(\d+)\s*→\s*(\d+)/
const CAPACITY_GATE = /(\d+)\s*条[、,]\s*(\d+)\s*[–~-]\s*(\d+)\s*人日/
const EXCEPTION = /<!--\s*plan-progress:\s*allow\s+([a-z-]+)\s+(.+?)\s*-->/

/**
 * 取某个二级标题下的正文。
 */
export function section(content, title) {
    const pattern = new RegExp(`^##\\s*(?:${title}).*$`, 'm')
    const match = pattern.exec(content)
    if (!match) {
        return ''
    }
    const rest = content.slice(match.index + match[0].length)
    const end = rest.search(/^##\s/m)
    return end === -1 ? rest : rest.slice(0, end)
}

function cells(line) {
    return line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim())
}

/**
 * 解析进度表行。
 */
export function parseProgressRows(todo) {
    const table = section(todo, '3\\.\\s*进度表|进度表')
    const rows = []
    for (const line of table.split('\n')) {
        if (!line.trim().startsWith('|') || /^\|\s*-{2,}/.test(line) || /^\|\s*大条目/.test(line)) {
            continue
        }
        const columns = cells(line)
        if (columns.length < 6) {
            continue
        }
        const counts = ROW_COUNTS.exec(columns[1] ?? '')
        if (!counts) {
            continue
        }
        const capacity = ROW_CAPACITY.exec(columns[5] ?? '')
        rows.push({
            name: columns[0] ?? '',
            done: Number(counts[1]),
            total: Number(counts[2]),
            status: columns[2] ?? '',
            commits: columns[3] ?? '',
            audit: columns[4] ?? '',
            planned: capacity ? Number(capacity[1]) : null,
            actual: capacity ? Number(capacity[2]) : null,
        })
    }
    return rows
}

function parsePhase(todo) {
    const match = PHASE_PROGRESS.exec(todo)
    return match ? { done: Number(match[1]), total: Number(match[2]) } : null
}

function parseCapacityGate(todo) {
    for (const line of todo.split('\n')) {
        const match = CAPACITY_GATE.exec(line)
        if (match && line.includes('容量')) {
            return { items: Number(match[1]), min: Number(match[2]), max: Number(match[3]) }
        }
    }
    return null
}

function countAtomicItems(todo) {
    // 只认编号条目（#### M7.1.1 …）；说明性小节不计入容量。
    return (todo.match(/^####\s+M\d+\.\d+\.\d+/gm) ?? []).length
}

function parseExceptions(todo) {
    const list = []
    for (const line of todo.split('\n')) {
        const match = EXCEPTION.exec(line)
        if (match) {
            list.push({ rule: match[1], reason: match[2] })
        }
    }
    return list
}

/**
 * 校验 roadmap.md 阶段索引：已归档 / 已闭环阶段必须带可解析的归档或验收链接。
 */
export function checkRoadmapLinks(roadmap, planDir) {
    const errors = []
    for (const line of roadmap.split('\n')) {
        if (!line.trim().startsWith('|')) {
            continue
        }
        const columns = cells(line)
        if (columns.length < 3 || !/^(M\d+)$/.test(columns[0] ?? '')) {
            continue
        }
        const status = columns[1] ?? ''
        if (!/已归档|已闭环/.test(status)) {
            continue
        }
        const links = [...(columns[3] ?? '').matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1])
        const archiveLinks = links.filter((link) => /archive|audits/.test(link))
        if (archiveLinks.length === 0) {
            errors.push({ rule: 'archive-link', message: `${columns[0]} 已归档但缺少归档 / 验收链接` })
            continue
        }
        for (const link of archiveLinks) {
            if (/^https?:/.test(link)) {
                continue
            }
            const target = resolve(planDir, link.split('#')[0])
            if (!existsSync(target)) {
                errors.push({ rule: 'archive-link', message: `${columns[0]} 链接目标不存在：${link}` })
            }
        }
    }
    return errors
}

/**
 * 校验一份 todo / roadmap 文本。
 */
export function checkPlanProgress({ todo, roadmap, planDir = DEFAULT_PLAN_DIR }) {
    const errors = []
    const warnings = []
    const exceptions = parseExceptions(todo)
    const allowed = new Set(exceptions.map((item) => item.rule))
    const push = (error) => {
        if (allowed.has(error.rule)) {
            warnings.push({ rule: error.rule, message: `已按例外跳过：${error.message}` })
            return
        }
        errors.push(error)
    }

    const phase = parsePhase(todo)
    const noActivePhase = NO_ACTIVE_PHASE.test(todo)
    if (!phase && !noActivePhase) {
        push({ rule: 'phase-total', message: '未找到段首「进行中（x / N）」或「当前无进行中阶段」' })
    } else if (phase) {
        const rows = parseProgressRows(todo)
        const atomic = countAtomicItems(todo)
        if (rows.length === 0) {
            push({ rule: 'phase-total', message: '进度表没有可解析的行' })
        }
        const rowTotal = rows.reduce((sum, row) => sum + row.total, 0)
        const rowDone = rows.reduce((sum, row) => sum + row.done, 0)
        if (phase.total !== rowTotal) {
            push({ rule: 'phase-total', message: `段首总数 ${phase.total} 与进度表分母之和 ${rowTotal} 不一致` })
        }
        if (phase.total !== atomic) {
            push({ rule: 'phase-total', message: `段首总数 ${phase.total} 与原子条目数 ${atomic} 不一致` })
        }
        if (phase.done !== rowDone) {
            push({ rule: 'phase-done', message: `段首完成数 ${phase.done} 与进度表分子之和 ${rowDone} 不一致` })
        }

        for (const row of rows) {
            const label = row.name || '(未命名行)'
            if (row.done > row.total) {
                push({ rule: 'row-status', message: `${label} 分子 ${row.done} 大于分母 ${row.total}` })
            }
            if (row.done > 0) {
                if (EMPTY_CELL.has(row.commits)) {
                    push({ rule: 'row-commit', message: `${label} 有已完成条目但提交列为空` })
                }
                if (!row.audit.includes('Review Gate Pass')) {
                    push({ rule: 'row-audit', message: `${label} 有已完成条目但审计列不是 Review Gate Pass` })
                }
            }
            if (row.done === 0 && !EMPTY_CELL.has(row.audit)) {
                push({ rule: 'row-audit', message: `${label} 尚未完成却已填写审计结论` })
            }
            if (row.done === row.total && !COMPLETED_STATUS.has(row.status)) {
                push({ rule: 'row-status', message: `${label} 小条目已满但状态为「${row.status}」` })
            }
            if (row.done === 0 && !['未开始', '进行中', '已阻塞'].includes(row.status)) {
                push({ rule: 'row-status', message: `${label} 尚未开始却标记为「${row.status}」` })
            }
            if (row.planned === null) {
                push({ rule: 'capacity', message: `${label} 容量列缺少「计划 X → Y」` })
            } else if (row.actual !== null && row.actual > row.planned) {
                push({ rule: 'capacity', message: `${label} 实际 commits ${row.actual} 超过计划人日 ${row.planned}` })
            }
        }

        const gate = parseCapacityGate(todo)
        if (!gate) {
            push({ rule: 'capacity', message: '未找到容量门槛（N 条、A–B 人日）' })
        } else {
            const planned = rows.reduce((sum, row) => sum + (row.planned ?? 0), 0)
            if (gate.items !== phase.total) {
                push({ rule: 'capacity', message: `容量门槛声明 ${gate.items} 条，与阶段总数 ${phase.total} 不一致` })
            }
            if (planned < gate.min || planned > gate.max) {
                push({ rule: 'capacity', message: `计划人日合计 ${planned} 不在 ${gate.min}–${gate.max} 区间内` })
            }
        }
    }

    for (const error of checkRoadmapLinks(roadmap, planDir)) {
        push(error)
    }

    return { ok: errors.length === 0, errors, warnings, exceptions }
}

function readFile(path) {
    return readFileSync(path, 'utf8')
}

function main() {
    const planDir = DEFAULT_PLAN_DIR
    try {
        const result = checkPlanProgress({
            todo: readFile(join(planDir, 'todo.md')),
            roadmap: readFile(join(planDir, 'roadmap.md')),
            planDir,
        })
        for (const warning of result.warnings) {
            console.warn(`  例外 [${warning.rule}] ${warning.message}`)
        }
        if (!result.ok) {
            for (const error of result.errors) {
                console.error(`  [${error.rule}] ${error.message}`)
            }
            console.error(`规划进度校验失败：${result.errors.length} 项`)
            process.exitCode = 1
            return
        }
        console.info(`规划进度校验通过：${result.exceptions.length} 项例外`)
    } catch (error) {
        console.error(`规划进度校验失败：${error instanceof Error ? error.message : error}`)
        process.exitCode = 1
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
