import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REQUIRED_TABLES = ['user', 'lists', 'tasks', 'task_steps', 'attachments', 'list_members', 'tags', 'task_tags']
const DATABASE_FILE = 'caomei-todo.sqlite'
const ATTACHMENTS_DIR = 'attachments'
const BACKGROUNDS_DIR = 'list-backgrounds'
const MANIFEST_FILE = 'restore.manifest.json'
const MANIFEST_TABLES = { lists: 'lists', tasks: 'tasks', steps: 'task_steps', attachments: 'attachments' }
const STORAGE_KEY_PATTERN = /^[0-9a-f-]{36}\.(jpg|png|webp)$/
const ATTACHMENT_KEY_PATTERN = /^[0-9a-zA-Z._/-]+$/

function countFiles(directory) {
    if (!existsSync(directory)) {
        return 0
    }
    let count = 0
    for (const entry of readdirSync(directory, { recursive: true })) {
        const path = resolve(directory, String(entry))
        try {
            if (statSync(path).isFile()) {
                count += 1
            }
        } catch {
            // 忽略瞬时删除。
        }
    }
    return count
}

function tableNames(db) {
    return new Set(db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all().map((row) => row.name))
}

function inspectDatabase(path) {
    const db = new Database(path, { readonly: true })
    try {
        const integrity = String(db.pragma('integrity_check', { simple: true }))
        const tables = tableNames(db)
        const missing = REQUIRED_TABLES.filter((name) => !tables.has(name))
        const counts = {}
        for (const [key, table] of Object.entries(MANIFEST_TABLES)) {
            if (!tables.has(table)) {
                counts[key] = 0
                continue
            }
            const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()
            counts[key] = Number(row?.count ?? 0)
        }
        const attachmentKeys = tables.has('attachments')
            ? db.prepare('SELECT storage_key FROM attachments LIMIT 10').all().map((row) => row.storage_key)
            : []
        const backgroundKeys = tables.has('lists')
            ? db.prepare(`SELECT background_key FROM lists WHERE background_key LIKE 'custom:%' LIMIT 10`).all()
                .map((row) => row.background_key.slice('custom:'.length))
            : []
        return { integrity, missing, counts, attachmentKeys, backgroundKeys }
    } finally {
        db.close()
    }
}

function assertBackupValid(backup, manifest) {
    if (!existsSync(backup)) {
        throw new Error(`备份数据库不存在：${backup}`)
    }
    const inspected = inspectDatabase(backup)
    if (inspected.integrity !== 'ok') {
        throw new Error(`备份完整性校验失败：${inspected.integrity}`)
    }
    if (inspected.missing.length > 0) {
        throw new Error(`备份缺少表：${inspected.missing.join(', ')}`)
    }
    const expected = manifest.dbRows
    if (!expected || typeof expected !== 'object') {
        throw new Error('备份清单缺少 dbRows 计数')
    }
    for (const key of Object.keys(MANIFEST_TABLES)) {
        if (expected[key] === undefined) {
            throw new Error(`备份清单缺少计数：${key}`)
        }
        if (Number(expected[key]) !== inspected.counts[key]) {
            throw new Error(`备份计数不一致：${key} 期望 ${expected[key]}，实际 ${inspected.counts[key]}`)
        }
    }
    if (manifest.attachmentsDir && !existsSync(manifest.attachmentsDir)) {
        throw new Error(`备份附件目录不存在：${manifest.attachmentsDir}`)
    }
    if (manifest.backgroundsDir && !existsSync(manifest.backgroundsDir)) {
        throw new Error(`备份背景目录不存在：${manifest.backgroundsDir}`)
    }
    if (manifest.attachmentsDir && countFiles(manifest.attachmentsDir) !== Number(manifest.attachments ?? 0)) {
        throw new Error('备份附件文件数与清单不一致')
    }
    if (manifest.backgroundsDir && countFiles(manifest.backgroundsDir) !== Number(manifest.backgrounds ?? 0)) {
        throw new Error('备份背景文件数与清单不一致')
    }
    return inspected
}

function assertTargetFree(targets, force) {
    const existing = targets.filter((path) => existsSync(path))
    if (existing.length > 0 && !force) {
        throw new Error(`目标已存在：${existing.join(', ')}；如需覆盖请加 --force`)
    }
    return existing
}

function moveAside(paths, stamp) {
    for (const path of paths) {
        renameSync(path, `${path}.bak-${stamp}`)
    }
}

/**
 * 把备份集恢复到目标目录；先校验备份与目标，再在临时目录组装并校验，最后原子换入。
 */
export function restoreDatabase({ backup, to, force = false } = {}) {
    if (!backup || !to) {
        throw new Error('恢复需要 backup 与 --to')
    }
    const backupPath = resolve(backup)
    const manifestPath = `${backupPath}.manifest.json`
    if (!existsSync(manifestPath)) {
        throw new Error(`缺少备份清单：${manifestPath}`)
    }
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (resolve(to) === dirname(backupPath)) {
        throw new Error('恢复目标不能与备份集目录相同')
    }

    const backupInfo = assertBackupValid(backupPath, manifest)
    const targetDir = resolve(to)
    const targetDb = join(targetDir, DATABASE_FILE)
    const targetAttachments = join(targetDir, ATTACHMENTS_DIR)
    const targetBackgrounds = join(targetDir, BACKGROUNDS_DIR)
    const targetManifest = join(targetDir, MANIFEST_FILE)
    const targets = [targetDb, `${targetDb}-wal`, `${targetDb}-shm`, targetAttachments, targetBackgrounds, targetManifest]
    const existing = assertTargetFree(targets, force)

    const stamp = `${process.pid}-${Date.now()}`
    const tempDir = join(targetDir, `.restore-tmp-${stamp}`)
    const tempDb = join(tempDir, DATABASE_FILE)
    const tempAttachments = join(tempDir, ATTACHMENTS_DIR)
    const tempBackgrounds = join(tempDir, BACKGROUNDS_DIR)
    mkdirSync(tempDir, { recursive: true })

    try {
        cpSync(backupPath, tempDb)
        if (manifest.attachmentsDir) {
            cpSync(manifest.attachmentsDir, tempAttachments, { recursive: true })
        }
        if (manifest.backgroundsDir) {
            cpSync(manifest.backgroundsDir, tempBackgrounds, { recursive: true })
        }

        const staged = inspectDatabase(tempDb)
        if (staged.integrity !== 'ok') {
            throw new Error(`恢复库完整性校验失败：${staged.integrity}`)
        }
        if (staged.missing.length > 0) {
            throw new Error(`恢复库缺少表：${staged.missing.join(', ')}`)
        }
        for (const key of Object.keys(MANIFEST_TABLES)) {
            if (staged.counts[key] !== backupInfo.counts[key]) {
                throw new Error(`恢复库计数不一致：${key}`)
            }
        }
        for (const key of staged.attachmentKeys) {
            if (!ATTACHMENT_KEY_PATTERN.test(key) || key.includes('..') || !existsSync(join(tempAttachments, key))) {
                throw new Error(`附件记录缺少文件或路径非法：${key}`)
            }
        }
        for (const key of staged.backgroundKeys) {
            if (!STORAGE_KEY_PATTERN.test(key) || !existsSync(join(tempBackgrounds, key))) {
                throw new Error(`背景记录缺少文件或路径非法：${key}`)
            }
        }

        mkdirSync(targetDir, { recursive: true })
        if (existing.length > 0) {
            moveAside(existing, stamp)
        }
        renameSync(tempDb, targetDb)
        if (existsSync(tempAttachments)) {
            renameSync(tempAttachments, targetAttachments)
        }
        if (existsSync(tempBackgrounds)) {
            renameSync(tempBackgrounds, targetBackgrounds)
        }
        writeFileSync(targetManifest, `${JSON.stringify({
            ...manifest,
            source: backupPath,
            database: targetDb,
            attachmentsDir: manifest.attachmentsDir ? targetAttachments : null,
            backgroundsDir: manifest.backgroundsDir ? targetBackgrounds : null,
            restoredAt: new Date().toISOString(),
        }, null, 2)}\n`, 'utf8')
        return {
            database: targetDb,
            attachments: manifest.attachmentsDir ? targetAttachments : null,
            backgrounds: manifest.backgroundsDir ? targetBackgrounds : null,
            counts: staged.counts,
            manifest: targetManifest,
        }
    } catch (error) {
        rmSync(tempDir, { recursive: true, force: true })
        throw error
    } finally {
        if (existsSync(tempDir)) {
            rmSync(tempDir, { recursive: true, force: true })
        }
    }
}

function parseArgs(argv) {
    const toIndex = argv.indexOf('--to')
    const to = toIndex >= 0 ? argv[toIndex + 1] : ''
    const force = argv.includes('--force')
    if (!to || to.startsWith('--')) {
        return { backup: '', to: '', force }
    }
    const backup = argv.find((item, index) => !item.startsWith('--') && index !== toIndex + 1)
    return { backup, to, force }
}

function main() {
    const { backup, to, force } = parseArgs(process.argv.slice(2))
    if (!backup || !to) {
        console.error('用法：pnpm db:restore -- <backup.sqlite> --to <目录> [--force]')
        process.exitCode = 1
        return
    }
    try {
        const result = restoreDatabase({ backup, to, force })
        console.info(`恢复完成：${result.database}`)
        console.info(`计数：${JSON.stringify(result.counts)}；附件：${result.attachments ?? '无'}；背景：${result.backgrounds ?? '无'}`)
    } catch (error) {
        console.error(`恢复失败：${error instanceof Error ? error.message : error}`)
        process.exitCode = 1
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
