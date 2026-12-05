#!/usr/bin/env node

/**
 * 校验 AI 基建快照与平台链接：
 * 1. `.ai/manifest.json` 存在且文件哈希一致；
 * 2. `.github/skills` / `.github/agents` 与清单一致；
 * 3. `.claude` / `.agents` / `.opencode` 镜像为指向 `.github` 的符号链接；
 * 4. `CLAUDE.md` 指向 `AGENTS.md`；
 * 5. 项目覆盖层存在。
 *
 * 用法：node scripts/ai/check-ai-assets.mjs
 */

import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const manifestPath = join(projectRoot, '.ai/manifest.json')

const errors = []

function fail(message) {
    errors.push(message)
}

function assertFile(relativePath) {
    const absolute = join(projectRoot, relativePath)
    if (!existsSync(absolute) || !statSync(absolute).isFile()) {
        fail(`缺少文件：${relativePath}`)
        return false
    }
    return true
}

function hashFile(relativePath) {
    return createHash('sha256').update(readFileSync(join(projectRoot, relativePath))).digest('hex')
}

if (!existsSync(manifestPath)) {
    console.error('✖ 缺少 .ai/manifest.json；请先执行 npx cmyr-template-cli create 或 ai-update')
    process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const selection = manifest.l0Selection ?? {}

for (const skillName of selection.skills ?? []) {
    if (!assertFile(`.github/skills/${skillName}/SKILL.md`)) {
        continue
    }
}

for (const agentName of selection.agents ?? []) {
    assertFile(`.github/agents/${agentName}.agent.md`)
}

for (const [relativePath, expectedHash] of Object.entries(manifest.hashes ?? {})) {
    if (!assertFile(relativePath)) {
        continue
    }
    const actualHash = hashFile(relativePath)
    if (actualHash !== expectedHash) {
        fail(`哈希不一致：${relativePath}（快照被手工修改或上游更新未同步）`)
    }
}

const mirrors = [
    ['.claude/skills', '.github/skills'],
    ['.claude/agents', '.github/agents'],
    ['.agents/skills', '.github/skills'],
    ['.agents/agents', '.github/agents'],
    ['.opencode/skills', '.github/skills'],
    ['.opencode/agents', '.github/agents'],
]

for (const [linkPath, targetPath] of mirrors) {
    const absolute = join(projectRoot, linkPath)
    if (!existsSync(absolute)) {
        fail(`缺少镜像链接：${linkPath}`)
        continue
    }
    if (!lstatSync(absolute).isSymbolicLink()) {
        fail(`镜像不是符号链接：${linkPath}`)
        continue
    }
    const actual = readlinkSync(absolute).replaceAll('\\', '/')
    if (actual !== `../${targetPath}`) {
        fail(`镜像目标错误：${linkPath} -> ${actual}（期望 ../${targetPath}）`)
    }
}

const claudeLink = join(projectRoot, 'CLAUDE.md')
if (!existsSync(claudeLink) || !lstatSync(claudeLink).isSymbolicLink() || readlinkSync(claudeLink) !== 'AGENTS.md') {
    fail('CLAUDE.md 必须是指向 AGENTS.md 的符号链接')
}

for (const override of ['security-guardian', 'ui-validator']) {
    assertFile(`.ai/overrides/skills/${override}.md`)
}

for (const file of ['AGENTS.md', '.github/copilot-instructions.md', 'docs/standards/index.md']) {
    assertFile(file)
}

if (errors.length > 0) {
    console.error('✖ AI 资产校验失败：')
    for (const error of errors) {
        console.error(`  - ${error}`)
    }
    process.exit(1)
}

const skillCount = (selection.skills ?? []).length
const agentCount = (selection.agents ?? []).length
console.info(`✔ AI 资产校验通过：${skillCount} 个技能、${agentCount} 个代理，镜像与覆盖层完整`)
