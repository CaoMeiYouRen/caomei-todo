import { accessSync, chmodSync, closeSync, constants, copyFileSync, existsSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import Database from 'better-sqlite3'
import type { DataSource } from 'typeorm'
import { backupDatabase } from '../scripts/backup-database.mjs'
import { createDataSource } from '../server/database'
import {
    loadExistingApplyState,
    loadObsoleteApplyTasks,
    preflightDatabaseIntegrity,
    resolveApplyOwnerId,
    type ApplyDatabaseReader,
} from '../server/services/export/mstodo-apply'
import { executeMicrosoftTodoApply } from '../server/services/export/mstodo-apply-execute'
import {
    buildMicrosoftTodoApplyPlan,
    formatMicrosoftTodoApplyPlan,
    parseMicrosoftTodoApplyInput,
} from '../shared/migration/microsoft-todo-apply'

export interface ApplyCliIo {
    log(message: string): void
    error(message: string): void
}

const USAGE = `Microsoft To Do 本地导入 CLI

用法：
  pnpm migrate:mstodo:apply --package <normalized/import.json> --owner <用户 ID 或邮箱> [选项]
  pnpm migrate:mstodo:apply --apply --package <...> --owner <...> --database <...> --backup <...> [--prune --confirm-prune] [选项]

选项：
  --package <path>     规范化导入包 normalized/import.json（必填）
  --import-map <path>  import-map.json；默认 <out>/import-map.json
  --reminders <path>   normalized/reminders.json；默认同目录 reminders.json（缺失按 0）
  --warnings <path>    warnings.json；默认 <out>/warnings.json（缺失按 0）
  --owner <id|email>   目标用户 ID 或邮箱（必填；仅用于定位本地用户）
  --database <path>    SQLite 文件或 sqlite:// URL；默认 DATABASE_URL 或 sqlite://./data/caomei-todo.sqlite；--apply 必须显式传入
  --backup <path>      导入前备份目标；默认 backups/mstodo-import-<时间>.sqlite；--apply 必须显式传入且目标不得存在
  --account <label>    账号标签；显式提供时必须与 import-map.account 一致
  --dry-run            只读预检并输出导入计划（默认行为，不写库 / 不写备份）
  --apply              显式写入：先创建备份集，再在单个事务内幂等导入；失败事务回滚并保留备份
  --prune              仅配合 --apply：将 import-map 中源已消失的映射任务软删除
  --confirm-prune      配合 --prune 的二次确认；未提供时 --prune 直接拒绝
  -h, --help           显示本帮助

说明：
  - 复用现有 JSON 导入 schema / 校验与本地 SQLite 预检；不新增服务端 upload / Graph 路由。
  - dry-run 不修改源数据库、不创建备份 / 导入输出文件；只读打开失败或需要复制 WAL 快照时，仅使用权限受限的系统临时目录并在结束后删除。
  - apply 在备份后以事务执行：重复运行 create 0 / unchanged N；源变更只 update；源任务消失默认保留，仅在 --prune 且 --confirm-prune 时软删除；失败事务回滚并从保留的备份恢复。
  - 提醒按同任务同时间点去重；非法 / 缺失字段只写 warning 跳过，不猜测；附件默认不下载，仅保留引用 / 元数据与 attachments_deferred 警告。
  - 输出 / 报告只含计数、警告统计与跳过 / 失败原因，不打印任务标题 / 备注；JSON 解析失败不回显输入片段。
  - 只接受用户显式提供的本机导入包；真实数据 / token 不得进入仓库、日志、CI 或会话；本工具不访问 Graph / 网络。`

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function readDotEnvValue(key: string): string | undefined {
    const envPath = join(PROJECT_ROOT, '.env')
    if (!existsSync(envPath)) {
        return undefined
    }
    try {
        for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
            const trimmed = line.trim()
            if (!trimmed || trimmed.startsWith('#')) {
                continue
            }
            const index = trimmed.indexOf('=')
            if (index === -1) {
                continue
            }
            if (trimmed.slice(0, index).trim() !== key) {
                continue
            }
            const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')
            return value || undefined
        }
    } catch {
        // .env 不可读时退回环境变量 / 默认目录。
    }
    return undefined
}

function resolveBackupStorageDirs(env: NodeJS.ProcessEnv): { attachmentsDir?: string, backgroundsDir?: string } {
    const merged = { ...process.env, ...env }
    const attachmentsDir = merged.ATTACHMENTS_DIR?.trim() || readDotEnvValue('ATTACHMENTS_DIR')
    const backgroundsDir = merged.LIST_BACKGROUNDS_DIR?.trim() || readDotEnvValue('LIST_BACKGROUNDS_DIR')
    return { attachmentsDir, backgroundsDir }
}

function readJsonFile(path: string, label: string): unknown {
    if (!existsSync(path)) {
        throw new Error(`${label} 不存在：${path}`)
    }
    try {
        return JSON.parse(readFileSync(path, 'utf8')) as unknown
    } catch {
        // 不输出 JSON.parse 的片段提示，避免把真实任务内容带进错误输出。
        throw new Error(`无法解析 ${label}：JSON 格式无效`)
    }
}

function normalizeDatabaseUrl(value: string | undefined): string {
    const raw = value?.trim()
    if (!raw) {
        return 'sqlite://./data/caomei-todo.sqlite'
    }
    if (raw.startsWith('sqlite://')) {
        return raw
    }
    return `sqlite://${resolve(raw)}`
}

function resolveDatabaseFile(databaseUrl: string): string {
    const raw = databaseUrl.slice('sqlite://'.length)
    if (!raw) {
        throw new Error('DATABASE_URL 缺少 SQLite 路径')
    }
    if (raw === ':memory:') {
        return raw
    }
    return raw.startsWith('/') ? raw : resolve(raw)
}

function assertWritableBackupParent(targetPath: string): void {
    let directory = dirname(targetPath)
    while (!existsSync(directory)) {
        const parent = dirname(directory)
        if (parent === directory) {
            break
        }
        directory = parent
    }
    if (!existsSync(directory) || !statSync(directory).isDirectory()) {
        throw new Error('备份目标父路径不可用')
    }
    try {
        accessSync(directory, constants.W_OK)
    } catch {
        throw new Error('备份目标父目录不可写')
    }
}

function isWalModeDatabase(path: string): boolean {
    const fd = openSync(path, 'r')
    try {
        const header = Buffer.alloc(20)
        const read = readSync(fd, header, 0, header.length, 0)
        return read >= 20 && header[18] === 2 && header[19] === 2
    } finally {
        closeSync(fd)
    }
}

/**
 * 备份目标预检：拒绝覆盖源数据库、SQLite sidecar 与已存在备份集 / 报告；不创建或修改任何文件。
 */
export function validateBackupTarget(sourcePath: string, targetPath: string): string {
    const source = resolve(sourcePath)
    const target = resolve(targetPath)
    const caseInsensitive = process.platform === 'win32' || process.platform === 'darwin'
    const samePath = caseInsensitive ? source.toLowerCase() === target.toLowerCase() : source === target
    if (!source || samePath) {
        throw new Error('备份目标不能等于源数据库')
    }
    if (/-wal$|-shm$|-journal$/.test(target)) {
        throw new Error('备份目标不能是 SQLite WAL / SHM / journal 文件')
    }
    const existing = [target, `${target}.manifest.json`, `${target}.attachments`, `${target}.backgrounds`, `${target}.report.json`]
        .filter((path) => existsSync(path))
    if (existing.length > 0) {
        throw new Error(`备份目标已存在：${target}`)
    }
    return target
}

interface ReadonlySession {
    reader: ApplyDatabaseReader
    close(): void
}

/**
 * 专用只读预检连接：不经过应用的 TypeORM 初始化（不执行 WAL pragma / mkdir）。
 * 非 WAL 且无 sidecar 时直接只读打开；WAL / sidecar 数据库先复制到权限受限的临时快照，
 * 避免只读打开改写源库 sidecar，结束后删除临时目录。
 */
function openReadonlySession(sourcePath: string): ReadonlySession {
    const sidecars = ['-wal', '-shm'].filter((suffix) => existsSync(`${sourcePath}${suffix}`))
    const needsSnapshot = isWalModeDatabase(sourcePath) || sidecars.length > 0
    let databasePath = sourcePath
    let tempDir: string | null = null
    if (needsSnapshot) {
        tempDir = mkdtempSync(join(tmpdir(), 'caomei-mstodo-preflight-'))
        chmodSync(tempDir, 0o700)
        databasePath = join(tempDir, basename(sourcePath))
        copyFileSync(sourcePath, databasePath)
        for (const suffix of sidecars) {
            copyFileSync(`${sourcePath}${suffix}`, `${databasePath}${suffix}`)
        }
    }
    const database = new Database(databasePath, { readonly: true, fileMustExist: true })
    const reader: ApplyDatabaseReader = {
        query: async (sql, params = []) => database.prepare(sql).all(...params),
    }
    return {
        reader,
        close: () => {
            try {
                database.close()
            } finally {
                if (tempDir) {
                    rmSync(tempDir, { recursive: true, force: true })
                }
            }
        },
    }
}

function defaultMapPath(packagePath: string): string {
    const packageDir = dirname(packagePath)
    const parentDir = basename(packageDir) === 'normalized' ? dirname(packageDir) : packageDir
    return join(parentDir, 'import-map.json')
}

function defaultWarningsPath(packagePath: string): string {
    const packageDir = dirname(packagePath)
    const parentDir = basename(packageDir) === 'normalized' ? dirname(packageDir) : packageDir
    return join(parentDir, 'warnings.json')
}

function defaultRemindersPath(packagePath: string): string {
    return join(dirname(packagePath), 'reminders.json')
}

function writeApplyReport(backupPath: string, report: Record<string, unknown>): string {
    const reportPath = `${backupPath}.report.json`
    if (existsSync(reportPath)) {
        throw new Error(`导入报告已存在：${reportPath}`)
    }
    const tempPath = `${reportPath}.tmp-${process.pid}-${Date.now()}`
    try {
        writeFileSync(tempPath, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
        renameSync(tempPath, reportPath)
    } catch (error) {
        rmSync(tempPath, { force: true })
        throw error
    }
    return reportPath
}

function errorMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error)
    return message.length > 300 ? `${message.slice(0, 297)}...` : message
}

export interface ApplyCliOptions {
    now?: Date
}

export async function runApplyMstodoCli(
    argv: string[],
    io: ApplyCliIo = console,
    env: NodeJS.ProcessEnv = process.env,
    options: ApplyCliOptions = {},
): Promise<number> {
    let values: {
        help?: boolean
        package?: string
        'import-map'?: string
        reminders?: string
        warnings?: string
        owner?: string
        database?: string
        backup?: string
        account?: string
        'dry-run'?: boolean
        apply?: boolean
        prune?: boolean
        'confirm-prune'?: boolean
    }
    try {
        const parsed = parseArgs({
            args: argv,
            options: {
                help: { type: 'boolean', short: 'h' },
                package: { type: 'string' },
                'import-map': { type: 'string' },
                reminders: { type: 'string' },
                warnings: { type: 'string' },
                owner: { type: 'string' },
                database: { type: 'string' },
                backup: { type: 'string' },
                account: { type: 'string' },
                'dry-run': { type: 'boolean' },
                apply: { type: 'boolean' },
                prune: { type: 'boolean' },
                'confirm-prune': { type: 'boolean' },
            },
            allowPositionals: false,
        })
        values = parsed.values
    } catch (error) {
        io.error(errorMessage(error))
        io.error(USAGE)
        return 1
    }
    if (values.help) {
        io.log(USAGE)
        return 0
    }
    if (values.apply && values['dry-run']) {
        io.error('导入失败：--apply 与 --dry-run 不能同时使用')
        return 1
    }
    if (values.prune && !values.apply) {
        io.error('导入失败：--prune 仅配合 --apply 使用')
        return 1
    }
    if (values.prune && !values['confirm-prune']) {
        io.error('导入失败：--prune 需要同时显式传入 --confirm-prune 二次确认')
        return 1
    }
    if (values['confirm-prune'] && !values.prune) {
        io.error('导入失败：--confirm-prune 需要与 --prune 同时使用')
        return 1
    }
    if (!values.package || !values.package.trim()) {
        io.error('导入预检失败：需要 --package <normalized/import.json>')
        return 1
    }
    if (!values.owner || !values.owner.trim()) {
        io.error('导入预检失败：需要 --owner <用户 ID 或邮箱>')
        return 1
    }
    if (values.apply && !values.backup) {
        io.error('导入失败：--apply 需要显式 --backup <path> 备份目标')
        return 1
    }
    if (values.apply && !values.database) {
        io.error('导入失败：--apply 需要显式 --database <path> 数据库目标')
        return 1
    }

    const packagePath = resolve(values.package)
    const importMapPath = values['import-map'] ? resolve(values['import-map']) : defaultMapPath(packagePath)
    const remindersExplicit = Boolean(values.reminders)
    const warningsExplicit = Boolean(values.warnings)
    const remindersPath = remindersExplicit ? resolve(values.reminders!) : defaultRemindersPath(packagePath)
    const warningsPath = warningsExplicit ? resolve(values.warnings!) : defaultWarningsPath(packagePath)
    const databaseUrl = normalizeDatabaseUrl(values.database ?? env.DATABASE_URL)
    const now = options.now ?? new Date()
    let session: ReadonlySession | null = null
    let backupPath = ''

    try {
        const sourcePath = resolveDatabaseFile(databaseUrl)
        if (sourcePath === ':memory:') {
            throw new Error('导入预检需要文件型 SQLite，不支持 :memory:')
        }
        if (!existsSync(sourcePath) || !statSync(sourcePath).isFile()) {
            throw new Error(`数据库文件不存在：${sourcePath}`)
        }
        backupPath = validateBackupTarget(
            sourcePath,
            resolve(values.backup ?? join('backups', `mstodo-import-${now.toISOString().replaceAll(':', '-')}.sqlite`)),
        )
        assertWritableBackupParent(backupPath)

        const packageValue = readJsonFile(packagePath, '导入包')
        const importMapValue = readJsonFile(importMapPath, 'import-map')
        if (remindersExplicit && !existsSync(remindersPath)) {
            throw new Error(`reminders 文件不存在：${remindersPath}`)
        }
        if (warningsExplicit && !existsSync(warningsPath)) {
            throw new Error(`warnings 文件不存在：${warningsPath}`)
        }
        const remindersValue = existsSync(remindersPath) ? readJsonFile(remindersPath, 'reminders.json') : undefined
        const warningsValue = existsSync(warningsPath) ? readJsonFile(warningsPath, 'warnings.json') : undefined
        const parsed = parseMicrosoftTodoApplyInput({
            packageValue,
            importMapValue,
            remindersValue,
            warningsValue,
            account: values.account?.trim() || undefined,
        })

        session = openReadonlySession(sourcePath)
        await preflightDatabaseIntegrity(session.reader)
        const ownerId = await resolveApplyOwnerId(session.reader, values.owner)
        const existing = await loadExistingApplyState(session.reader, ownerId, parsed.packageValue)
        const plan = buildMicrosoftTodoApplyPlan(parsed.packageValue, existing, parsed.reminders, parsed.warnings)
        const obsoleteRows = await loadObsoleteApplyTasks(session.reader, parsed.importMap, parsed.packageValue)
        if (values.prune && obsoleteRows.some((row) => row.ownerId !== ownerId)) {
            throw new Error('源任务映射包含不属于当前导入用户的记录，拒绝清理')
        }
        if (values.prune && obsoleteRows.some((row) => row.sourceUid !== row.sourceKey)) {
            throw new Error('源任务映射与本地来源标识不一致，拒绝清理')
        }
        const retainedCount = obsoleteRows.filter((row) => row.ownerId === ownerId && !row.deletedAt).length

        if (!values.apply) {
            io.log('[dry-run] 导入预检通过（不修改数据库、不写备份 / 数据文件）')
            for (const line of formatMicrosoftTodoApplyPlan(plan)) {
                io.log(`[dry-run] ${line}`)
            }
            if (retainedCount > 0) {
                if (values.prune) {
                    io.log(`[dry-run] 源任务：将软删除 ${retainedCount} 条已映射但源中消失的任务（dry-run 不修改）`)
                } else {
                    io.log(`[dry-run] 源任务：保留 ${retainedCount} 条已映射但源中消失的任务（默认不自动删；--prune 需 --confirm-prune）`)
                }
            }
            io.log(`[dry-run] 备份预检通过：${backupPath}（导入前将创建备份集，dry-run 不写文件）`)
            io.log('[dry-run] 数据库完整性：ok；导入包 / import-map / 提醒 / 警告校验通过；未访问网络 / Graph')
            return 0
        }

        // 备份前关闭只读快照，避免 WAL 读写交错。
        session.close()
        session = null
        backupDatabase({
            source: sourcePath,
            target: backupPath,
            now,
            ...resolveBackupStorageDirs(env),
        })

        let dataSource: DataSource | null = null
        let result: Awaited<ReturnType<typeof executeMicrosoftTodoApply>>
        try {
            dataSource = createDataSource(databaseUrl)
            await dataSource.initialize()
            result = await executeMicrosoftTodoApply(dataSource, {
                ownerId,
                packageValue: parsed.packageValue,
                importMap: parsed.importMap,
                reminders: parsed.reminders,
                warnings: parsed.warnings,
                prune: Boolean(values.prune),
                pruneConfirmed: Boolean(values['confirm-prune']),
                now,
            })
        } catch (error) {
            if (dataSource?.isInitialized) {
                try {
                    await dataSource.destroy()
                } catch {
                    // 回滚后连接清理失败不覆盖原始错误。
                }
            }
            const message = errorMessage(error)
            let reportWriteError = ''
            try {
                writeApplyReport(backupPath, {
                    version: 1,
                    app: 'caomei-todo-mstodo-apply',
                    status: 'rolled_back',
                    appliedAt: now.toISOString(),
                    backup: backupPath,
                    counts: plan,
                    prune: {
                        requested: Boolean(values.prune),
                        confirmed: Boolean(values['confirm-prune']),
                        retained: retainedCount,
                        deleted: 0,
                    },
                    error: message,
                    attachmentsDownloaded: 0,
                })
            } catch (reportError) {
                reportWriteError = errorMessage(reportError)
            }
            io.error(`导入失败，事务已回滚（备份保留：${backupPath}）：${message}`)
            if (reportWriteError) {
                io.error(`报告写入失败（备份保留，可手工恢复）：${reportWriteError}`)
            }
            return 1
        }
        // 事务已提交；连接清理失败不能把已提交结果误报为回滚。
        if (dataSource?.isInitialized) {
            try {
                await dataSource.destroy()
            } catch (error) {
                io.log(`[apply] 警告：连接关闭失败（数据已提交）：${errorMessage(error)}`)
            }
        }

        let reportPath = `${backupPath}.report.json`
        let reportError = ''
        try {
            reportPath = writeApplyReport(backupPath, {
                version: 1,
                app: 'caomei-todo-mstodo-apply',
                status: 'applied',
                appliedAt: now.toISOString(),
                backup: backupPath,
                counts: result.plan,
                remindersCreated: result.remindersCreated,
                reminderWarnings: result.reminderWarnings,
                prune: result.prune,
                attachmentsDownloaded: 0,
            })
        } catch (error) {
            reportError = errorMessage(error)
        }
        io.log(`[apply] 导入完成：已创建备份并写入数据库；备份：${backupPath}`)
        for (const line of formatMicrosoftTodoApplyPlan(result.plan)) {
            io.log(`[apply] ${line}`)
        }
        if (result.prune.requested) {
            io.log(`[apply] 源任务：软删除 ${result.prune.deleted} 条；保留 0 条`)
        } else if (result.prune.retained > 0) {
            io.log(`[apply] 源任务：保留 ${result.prune.retained} 条（未执行 --prune）`)
        }
        if (reportError) {
            io.log(`[apply] 附件：未下载内容；仅保留引用 / 元数据警告；报告写入失败：${reportError}`)
            io.error(`导入已写入数据库，但报告写入失败：${reportError}`)
            return 1
        }
        io.log(`[apply] 附件：未下载内容；仅保留引用 / 元数据警告；报告：${reportPath}`)
        return 0
    } catch (error) {
        const prefix = values.apply ? '导入失败' : '导入预检失败'
        io.error(`${prefix}：${errorMessage(error)}`)
        return 1
    } finally {
        session?.close()
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    runApplyMstodoCli(process.argv.slice(2))
        .then((code) => {
            if (code !== 0) {
                process.exitCode = code
            }
        })
        .catch((error: unknown) => {
            console.error(errorMessage(error))
            process.exitCode = 1
        })
}
