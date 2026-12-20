import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
    FORBIDDEN_PATHS,
    REQUIRED_OVERRIDES,
    findUpstreamChecker,
    validateProjectSide,
} from '../../../scripts/ai/check-project-ai-assets.mjs'

const OVERRIDE_FRONTMATTER = (name: string) => `---
name: ${name}
upstream: CaoMeiYouRen/cmyr-skills-agents@b03a473
scope: project
---

# ${name} 项目覆盖
`

function createProject() {
    const root = mkdtempSync(join(tmpdir(), 'caomei-ai-assets-'))
    mkdirSync(join(root, '.ai', 'overrides', 'skills'), { recursive: true })
    mkdirSync(join(root, '.github'), { recursive: true })
    mkdirSync(join(root, 'docs', 'standards'), { recursive: true })
    for (const name of REQUIRED_OVERRIDES) {
        writeFileSync(join(root, '.ai', 'overrides', 'skills', `${name}.md`), OVERRIDE_FRONTMATTER(name))
    }
    writeFileSync(join(root, 'AGENTS.md'), '# AGENTS\n')
    writeFileSync(join(root, '.github', 'copilot-instructions.md'), '# Copilot\n')
    writeFileSync(join(root, 'docs', 'standards', 'ai-governance.md'), '# AI governance\n')
    writeFileSync(join(root, 'docs', 'standards', 'index.md'), '# Standards\n')
    symlinkSync('AGENTS.md', join(root, 'CLAUDE.md'))
    return root
}

const createdRoots: string[] = []

afterEach(() => {
    while (createdRoots.length > 0) {
        const root = createdRoots.pop()
        if (root) {
            rmSync(root, { recursive: true, force: true })
        }
    }
})

describe('AI 资产项目侧结构校验', () => {
    it('合法的全局安装 + 覆盖层项目通过', () => {
        const root = createProject()
        createdRoots.push(root)
        expect(validateProjectSide(root)).toEqual([])
    })

    it('拦截本地 canonical 根目录 vendor 与过期 manifest', () => {
        const root = createProject()
        createdRoots.push(root)
        mkdirSync(join(root, 'skills', 'code-reviewer'), { recursive: true })
        writeFileSync(join(root, 'skills', 'code-reviewer', 'SKILL.md'), '# canonical\n')
        mkdirSync(join(root, '.github', 'agents'), { recursive: true })
        writeFileSync(join(root, '.ai', 'manifest.json'), '{}\n')
        const errors = validateProjectSide(root)
        expect(errors.some((item) => item.includes('skills'))).toBe(true)
        expect(errors.some((item) => item.includes('.github/agents'))).toBe(true)
        expect(errors.some((item) => item.includes('.ai/manifest.json'))).toBe(true)
    })

    it('拦截缺少 frontmatter、非法 upstream 与失效平台镜像', () => {
        const root = createProject()
        createdRoots.push(root)
        writeFileSync(join(root, '.ai', 'overrides', 'skills', 'code-reviewer.md'), '# code-reviewer 项目覆盖\n')
        writeFileSync(
            join(root, '.ai', 'overrides', 'skills', 'ui-validator.md'),
            OVERRIDE_FRONTMATTER('ui-validator').replace(/upstream: .*/, 'upstream: not-a-valid-ref'),
        )
        mkdirSync(join(root, '.claude'), { recursive: true })
        symlinkSync('../.github/skills', join(root, '.claude', 'skills'))
        const errors = validateProjectSide(root)
        expect(errors.some((item) => item.includes('frontmatter'))).toBe(true)
        expect(errors.some((item) => item.includes('upstream 格式非法'))).toBe(true)
        expect(errors.some((item) => item.includes('.claude/skills'))).toBe(true)
    })

    it('未检出上游仓库时返回 null，且禁止路径覆盖全部平台镜像', () => {
        const root = createProject()
        createdRoots.push(root)
        expect(findUpstreamChecker(root, {})).toBeNull()
        for (const relativePath of [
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
        ]) {
            expect(FORBIDDEN_PATHS).toContain(relativePath)
        }
    })
})
