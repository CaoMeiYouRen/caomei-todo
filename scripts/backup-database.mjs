import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function loadDotEnv(root) {
    const envPath = resolve(root, '.env')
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

function resolveSqlitePath(databaseUrl, root) {
    const raw = databaseUrl.slice('sqlite://'.length)
    if (raw === ':memory:') {
        throw new Error('内存数据库无法备份')
    }
    return raw.startsWith('/') ? raw : resolve(root, raw)
}

function countFiles(directory) {
    if (!existsSync(directory)) {
        return 0
    }
    let count = 0
    try {
        for (const entry of readdirSync(directory, { recursive: true })) {
            const path = resolve(directory, String(entry))
            try {
                if (statSync(path).isFile()) {
                    count += 1
                }
            } catch {
                // 忽略瞬时删除的文件。
            }
        }
    } catch {
        return 0
    }
    return count
}

function assertSafeTargets(source, target) {
    if (resolve(source) === resolve(target)) {
        throw new Error('备份目标不能等于源数据库')
    }
    if (target.endsWith('-wal') || target.endsWith('-shm')) {
        throw new Error('备份目标不能是 SQLite WAL / SHM 文件')
    }
}

/**
 * 原子备份 SQLite 与附件目录；失败时保留旧备份，不产出半成品。
 */
export function backupDatabase({
    root = projectRoot,
    source,
    target,
    attachmentsDir,
    backgroundsDir,
    now = new Date(),
    faults = {},
} = {}) {
    if (!source || !target) {
        throw new Error('备份需要 source 与 target')
    }
    assertSafeTargets(source, target)
    const targetAttachments = `${target}.attachments`
    const targetBackgrounds = `${target}.backgrounds`
    const targetManifest = `${target}.manifest.json`
    if (existsSync(target) || existsSync(targetManifest) || existsSync(targetAttachments) || existsSync(targetBackgrounds)) {
        throw new Error(`备份集已存在：${target}`)
    }

    mkdirSync(dirname(target), { recursive: true })
    const suffix = `${process.pid}-${now.getTime()}`
    const tempTarget = `${target}.tmp-${suffix}`
    const tempAttachments = `${targetAttachments}.tmp-${suffix}`
    const tempBackgrounds = `${targetBackgrounds}.tmp-${suffix}`
    const tempManifest = `${targetManifest}.tmp-${suffix}`
    try {
        const db = new Database(source, { readonly: true })
        let integrity = 'unknown'
        try {
            db.exec(`VACUUM INTO '${tempTarget.replaceAll('\'', '\'\'')}'`)
        } finally {
            db.close()
        }
        const dbRows = { lists: 0, tasks: 0, steps: 0, attachments: 0 }
        const verification = new Database(tempTarget, { readonly: true })
        try {
            const check = verification.pragma('integrity_check', { simple: true })
            integrity = String(check)
            for (const table of ['lists', 'tasks', 'task_steps', 'attachments']) {
                const row = verification.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()
                dbRows[table === 'task_steps' ? 'steps' : table] = Number(row?.count ?? 0)
            }
        } finally {
            verification.close()
        }

        const sourceAttachments = resolve(root, attachmentsDir ?? ((process.env.ATTACHMENTS_DIR ?? '').trim() || './data/attachments'))
        const attachmentsDirExists = existsSync(sourceAttachments)
        let attachments = 0
        if (attachmentsDirExists) {
            cpSync(sourceAttachments, tempAttachments, { recursive: true })
            attachments = countFiles(tempAttachments)
        }

        const sourceBackgrounds = resolve(root, backgroundsDir ?? ((process.env.LIST_BACKGROUNDS_DIR ?? '').trim() || './data/list-backgrounds'))
        const backgroundsDirExists = existsSync(sourceBackgrounds)
        let backgrounds = 0
        if (backgroundsDirExists) {
            cpSync(sourceBackgrounds, tempBackgrounds, { recursive: true })
            backgrounds = countFiles(tempBackgrounds)
        }

        const manifest = {
            database: target,
            source,
            attachmentsDir: attachmentsDirExists ? targetAttachments : null,
            attachments,
            attachmentsDirExists,
            backgroundsDir: backgroundsDirExists ? targetBackgrounds : null,
            backgrounds,
            backgroundsDirExists,
            dbRows,
            integrity,
            createdAt: now.toISOString(),
        }
        writeFileSync(tempManifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

        const committed = []
        try {
            renameSync(tempTarget, target)
            committed.push(target)
            if (faults.failRename === 'attachments') {
                throw new Error('测试注入：附件 rename 失败')
            }
            if (attachmentsDirExists) {
                renameSync(tempAttachments, targetAttachments)
                committed.push(targetAttachments)
            }
            if (faults.failRename === 'backgrounds') {
                throw new Error('测试注入：背景目录 rename 失败')
            }
            if (backgroundsDirExists) {
                renameSync(tempBackgrounds, targetBackgrounds)
                committed.push(targetBackgrounds)
            }
            if (faults.failRename === 'manifest') {
                throw new Error('测试注入：manifest rename 失败')
            }
            renameSync(tempManifest, targetManifest)
            committed.push(targetManifest)
        } catch (error) {
            for (const path of committed) {
                if (path === targetAttachments || path === targetBackgrounds) {
                    rmSync(path, { recursive: true, force: true })
                } else {
                    rmSync(path, { force: true })
                }
            }
            throw error
        }
        return { target, attachmentsDir: attachmentsDirExists ? targetAttachments : null, attachments, backgroundsDir: backgroundsDirExists ? targetBackgrounds : null, backgrounds, dbRows, manifest }
    } catch (error) {
        rmSync(tempTarget, { force: true })
        rmSync(tempManifest, { force: true })
        if (existsSync(tempAttachments)) {
            rmSync(tempAttachments, { recursive: true, force: true })
        }
        if (existsSync(tempBackgrounds)) {
            rmSync(tempBackgrounds, { recursive: true, force: true })
        }
        throw error
    }
}

function main() {
    loadDotEnv(projectRoot)
    const databaseUrl = process.env.DATABASE_URL ?? 'sqlite://./data/caomei-todo.sqlite'
    const source = resolveSqlitePath(databaseUrl, projectRoot)
    if (!existsSync(source)) {
        throw new Error(`数据库不存在：${source}`)
    }
    const targetArg = process.argv[2] ?? `backups/caomei-todo-${new Date().toISOString().replaceAll(':', '-')}.sqlite`
    const target = resolve(projectRoot, targetArg)
    const result = backupDatabase({ root: projectRoot, source, target })
    console.info(`备份完成：${result.target}`)
    console.info(`数据库计数：${JSON.stringify(result.dbRows)}；附件：${result.attachments} 个文件；背景：${result.backgrounds} 个文件`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
