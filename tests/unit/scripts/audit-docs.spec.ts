import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkAuditDoc, runAuditDocsCheck } from '../../../scripts/check-audit-docs.mjs'

const validDoc = `# 示例安全审计

## 1. 结论

- 结论：Pass

## 2. audit-depth 与覆盖矩阵

| 维度 | 结论 |
| --- | --- |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | 示例 | 安全 | 不安全 | 用例 | 修复 | fixed |

## 4. 未覆盖边界与残余风险

- 无。

## 5. 证据路径

- artifacts/security/example/check.log
`

describe('审计摘要格式校验', () => {
    it('完整摘要通过', () => {
        expect(checkAuditDoc(validDoc)).toEqual([])
    })

    it('仅缺 findings 的证据列也会被拦截', () => {
        const broken = validDoc.replace('| 实际 | 证据 | 修复方向', '| 实际 | 修复方向')
        expect(checkAuditDoc(broken)).toContain('findings')
    })

    it('缺 findings 表头时被拦截', () => {
        const broken = validDoc.replace(/\| 编号 \|.*\n\| --- \|.*\n/, '')
        expect(checkAuditDoc(broken)).toContain('findings')
    })

    it('缺残余风险时被拦截', () => {
        const broken = validDoc.replace('未覆盖边界与残余风险', '未覆盖边界')
        expect(checkAuditDoc(broken)).toContain('未覆盖边界与残余风险')
    })

    it('空文档报告全部小节', () => {
        expect(checkAuditDoc('')).toEqual(['结论', 'audit-depth', '覆盖矩阵', 'findings', '未覆盖边界与残余风险', '证据路径'])
    })

    it('UI 摘要缺 findings 表头同样被拦截', () => {
        const broken = validDoc.replace(/\| 编号 \|.*\n\| --- \|.*\n/, '')
        expect(checkAuditDoc(broken)).toContain('findings')
    })

    it('文件名维度：新 UI 摘要缺段会被扫描到', async () => {
        const root = await mkdtemp(join(tmpdir(), 'audit-docs-'))
        try {
            await mkdir(join(root, 'docs/audits'), { recursive: true })
            await writeFile(join(root, 'docs/audits/2026-12-10-ui-sample.md'), '# 示例\n')
            const { errors, checked } = runAuditDocsCheck(root)
            expect(checked).toBe(1)
            expect(errors[0]).toContain('2026-12-10-ui-sample.md')
        } finally {
            await rm(root, { recursive: true, force: true })
        }
    })

    it('审计摘要 todo 进度声明与 todo.md 不一致时被拦截', async () => {
        const root = await mkdtemp(join(tmpdir(), 'audit-docs-progress-'))
        try {
            await mkdir(join(root, 'docs/audits'), { recursive: true })
            await mkdir(join(root, 'docs/plan'), { recursive: true })
            await writeFile(join(root, 'docs/plan/todo.md'), '**M10 示例：进行中（1 / 6）。**\n')
            const claimed = validDoc.replace('## 5. 证据路径', '- todo M10.1.2（2 / 6）\n\n## 5. 证据路径')
            await writeFile(join(root, 'docs/audits/2026-12-26-security-sample.md'), claimed)
            const { errors } = runAuditDocsCheck(root)
            expect(errors.some((error) => error.includes('进度声明'))).toBe(true)

            await writeFile(join(root, 'docs/audits/2026-12-26-security-sample.md'), claimed.replace('2 / 6', '1 / 6'))
            expect(runAuditDocsCheck(root).errors).toEqual([])
        } finally {
            await rm(root, { recursive: true, force: true })
        }
    })

    it('仓库内安全与 UI 摘要全部通过', () => {
        const { errors, checked } = runAuditDocsCheck(process.cwd())
        expect(errors).toEqual([])
        expect(checked).toBeGreaterThan(0)
    })
})
