#!/usr/bin/env node

/**
 * 将项目 `ai:check` 转发到 cmyr-skills-agents 的统一 checker：
 * `scripts/check-project-ai-assets.mjs --project . --skip-global --strict`。
 *
 * 上游目录优先取 `CMYR_SKILLS_AGENTS_DIR`，否则取项目同级 `../cmyr-skills-agents`。
 * 无论上游是否可用都先执行项目侧结构校验：
 * 禁止本地 canonical vendor / 过期 manifest / 失效平台镜像，覆盖层 frontmatter 完整。
 * 未检出上游仓库的环境（例如 CI）完成项目侧结构校验后直接通过。
 *
 * 用法：node scripts/ai/check-project-ai-assets.mjs
 */

import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const REQUIRED_OVERRIDES = ['code-reviewer', 'conventional-committer', 'security-guardian', 'ui-validator']
export const FORBIDDEN_PATHS = [
    'skills',
    'agents',
    '.github/skills',
    '.github/agents',
    '.opencode/skills',
    '.opencode/agents',
    '.claude/skills',
    '.claude/agents',
    '.agents/skills',
    '.agents/agents',
    '.ai/manifest.json',
]
const UPSTREAM_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{7,40}$/

export function findUpstreamChecker(root = projectRoot, env = process.env) {
    const candidates = [
        env.CMYR_SKILLS_AGENTS_DIR,
        resolve(root, '../cmyr-skills-agents'),
    ].filter(Boolean)
    for (const candidate of candidates) {
        const checker = join(resolve(candidate), 'scripts/check-project-ai-assets.mjs')
        if (existsSync(checker)) {
            return checker
        }
    }
    return null
}

function parseOverrideFrontmatter(content) {
    const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
    const lines = normalized.split('\n')
    if (lines[0]?.trim() !== '---') {
        return { present: false, data: {} }
    }
    const endLine = lines.findIndex((line, index) => index > 0 && line.trim() === '---')
    if (endLine === -1) {
        return { present: true, data: {}, invalid: 'frontmatter 缺少闭合的 ---' }
    }
    const data = {}
    for (let index = 1; index < endLine; index++) {
        const rawLine = lines[index]
        const line = rawLine.trim()
        if (!line || line.startsWith('#')) {
            continue
        }
        const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(rawLine)
        if (!match) {
            return { present: true, data, invalid: `frontmatter 无法解析：${line.slice(0, 60)}` }
        }
        data[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2')
    }
    return { present: true, data }
}

export function validateProjectSide(root = projectRoot) {
    const errors = []
    for (const relativePath of FORBIDDEN_PATHS) {
        let exists = true
        try {
            lstatSync(join(root, relativePath))
        } catch {
            exists = false
        }
        if (exists) {
            errors.push(`已迁移为全局安装 + 覆盖层，不应存在：${relativePath}`)
        }
    }
    for (const name of REQUIRED_OVERRIDES) {
        const relativePath = `.ai/overrides/skills/${name}.md`
        const absolutePath = join(root, relativePath)
        if (!existsSync(absolutePath)) {
            errors.push(`缺少覆盖文件：${relativePath}`)
            continue
        }
        const frontmatter = parseOverrideFrontmatter(readFileSync(absolutePath, 'utf8'))
        if (!frontmatter.present) {
            errors.push(`覆盖文件缺少 frontmatter：${relativePath}`)
        } else if (frontmatter.invalid) {
            errors.push(`覆盖文件 frontmatter 非法：${relativePath}（${frontmatter.invalid}）`)
        } else {
            for (const field of ['name', 'upstream', 'scope']) {
                if (!frontmatter.data[field]) {
                    errors.push(`覆盖文件 frontmatter 缺少 ${field}：${relativePath}`)
                }
            }
            if (frontmatter.data.name && frontmatter.data.name !== name) {
                errors.push(`覆盖文件 frontmatter name 不匹配：${relativePath}`)
            }
            if (frontmatter.data.scope && frontmatter.data.scope !== 'project') {
                errors.push(`覆盖文件 frontmatter scope 必须为 project：${relativePath}`)
            }
            if (frontmatter.data.upstream && !UPSTREAM_RE.test(frontmatter.data.upstream)) {
                errors.push(`覆盖文件 frontmatter upstream 格式非法：${relativePath}`)
            }
        }
    }
    const claudeLink = join(root, 'CLAUDE.md')
    if (!existsSync(claudeLink) || !lstatSync(claudeLink).isSymbolicLink() || readlinkSync(claudeLink) !== 'AGENTS.md') {
        errors.push('CLAUDE.md 必须是指向 AGENTS.md 的符号链接')
    }
    for (const relativePath of ['AGENTS.md', '.github/copilot-instructions.md', 'docs/standards/ai-governance.md', 'docs/standards/index.md']) {
        if (!existsSync(join(root, relativePath))) {
            errors.push(`缺少必需文件：${relativePath}`)
        }
    }
    return errors
}

function main() {
    const errors = validateProjectSide(projectRoot)
    if (errors.length > 0) {
        console.error('✖ AI 资产项目侧结构校验失败：')
        for (const item of errors) {
            console.error(`  - ${item}`)
        }
        process.exit(1)
    }
    const upstreamChecker = findUpstreamChecker(projectRoot)
    if (!upstreamChecker) {
        console.info(`✔ AI 资产项目侧结构校验通过（未检出 cmyr-skills-agents，跳过完整 checker）：${REQUIRED_OVERRIDES.length} 个覆盖文件`)
        return
    }
    const result = spawnSync(
        process.execPath,
        [upstreamChecker, '--project', projectRoot, '--skip-global', '--strict'],
        { stdio: 'inherit' },
    )
    if (result.error) {
        console.error(`执行上游 AI checker 失败：${result.error.message}`)
        process.exit(1)
    }
    process.exit(result.status ?? 1)
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
    main()
}
