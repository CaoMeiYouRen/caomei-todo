#!/usr/bin/env node

/**
 * 校验 docker-compose 中持久化目录为 /data 下的绝对路径。
 *
 * 允许从本地开发相对路径切换到容器内绝对路径时遗漏；失败即阻断。
 *
 * 用法：node scripts/check-deploy-paths.mjs
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REQUIRED = [
    { key: 'ATTACHMENTS_DIR', value: '/data/attachments' },
    { key: 'ARTIFACTS_DIR', value: '/data/artifacts' },
    { key: 'LIST_BACKGROUNDS_DIR', value: '/data/list-backgrounds' },
]

export function checkComposePaths(content) {
    const errors = []
    for (const item of REQUIRED) {
        const pattern = new RegExp(`^\\s*${item.key}:\\s*(\\S+)\\s*$`, 'm')
        const match = pattern.exec(content)
        if (!match) {
            errors.push(`缺少 ${item.key} 字面量配置`)
            continue
        }
        if (match[1] !== item.value) {
            errors.push(`${item.key} 必须是 ${item.value}，当前为 ${match[1]}`)
        }
    }
    return errors
}

function main() {
    const content = readFileSync(resolve(projectRoot, 'docker-compose.yml'), 'utf8')
    const errors = checkComposePaths(content)
    if (errors.length > 0) {
        console.error('部署路径校验失败：')
        for (const error of errors) {
            console.error(`- ${error}`)
        }
        process.exitCode = 1
        return
    }
    console.info('部署路径校验通过：附件与证据目录固定到 /data')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
