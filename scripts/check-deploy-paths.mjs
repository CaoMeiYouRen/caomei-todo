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
    { key: 'AVATARS_DIR', value: '/data/attachments/avatars' },
    { key: 'ARTIFACTS_DIR', value: '/data/artifacts' },
    { key: 'LIST_BACKGROUNDS_DIR', value: '/data/list-backgrounds' },
]

export function checkDockerTriggers(content) {
    const errors = []
    // GITHUB_TOKEN 推 tag 不会触发 workflow；保留 tag 触发会形成不可达承诺。
    if (/^ {4}tags:\s*$/m.test(content)) {
        errors.push('docker.yml 不应使用 tag 触发（GITHUB_TOKEN 推 tag 不触发 workflow）')
    }
    return errors
}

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
    errors.push(...checkDockerTriggers(readFileSync(resolve(projectRoot, '.github/workflows/docker.yml'), 'utf8')))
    // 文档不得继续承诺不可达的 tag 自动发布链路。
    for (const doc of ['docs/plan/todo.md', 'docs/design/04-roadmap.md']) {
        const content = readFileSync(resolve(projectRoot, doc), 'utf8')
        if (/`v\*` tag 自动发布(?![^\n]*后续)/.test(content)) {
            errors.push(`${doc} 仍承诺 v* tag 自动发布；该链路受 GITHUB_TOKEN 限制，未接入`)
        }
    }
    if (errors.length > 0) {
        console.error('部署路径校验失败：')
        for (const error of errors) {
            console.error(`- ${error}`)
        }
        process.exitCode = 1
        return
    }
    console.info('部署路径校验通过：附件、头像与证据目录固定到 /data')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
