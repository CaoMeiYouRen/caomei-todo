import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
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

function isInside(child, parent) {
    const resolvedChild = resolve(child)
    const resolvedParent = resolve(parent)
    return resolvedChild === resolvedParent || resolvedChild.startsWith(`${resolvedParent}${sep}`)
}

/**
 * 目录选项 / 环境变量统一解析：trim 后为空按未设置回退默认，避免空串解析为项目根。
 */
function resolveSourceDir(root, option, envKey, fallback) {
    const value = (option ?? '').trim() || (process.env[envKey] ?? '').trim()
    return value ? resolve(root, value) : fallback
}

function removeTempPath(path, directory) {
    if (!existsSync(path)) {
        return
    }
    if (directory) {
        rmSync(path, { recursive: true, force: true })
    } else {
        rmSync(path, { force: true })
    }
}

/**
 * 备份集权限收紧：数据库与清单 0600，数据目录 0700；失败 fail-closed。
 */
function tightenPermissions(entries, faults = {}) {
    for (const [path, mode] of entries) {
        if (!existsSync(path)) {
            continue
        }
        if (faults.failChmod === true || faults.failChmod === path) {
            throw new Error('测试注入：chmod 失败')
        }
        try {
            chmodSync(path, mode)
        } catch (error) {
            throw new Error(`收紧备份权限失败：${path}：${error instanceof Error ? error.message : error}`)
        }
    }
}

/**
 * 原子备份 SQLite、附件、背景、独立头像 / 产出物目录；失败时保留旧备份，不产出半成品。
 *
 * 独立头像 / 产出物目录位于 ATTACHMENTS_DIR 之外时才单独复制；位于其内时已随附件复制，
 * manifest 仅记录计数（avatarsDir / artifactsDir 置空），保持旧版恢复兼容。
 */
export function backupDatabase({
    root = projectRoot,
    source,
    target,
    attachmentsDir,
    backgroundsDir,
    avatarsDir,
    artifactsDir,
    now = new Date(),
    faults = {},
} = {}) {
    if (!source || !target) {
        throw new Error('备份需要 source 与 target')
    }
    assertSafeTargets(source, target)
    const targetAttachments = `${target}.attachments`
    const targetBackgrounds = `${target}.backgrounds`
    const targetAvatars = `${target}.avatars`
    const targetArtifacts = `${target}.artifacts`
    const targetManifest = `${target}.manifest.json`
    const existing = [target, targetManifest, targetAttachments, targetBackgrounds, targetAvatars, targetArtifacts]
        .filter((path) => existsSync(path))
    if (existing.length > 0) {
        throw new Error(`备份集已存在：${target}`)
    }

    mkdirSync(dirname(target), { recursive: true })
    const suffix = `${process.pid}-${now.getTime()}`
    const tempTarget = `${target}.tmp-${suffix}`
    const tempAttachments = `${targetAttachments}.tmp-${suffix}`
    const tempBackgrounds = `${targetBackgrounds}.tmp-${suffix}`
    const tempAvatars = `${targetAvatars}.tmp-${suffix}`
    const tempArtifacts = `${targetArtifacts}.tmp-${suffix}`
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

        const sourceAttachments = resolveSourceDir(root, attachmentsDir, 'ATTACHMENTS_DIR', resolve(root, './data/attachments'))
        const attachmentsDirExists = existsSync(sourceAttachments)
        let attachments = 0
        if (attachmentsDirExists) {
            cpSync(sourceAttachments, tempAttachments, { recursive: true })
            attachments = countFiles(tempAttachments)
        }

        const sourceBackgrounds = resolveSourceDir(root, backgroundsDir, 'LIST_BACKGROUNDS_DIR', resolve(root, './data/list-backgrounds'))
        const backgroundsDirExists = existsSync(sourceBackgrounds)
        let backgrounds = 0
        if (backgroundsDirExists) {
            cpSync(sourceBackgrounds, tempBackgrounds, { recursive: true })
            backgrounds = countFiles(tempBackgrounds)
        }

        const sourceAvatars = resolveSourceDir(root, avatarsDir, 'AVATARS_DIR', resolve(sourceAttachments, 'avatars'))
        const avatarsDirExists = existsSync(sourceAvatars)
        const separateAvatars = avatarsDirExists && !isInside(sourceAvatars, sourceAttachments)
        let avatars = 0
        if (avatarsDirExists) {
            if (separateAvatars) {
                cpSync(sourceAvatars, tempAvatars, { recursive: true })
                avatars = countFiles(tempAvatars)
            } else {
                avatars = countFiles(sourceAvatars)
            }
        }

        const sourceArtifacts = resolveSourceDir(root, artifactsDir, 'ARTIFACTS_DIR', resolve(root, './data/artifacts'))
        const artifactsDirExists = existsSync(sourceArtifacts)
        const separateArtifacts = artifactsDirExists && !isInside(sourceArtifacts, sourceAttachments)
        let artifacts = 0
        if (artifactsDirExists) {
            if (separateArtifacts) {
                cpSync(sourceArtifacts, tempArtifacts, { recursive: true })
                artifacts = countFiles(tempArtifacts)
            } else {
                artifacts = countFiles(sourceArtifacts)
            }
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
            avatarsDir: separateAvatars ? targetAvatars : null,
            avatars,
            avatarsDirExists,
            artifactsDir: separateArtifacts ? targetArtifacts : null,
            artifacts,
            artifactsDirExists,
            dbRows,
            integrity,
            createdAt: now.toISOString(),
        }
        writeFileSync(tempManifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

        tightenPermissions([
            [tempTarget, 0o600],
            [tempManifest, 0o600],
            [tempAttachments, 0o700],
            [tempBackgrounds, 0o700],
            [tempAvatars, 0o700],
            [tempArtifacts, 0o700],
        ], faults)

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
            if (faults.failRename === 'avatars') {
                throw new Error('测试注入：头像目录 rename 失败')
            }
            if (separateAvatars) {
                renameSync(tempAvatars, targetAvatars)
                committed.push(targetAvatars)
            }
            if (faults.failRename === 'artifacts') {
                throw new Error('测试注入：产出物目录 rename 失败')
            }
            if (separateArtifacts) {
                renameSync(tempArtifacts, targetArtifacts)
                committed.push(targetArtifacts)
            }
            if (faults.failRename === 'manifest') {
                throw new Error('测试注入：manifest rename 失败')
            }
            renameSync(tempManifest, targetManifest)
            committed.push(targetManifest)
        } catch (error) {
            for (const path of committed) {
                if ([targetAttachments, targetBackgrounds, targetAvatars, targetArtifacts].includes(path)) {
                    rmSync(path, { recursive: true, force: true })
                } else {
                    rmSync(path, { force: true })
                }
            }
            throw error
        }
        return {
            target,
            attachmentsDir: attachmentsDirExists ? targetAttachments : null,
            attachments,
            backgroundsDir: backgroundsDirExists ? targetBackgrounds : null,
            backgrounds,
            avatarsDir: separateAvatars ? targetAvatars : null,
            avatars,
            artifactsDir: separateArtifacts ? targetArtifacts : null,
            artifacts,
            dbRows,
            manifest,
        }
    } catch (error) {
        removeTempPath(tempTarget, false)
        removeTempPath(tempManifest, false)
        removeTempPath(tempAttachments, true)
        removeTempPath(tempBackgrounds, true)
        removeTempPath(tempAvatars, true)
        removeTempPath(tempArtifacts, true)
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
    console.info(`数据库计数：${JSON.stringify(result.dbRows)}；附件：${result.attachments} 个文件；背景：${result.backgrounds} 个文件；头像：${result.avatars} 个文件；产出物：${result.artifacts} 个文件`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
