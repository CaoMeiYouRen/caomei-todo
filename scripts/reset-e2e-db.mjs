import { rmSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const DEFAULT_URL = 'sqlite://./data/caomei-todo-e2e.sqlite'
const SAFE_SUFFIX = /-(?:e2e|sharing|visual|push)\.sqlite$/

export function resolveDatabasePath(url) {
    if (!url.startsWith('sqlite://')) {
        throw new Error(`仅支持 sqlite DATABASE_URL：${url}`)
    }
    const raw = url.slice('sqlite://'.length)
    if (raw === ':memory:') {
        return null
    }
    return raw.startsWith('/') ? raw : resolve(process.cwd(), raw)
}

/**
 * 只允许删除测试专用库：文件名带 -e2e/-sharing/-visual/-push，或位于系统临时目录。
 * 防止误删 .env 指向的开发库。
 */
export function assertSafeResetPath(path) {
    if (!path) {
        return
    }
    const tempRoot = tmpdir()
    if (path === tempRoot || path.startsWith(`${tempRoot}/`)) {
        return
    }
    if (!SAFE_SUFFIX.test(basename(path))) {
        throw new Error(`拒绝删除非测试数据库：${path}（文件名需含 -e2e/-sharing/-visual/-push）`)
    }
}

export function resetE2eDatabase(url = process.env.DATABASE_URL ?? DEFAULT_URL) {
    const path = resolveDatabasePath(url)
    if (!path) {
        console.info('内存数据库无需重置')
        return null
    }
    assertSafeResetPath(path)
    for (const suffix of ['', '-wal', '-shm']) {
        rmSync(`${path}${suffix}`, { force: true })
    }
    console.info(`已清理 E2E 数据库：${path}`)
    return path
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        resetE2eDatabase()
    } catch (error) {
        console.error(error instanceof Error ? error.message : error)
        process.exitCode = 1
    }
}
