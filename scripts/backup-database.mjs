import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function loadDotEnv() {
    const envPath = resolve(projectRoot, '.env')
    if (!existsSync(envPath)) {
        return
    }
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) {
            continue
        }
        const index = trimmed.indexOf('=')
        if (index === -1) {
            continue
        }
        const key = trimmed.slice(0, index).trim()
        const value = trimmed.slice(index + 1).trim()
        process.env[key] ??= value
    }
}

function resolveSqlitePath(databaseUrl) {
    const raw = databaseUrl.slice('sqlite://'.length)
    if (raw === ':memory:') {
        throw new Error('内存数据库无法备份')
    }
    return raw.startsWith('/') ? raw : resolve(projectRoot, raw)
}

loadDotEnv()
const databaseUrl = process.env.DATABASE_URL ?? 'sqlite://./data/caomei-todo.sqlite'
const source = resolveSqlitePath(databaseUrl)
if (!existsSync(source)) {
    throw new Error(`数据库不存在：${source}`)
}

const targetArg = process.argv[2] ?? `backups/caomei-todo-${new Date().toISOString().replaceAll(':', '-')}.sqlite`
const target = resolve(projectRoot, targetArg)
mkdirSync(dirname(target), { recursive: true })
if (existsSync(target)) {
    rmSync(target)
}

const db = new Database(source)
try {
    db.exec(`VACUUM INTO '${target.replaceAll('\'', '\'\'')}'`)
} finally {
    db.close()
}

console.info(`备份完成：${target}`)
