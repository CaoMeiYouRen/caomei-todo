import { describe, expect, it } from 'vitest'
import { checkComposePaths } from '../../../scripts/check-deploy-paths.mjs'

describe('部署路径校验', () => {
    it('绝对路径通过', () => {
        expect(checkComposePaths('ATTACHMENTS_DIR: /data/attachments\nARTIFACTS_DIR: /data/artifacts')).toEqual([])
    })

    it('相对路径与插值被拦截', () => {
        const errors = checkComposePaths('ATTACHMENTS_DIR: ./data/attachments\nARTIFACTS_DIR: ${ARTIFACTS_DIR:-/data/artifacts}')
        expect(errors).toHaveLength(2)
    })
})
