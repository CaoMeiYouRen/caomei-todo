import { describe, expect, it } from 'vitest'
import { checkComposePaths, checkDockerTriggers } from '../../../scripts/check-deploy-paths.mjs'

describe('部署路径校验', () => {
    it('绝对路径通过', () => {
        expect(checkComposePaths('ATTACHMENTS_DIR: /data/attachments\nAVATARS_DIR: /data/attachments/avatars\nARTIFACTS_DIR: /data/artifacts\nLIST_BACKGROUNDS_DIR: /data/list-backgrounds')).toEqual([])
    })

    it('缺少背景目录时失败', () => {
        const errors = checkComposePaths('ATTACHMENTS_DIR: /data/attachments\nAVATARS_DIR: /data/attachments/avatars\nARTIFACTS_DIR: /data/artifacts')
        expect(errors).toEqual(['缺少 LIST_BACKGROUNDS_DIR 字面量配置'])
    })

    it('相对路径与插值被拦截', () => {
        const errors = checkComposePaths('ATTACHMENTS_DIR: ./data/attachments\nAVATARS_DIR: ./data/attachments/avatars\nARTIFACTS_DIR: ${ARTIFACTS_DIR:-/data/artifacts}\nLIST_BACKGROUNDS_DIR: ./data/list-backgrounds')
        expect(errors).toHaveLength(4)
    })


    it('docker.yml 不应保留不可达的 tag 触发', () => {
        expect(checkDockerTriggers('on:\n  push:\n    branches: [master]\n')).toEqual([])
        expect(checkDockerTriggers('on:\n  push:\n    tags:\n      - v*\n')).toHaveLength(1)
    })
})
