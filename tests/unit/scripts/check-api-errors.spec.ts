import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectUnmapped } from '../../../scripts/check-api-errors.mjs'

describe('API 错误消息映射校验脚本', () => {
    it('提取 createError 与 helper 的中文字面量并拦截未映射项', async () => {
        const dir = await mkdtemp(join(tmpdir(), 'api-errors-check-'))
        const file = join(dir, 'sample.ts')
        try {
            await writeFile(file, `
                export function sample() {
                    throw createError({ statusCode: 400, message: '未映射的错误' })
                    badRequest('另一个未映射')
                }
            `)
            const unmapped = collectUnmapped([file])
            expect(unmapped.some((item) => item.includes('未映射的错误'))).toBe(true)
            expect(unmapped.some((item) => item.includes('另一个未映射'))).toBe(true)
        } finally {
            await rm(dir, { recursive: true, force: true })
        }
    })

    it('已注册消息与动态插值不报错', async () => {
        const dir = await mkdtemp(join(tmpdir(), 'api-errors-check-'))
        const file = join(dir, 'mapped.ts')
        try {
            await writeFile(file, `
                export function sample(scope: string) {
                    throw createError({ statusCode: 400, message: '缺少文件' })
                    throw createError({ statusCode: 403, message: \`agent 缺少 \${scope} 权限\` })
                }
            `)
            expect(collectUnmapped([file])).toEqual([])
        } finally {
            await rm(dir, { recursive: true, force: true })
        }
    })
})
