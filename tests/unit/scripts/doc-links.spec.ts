import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findMissingLinks } from '../../../scripts/check-doc-links.mjs'

describe('文档相对链接校验', () => {
    const root = mkdtempSync(join(tmpdir(), 'caomei-doc-links-'))
    mkdirSync(join(root, 'plan'), { recursive: true })
    writeFileSync(join(root, 'plan', 'target.md'), '# target')

    it('存在的外链、锚点与相对链接不报错', () => {
        const markdown = [
            '[外链](https://example.com/a)',
            '[锚点](#section)',
            '[站内绝对](/settings)',
            '[同目录](./target.md)',
            '[带锚点](./target.md#part)',
        ].join('\n')
        expect(findMissingLinks(join(root, 'plan', 'source.md'), markdown)).toEqual([])
    })

    it('围栏代码块与行内 code 中的链接不参与校验', () => {
        const markdown = [
            '```md',
            '[示例](./nope.md)',
            '```',
            '行内 `[示例](./nope-inline.md)` 也不参与。',
        ].join('\n')
        expect(findMissingLinks(join(root, 'plan', 'source.md'), markdown)).toEqual([])
    })

    it('失效相对链接被拦截', () => {
        const missing = findMissingLinks(join(root, 'plan', 'source.md'), '[缺失](./missing.md)')
        expect(missing).toHaveLength(1)
        expect(missing[0]).toContain('./missing.md')
    })
})
