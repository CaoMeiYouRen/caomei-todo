import { accessSync, chmodSync, closeSync, constants, copyFileSync, existsSync, mkdtempSync, openSync, readFileSync, readSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import Database from 'better-sqlite3'
import {
    loadExistingApplyState,
    preflightDatabaseIntegrity,
    resolveApplyOwnerId,
    type ApplyDatabaseReader,
} from '../server/services/export/mstodo-apply'
import {
    buildMicrosoftTodoApplyPlan,
    formatMicrosoftTodoApplyPlan,
    parseMicrosoftTodoApplyInput,
} from '../shared/migration/microsoft-todo-apply'

export interface ApplyCliIo {
    log(message: string): void
    error(message: string): void
}

const USAGE = `Microsoft To Do 本地导入预检 CLI

用法：
  pnpm migrate:mstodo:apply --package <normalized/import.json> --owner <用户 ID 或邮箱> [选项]

选项：
  --package <path>     规范化导入包 normalized/import.json（必填）
  --import-map <path>  import-map.json；默认 <out>/import-map.json
  --reminders <path>   normalized/reminders.json；默认同目录 reminders.json（存在时校验，不写库）
  --warnings <path>    warnings.json；默认 <out>/warnings.json（存在时统计）
  --owner <id|email>   目标用户 ID 或邮箱（必填；仅用于定位本地用户）
  --database <path>    SQLite 文件或 sqlite:// URL；默认 DATABASE_URL 或 sqlite://./data/caomei-todo.sqlite
  --backup <path>      导入前备份目标（默认 backups/mstodo-import-<时间>.sqlite）；仅校验，不覆盖已有备份
  --account <label>    账号标签；显式提供时必须与 import-map.account 一致
  --dry-run            只读预检并输出导入计划（默认行为）
  --apply              预留：实际写入接入前拒绝
  -h, --help           显示本帮助

说明：
  - 本工具复用现有 JSON 导入 schema / 校验与本地 SQLite 预检；不新增服务端 upload / Graph 路由。
  - --dry-run 不修改源数据库、不创建备份 / 导入输出文件；只读打开失败或需要复制 WAL 快照时，仅使用权限受限的系统临时目录并在结束后删除。
  - 输出只含计数、警告统计与跳过原因，不打印任务标题 / 备注；JSON 解析失败不回显输入片段。
  - 只接受用户显式提供的本机导入包；真实数据 / token 不得进入仓库、日志、CI 或会话；本工具不访问 Graph / 网络。
  - 当前只完成只读预检 / dry-run；实际导入、幂等回滚与提醒 / 附件收尾在后续切片接入。`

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
 * 备份目标预检：拒绝覆盖源数据库、SQLite sidecar 与已存在备份集；不创建或修改任何文件。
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
    const existing = [target, `${target}.manifest.json`, `${target}.attachments`, `${target}.backgrounds`]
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
            },
            allowPositionals: false,
        })
        values = parsed.values
    } catch (error) {
        io.error(error instanceof Error ? error.message : String(error))
        io.error(USAGE)
        return 1
    }
    if (values.help) {
        io.log(USAGE)
        return 0
    }
    if (values.apply) {
        io.error('导入预检失败：--apply 尚未接入；当前仅支持只读预检 --dry-run')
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

    const packagePath = resolve(values.package)
    const importMapPath = values['import-map'] ? resolve(values['import-map']) : defaultMapPath(packagePath)
    const remindersExplicit = Boolean(values.reminders)
    const warningsExplicit = Boolean(values.warnings)
    const remindersPath = remindersExplicit ? resolve(values.reminders!) : defaultRemindersPath(packagePath)
    const warningsPath = warningsExplicit ? resolve(values.warnings!) : defaultWarningsPath(packagePath)
    const databaseUrl = normalizeDatabaseUrl(values.database ?? env.DATABASE_URL)
    let session: ReadonlySession | null = null

    try {
        const sourcePath = resolveDatabaseFile(databaseUrl)
        if (sourcePath === ':memory:') {
            throw new Error('备份预检需要文件型 SQLite，不支持 :memory:')
        }
        if (!existsSync(sourcePath) || !statSync(sourcePath).isFile()) {
            throw new Error(`数据库文件不存在：${sourcePath}`)
        }
        const backupPath = validateBackupTarget(
            sourcePath,
            resolve(values.backup ?? join('backups', `mstodo-import-${(options.now ?? new Date()).toISOString().replaceAll(':', '-')}.sqlite`)),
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

        io.log('[dry-run] 导入预检通过（不修改数据库、不写备份 / 数据文件）')
        for (const line of formatMicrosoftTodoApplyPlan(plan)) {
            io.log(`[dry-run] ${line}`)
        }
        io.log(`[dry-run] 备份预检通过：${backupPath}（导入前将创建备份集，dry-run 不写文件）`)
        io.log('[dry-run] 数据库完整性：ok；导入包 / import-map / 提醒 / 警告校验通过；未访问网络 / Graph')
        return 0
    } catch (error) {
        io.error(`导入预检失败：${error instanceof Error ? error.message : String(error)}`)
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
            console.error(error instanceof Error ? error.message : String(error))
            process.exitCode = 1
        })
}
