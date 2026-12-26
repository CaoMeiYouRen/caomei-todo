#!/usr/bin/env node

/**
 * 校验 GitHub Actions 中的 E2E / 视觉工作流与 package.json 契约是否漂移。
 *
 * 稳定契约：
 * 1. 含 Playwright 的 job 必须安装 chromium（可含 matrix browser）与 CJK 字体 fonts-noto-cjk；
 * 2. workflow 直接调用 Playwright 统一使用 `pnpm exec playwright test`，且通过 `--project=` 限制项目；
 * 3. 禁止 `pnpm run <e2e-script> -- ...`（会把 -- 传给 Playwright，导致项目过滤失效）；
 * 4. 运行完整 e2e（playwright.e2e.config.ts，非 e2e-smoke）的 job 必须声明 E2E_PERF_P95_BUDGET_MS，
 *    且各工作流声明的预算值保持一致。
 *
 * 用法：node scripts/check-e2e-workflow-drift.mjs [--root <dir>]
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const WORKFLOW_DIR = '.github/workflows'
const E2E_SCRIPTS = ['test:e2e', 'test:e2e:smoke', 'test:e2e:sharing', 'test:visual']
const FONT_PACKAGE = 'fonts-noto-cjk'
const PERF_ENV = 'E2E_PERF_P95_BUDGET_MS'
const E2E_CONFIG = 'playwright.e2e.config.ts'

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function listWorkflowFiles(root) {
    const dir = join(root, WORKFLOW_DIR)
    if (!existsSync(dir)) {
        return []
    }
    return readdirSync(dir)
        .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
        .sort()
        .map((name) => ({ name, content: readFileSync(join(dir, name), 'utf8') }))
}

function parseJobs(content) {
    const lines = content.split(/\r?\n/)
    const jobs = []
    let inJobs = false
    let current = null
    for (const line of lines) {
        if (/^jobs:\s*$/.test(line)) {
            inJobs = true
            continue
        }
        if (!inJobs) {
            continue
        }
        if (/^\S/.test(line) && !line.trim().startsWith('#')) {
            inJobs = false
            current = null
            continue
        }
        const match = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)
        if (match) {
            current = { name: match[1], lines: [] }
            jobs.push(current)
            continue
        }
        if (current) {
            current.lines.push(line)
        }
    }
    return jobs.map((job) => ({ name: job.name, text: job.lines.join('\n') }))
}

function extractRunCommands(jobText) {
    const lines = jobText.split(/\r?\n/)
    const commands = []
    for (let index = 0; index < lines.length; index += 1) {
        const match = /^\s*-?\s*run:\s*(.*)$/.exec(lines[index])
        if (!match) {
            continue
        }
        let value = match[1].trim()
        if (value === '|' || value === '|-' || value === '>' || value === '>-') {
            const baseIndent = lines[index].search(/\S/)
            const block = []
            let next = index + 1
            while (next < lines.length && (lines[next].trim() === '' || lines[next].search(/\S/) > baseIndent)) {
                block.push(lines[next].trim())
                next += 1
            }
            value = block.join(' ').trim()
            index = next - 1
        }
        commands.push(value.replace(/^['"]|['"]$/g, ''))
    }
    return commands
}

function referencedScript(command) {
    for (const name of E2E_SCRIPTS) {
        const pattern = new RegExp(`(?:^|\\s)pnpm\\s+(?:run\\s+)?${escapeRegex(name)}(?:\\s|$)`)
        if (pattern.test(command)) {
            return name
        }
    }
    return null
}

function getJobProfile(job, scripts) {
    const commands = extractRunCommands(job.text)
    const directPlaywright = commands.filter((command) => /\bplaywright\s+test\b/.test(command))
    const scriptRefs = commands.map((command) => referencedScript(command)).filter(Boolean)
    const expanded = scriptRefs.map((name) => scripts[name] ?? '')
    const effective = [...directPlaywright, ...expanded]
    const usesE2eConfig = effective.some((command) => command.includes(E2E_CONFIG))
    const isSmoke = scriptRefs.includes('test:e2e:smoke') || job.name === 'e2e-smoke'
    const hasDirectPnpmRunDash = commands.some((command) => {
        const name = referencedScript(command)
        return Boolean(name) && new RegExp(`(?:^|\\s)pnpm\\s+run\\s+${escapeRegex(name)}\\s+--`).test(command)
    })
    return {
        commands,
        directPlaywright,
        scriptRefs,
        isPlaywright: directPlaywright.length > 0 || scriptRefs.length > 0,
        effective,
        usesE2eConfig,
        isSmoke,
        hasDirectPnpmRunDash,
    }
}

function checkJob({ workflowName, job, scripts, workflowHasBudget }) {
    const errors = []
    const profile = getJobProfile(job, scripts)
    if (!profile.isPlaywright) {
        return { errors, checked: false }
    }
    const prefix = `${workflowName} / ${job.name}`
    if (!/playwright\s+install/.test(job.text) || !/\bchromium\b/.test(job.text)) {
        errors.push(`${prefix}: 缺少 playwright install chromium（含 with-deps）`)
    }
    if (!job.text.includes(FONT_PACKAGE)) {
        errors.push(`${prefix}: 缺少 CJK 字体安装（${FONT_PACKAGE}）`)
    }
    if (profile.hasDirectPnpmRunDash) {
        errors.push(`${prefix}: 禁止 pnpm run <e2e-script> --（会破坏 Playwright 项目过滤）`)
    }
    for (const command of profile.directPlaywright) {
        if (!/pnpm\s+exec\s+playwright\s+test\b/.test(command)) {
            errors.push(`${prefix}: 直接调用 Playwright 应使用 pnpm exec playwright test：${command}`)
        }
        if (command.includes(E2E_CONFIG) && !/--project=/.test(command)) {
            errors.push(`${prefix}: playwright.e2e.config.ts 调用缺少 --project= 单项目过滤：${command}`)
        }
    }
    for (const scriptName of profile.scriptRefs) {
        const scriptCommand = scripts[scriptName] ?? ''
        if (scriptCommand.includes(E2E_CONFIG) && !/--project=/.test(scriptCommand)) {
            errors.push(`${prefix}: package.json ${scriptName} 缺少 --project= 单项目过滤`)
        }
    }
    if (profile.usesE2eConfig && !profile.isSmoke && !workflowHasBudget && !new RegExp(`${PERF_ENV}:`).test(job.text)) {
        errors.push(`${prefix}: 运行完整 e2e 需要声明 ${PERF_ENV}`)
    }
    return { errors, checked: true }
}

/**
 * 校验工作流漂移；返回 { errors, checked }。
 */
export function checkWorkflowDrift({ root = projectRoot } = {}) {
    const errors = []
    const packageJsonPath = join(root, 'package.json')
    if (!existsSync(packageJsonPath)) {
        return { errors: ['缺少 package.json'], checked: 0 }
    }
    const scripts = JSON.parse(readFileSync(packageJsonPath, 'utf8')).scripts ?? {}
    const workflows = listWorkflowFiles(root)
    let checked = 0

    const budgets = []
    for (const workflow of workflows) {
        for (const match of workflow.content.matchAll(new RegExp(`${PERF_ENV}:\\s*["']?(\\d+)["']?`, 'g'))) {
            budgets.push({ workflow: workflow.name, value: match[1] })
        }
    }
    const distinctBudgets = [...new Set(budgets.map((entry) => entry.value))]
    if (distinctBudgets.length > 1) {
        errors.push(`工作流 ${PERF_ENV} 预算不一致：${budgets.map((entry) => `${entry.workflow}=${entry.value}`).join('、')}`)
    }

    for (const workflow of workflows) {
        const workflowHasBudget = new RegExp(`${PERF_ENV}:`).test(workflow.content)
        for (const job of parseJobs(workflow.content)) {
            const result = checkJob({ workflowName: workflow.name, job, scripts, workflowHasBudget })
            if (result.checked) {
                checked += 1
                errors.push(...result.errors)
            }
        }
    }

    return { errors, checked }
}

function main() {
    let root = projectRoot
    const index = process.argv.indexOf('--root')
    if (index !== -1 && process.argv[index + 1]) {
        root = resolve(process.argv[index + 1])
    }
    const { errors, checked } = checkWorkflowDrift({ root })
    if (errors.length > 0) {
        console.error('E2E 工作流漂移校验失败：')
        for (const error of errors) {
            console.error(`- ${error}`)
        }
        process.exitCode = 1
        return
    }
    console.info(`E2E 工作流漂移校验通过：检查 ${checked} 个 Playwright job`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
