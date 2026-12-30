import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { backupDatabase } from '../scripts/backup-database.mjs'
import {
    applyUserAnonymization,
    planUserAnonymization,
    type UserAnonymizationResult,
} from '../server/services/users/anonymize'
import { assertUserCleanupSchema } from '../server/services/users/cleanup'
import {
    applyUserPurge,
    planUserPurge,
    type UserPurgeResult,
} from '../server/services/users/purge'
import {
    USER_MAINTENANCE_EXIT_CODES,
    applyUserMutation,
    applyUserPasswordReset,
    assertUserMutationSchema,
    assertUserPasswordResetSchema,
    findUserInventory,
    isAnonymizedAccount,
    listUserInventory,
    openReadonlyUserDatabase,
    planUserMutation,
    resolveMutationConfirmation,
    validateNewPassword,
    type MutationConfirmation,
    type ReadonlyUserDatabase,
    type UserInventoryRecord,
    type UserMutationAction,
    type UserMutationResult,
} from '../server/services/users/maintenance'

export interface UserMaintenanceCliIo {
    log(message: string): void
    error(message: string): void
}

export interface UserMaintenanceCliOptions {
    now?: Date
    readStdin?: () => Promise<string>
    projectRoot?: string
    backupRoot?: string
    attachmentsDir?: string
    backgroundsDir?: string
    avatarsDir?: string
    artifactsDir?: string
}

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const READ_ONLY_COMMANDS = new Set(['list', 'show'])
const MUTATION_COMMANDS = new Map<string, UserMutationAction>([
    ['disable', 'disable'],
    ['enable', 'enable'],
    ['revoke-sessions', 'revoke-sessions'],
    ['delete', 'delete'],
    ['reset-password', 'reset-password'],
])
const SUPPORTED_COMMANDS = ['list', 'show', 'disable', 'enable', 'revoke-sessions', 'delete', 'reset-password']
const ACTION_LABELS: Record<UserMutationAction, string> = {
    disable: '禁用用户',
    enable: '启用用户',
    'revoke-sessions': '撤销会话',
    delete: '软删除用户（禁用并撤销会话，保留数据）',
    'reset-password': '重置密码',
}

const USAGE = `维护者 CLI（实例账号盘点与维护）

用法：
  pnpm user:list [--database <path>] [--json]
  pnpm user:show --user <用户 ID 或邮箱> [--database <path>] [--json]
  pnpm user:disable --user <用户 ID 或邮箱> [--dry-run] [--apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm user:enable --user <用户 ID 或邮箱> [--dry-run] [--apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm user:revoke-sessions --user <用户 ID 或邮箱> [--dry-run] [--apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm user:delete --user <用户 ID 或邮箱> [--dry-run] [--apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm user:delete --user <用户 ID 或邮箱> --anonymize [--backup <path>] [--dry-run] [--apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm user:delete --user <用户 ID 或邮箱> --purge [--backup <path>] [--dry-run] [--apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm user:reset-password --user <用户 ID 或邮箱> [--dry-run] [--password-stdin --apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm exec tsx scripts/user-maintenance.ts <${SUPPORTED_COMMANDS.join('|')}> [选项]

选项：
  --user <id|email>     目标用户的 ID 或邮箱（show / 变更命令必填）
  --database <path>     SQLite 文件或 sqlite:// URL；默认 DATABASE_URL / .env / sqlite://./data/caomei-todo.sqlite
  --json                输出 JSON（仅白名单元数据与变更计数）
  --dry-run             显式声明只读预览（变更命令默认 dry-run，不写库）
  --apply               变更操作显式写入；必须同时提供匹配目标的 --confirm；匿名化 / 物理清理还必须提供 --backup
  --confirm <值>        变更操作二次确认（必须匹配目标用户 ID 或邮箱）；未提供 --apply 时拒绝
  --password-stdin      仅 reset-password --apply：从标准输入读取新密码（不通过命令行参数）
  --anonymize           仅 delete：在目标已禁用后匿名化账号（改写身份字段并删除凭据 / 会话 / 通知通道，保留任务与附件）
  --purge               仅 delete：在目标已禁用后物理清理该用户及其自有数据（不可逆，需先备份）
  --backup <path>       仅 delete --anonymize / --purge --apply：写入前备份集目标（必须不存在）
  -h, --help            显示本帮助

退出码：
  0 成功；1 参数 / 命令 / 确认拒绝；2 数据源错误；3 目标用户不存在

安全边界：
  - list / show 严格只读；disable / enable / revoke-sessions / delete / reset-password 默认 dry-run，仅 --apply + --confirm 写入。
  - 不读取 / 输出密码哈希、会话 token、验证值、任务或邮件正文；新密码仅从标准输入读取且不写入日志。
  - delete 默认软删除（禁用并撤销会话，保留用户与任务 / 附件数据，可经 enable 恢复）；--anonymize 需在软删除后执行并保留任务 / 附件；--purge 物理清理不可逆，必须先软删除再显式 --apply + --confirm + --backup。
  - 物理清理会删除该用户自有列表 / 任务 / 附件索引与文件，并清理其他用户列表上的成员、邀请与指派引用；事务失败整体回滚，文件在事务提交后按明确路径删除。`

function readDotEnvValue(key: string, root = PROJECT_ROOT): string | undefined {
    const envPath = join(root, '.env')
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
        // .env 不可读时退回环境变量 / 默认路径。
    }
    return undefined
}

function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
    for (const value of values) {
        const trimmed = value?.trim()
        if (trimmed) {
            return trimmed
        }
    }
    return undefined
}

function normalizeDatabaseUrl(value: string | undefined): string {
    const raw = value?.trim()
    if (!raw) {
        return 'sqlite://./data/caomei-todo.sqlite'
    }
    if (raw === ':memory:') {
        return 'sqlite://:memory:'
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
    return isAbsolute(raw) ? raw : resolve(process.cwd(), raw)
}

/**
 * 文本输出清洗控制字符 / ANSI 转义，避免显示名或邮箱污染终端；JSON 输出由 JSON.stringify 转义。
 */
function sanitizeText(value: string): string {
    let result = ''
    for (const char of value) {
        const code = char.codePointAt(0) ?? 0
        const unsafe = code < 0x20 || (code >= 0x7f && code <= 0x9f)
        result += unsafe ? '?' : char
    }
    return result
}

function formatUserLine(user: UserInventoryRecord): string {
    return `${sanitizeText(user.id)} | ${sanitizeText(user.email)} | ${sanitizeText(user.name)} | ${user.disabled ? '已禁用' : '正常'} | 会话 ${user.sessions.active}/${user.sessions.total} | 创建 ${sanitizeText(user.createdAt)}`
}

function formatUserDetail(user: UserInventoryRecord): string {
    return [
        `ID：${sanitizeText(user.id)}`,
        `邮箱：${sanitizeText(user.email)}`,
        `显示名：${sanitizeText(user.name)}`,
        `邮箱已验证：${user.emailVerified ? '是' : '否'}`,
        `禁用状态：${user.disabled ? '已禁用' : '正常'}`,
        `会话：活跃 ${user.sessions.active} / 总计 ${user.sessions.total}`,
        `创建时间：${sanitizeText(user.createdAt)}`,
        `更新时间：${sanitizeText(user.updatedAt)}`,
    ].join('\n')
}

function formatMutationResult(result: UserMutationResult): string {
    const mode = result.applied ? 'apply' : 'dry-run（不写库）'
    const lines = [
        `[${mode}] ${ACTION_LABELS[result.action]}：${sanitizeText(result.target.id)}（${sanitizeText(result.target.email)}）`,
        `禁用状态：${result.before.disabled ? '已禁用' : '正常'} → ${result.after.disabled ? '已禁用' : '正常'}`,
        `会话：活跃 ${result.before.sessions.active} / 总计 ${result.before.sessions.total} → 活跃 ${result.after.sessions.active} / 总计 ${result.after.sessions.total}`,
    ]
    if (result.action === 'reset-password') {
        lines.push(result.applied ? '密码：已重置（新密码不会显示）' : '密码：将重置（--apply 时通过 --password-stdin 读取）')
    }
    if (result.action === 'delete') {
        lines.push('数据保留：软删除只禁用账号并撤销会话，不删除用户 / 任务 / 附件数据（可经 enable 恢复）')
    }
    if (result.applied) {
        if (result.credentialAccount) {
            lines.push(`凭据账户：${result.credentialAccount === 'created' ? '新建' : '更新'}`)
        }
        lines.push(`已撤销会话：${result.sessionsRevoked} 个`)
    } else if (result.sessionsToRevoke > 0) {
        lines.push(`将撤销会话：${result.sessionsToRevoke} 个`)
    }
    lines.push(`是否发生变化：${result.changed ? '是' : '否'}`)
    if (!result.applied) {
        lines.push('确认方式：--apply --confirm <用户 ID 或邮箱>')
    } else if (result.confirmedBy) {
        lines.push(`确认方式：${result.confirmedBy === 'id' ? '用户 ID' : '邮箱'}`)
    }
    return lines.join('\n')
}

function errorMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error)
    return message.length > 300 ? `${message.slice(0, 297)}...` : message
}

function formatCleanupResult(result: UserAnonymizationResult | UserPurgeResult): string {
    const mode = result.applied ? 'apply' : 'dry-run（不写库）'
    const label = result.action === 'anonymize' ? '匿名化用户' : '物理清理用户'
    const lines = [
        `[${mode}] ${label}：${sanitizeText(result.target.id)}（${sanitizeText(result.target.email)}）`,
        `禁用状态：${result.before.disabled ? '已禁用' : '正常'}（目标须先软删除）`,
    ]
    if (result.action === 'anonymize') {
        lines.push(`匿名化邮箱：${sanitizeText(result.anonymizedEmail)}`)
        lines.push(`删除：会话 ${result.counts.sessions}；凭据账户 ${result.counts.accounts}；验证记录 ${result.counts.verifications}`)
        lines.push(`删除：通知通道 ${result.counts.channels}；推送订阅 ${result.counts.pushSubscriptions}；测试日志 ${result.counts.reminderTestLogs}`)
        lines.push('数据保留：任务 / 列表 / 附件保持不动；仅移除账号身份与可登录凭据')
    } else {
        const c = result.counts
        lines.push(`自有数据删除：列表 ${c.lists}；分组 ${c.listGroups}；任务 ${c.tasks}；步骤 ${c.taskSteps}；标签 ${c.tags}；附件 ${c.attachments}；提醒 ${c.reminders}；agent ${c.agents}`)
        lines.push(`账号数据删除：会话 ${c.sessions}；凭据账户 ${c.accounts}；验证记录 ${c.verifications}；通知通道 ${c.channels}；推送订阅 ${c.pushSubscriptions}；偏好 ${c.preferences}；客户端操作 ${c.clientOps}`)
        lines.push(`关联清理：成员 ${c.listMembers}；邀请删除 ${c.listInvitesDeleted} / 解除使用 ${c.listInvitesUsedByCleared}；共享通知 ${c.shareNotifications}；他人任务指派清理 ${c.clearedTaskAssignees}`)
        lines.push(`其他：AI 运行 ${c.aiRuns}；任务指派 ${c.taskAssignments}；产出物 ${c.taskArtifacts}；MCP 请求 ${c.mcpRequests}；变更日志删除 ${c.changeLogsDeleted} / 脱敏 ${c.changeLogsScrubbed}；用户行 ${c.users}`)
    }
    lines.push(`文件：计划 ${result.files.planned}，删除 ${result.files.deleted}，缺失 ${result.files.missing}，失败 ${result.files.failed}，跳过 ${result.files.skipped}`)
    lines.push(`是否发生变化：${result.changed ? '是' : '否'}`)
    if (!result.applied) {
        lines.push('确认方式：--apply --confirm <用户 ID 或邮箱> --backup <path>')
    } else if (result.confirmedBy) {
        lines.push(`确认方式：${result.confirmedBy === 'id' ? '用户 ID' : '邮箱'}`)
    }
    return lines.join('\n')
}

function outputMutation(result: UserMutationResult, json: boolean, io: UserMaintenanceCliIo): void {
    if (json) {
        io.log(JSON.stringify({ mutation: result }, null, 2))
    } else {
        io.log(formatMutationResult(result))
    }
}

function outputCleanup(result: UserAnonymizationResult | UserPurgeResult, json: boolean, io: UserMaintenanceCliIo): void {
    if (json) {
        io.log(JSON.stringify({ cleanup: result }, null, 2))
    } else {
        io.log(formatCleanupResult(result))
    }
}

function validateCleanupBackupTarget(sourcePath: string, raw: string): string {
    const source = resolve(sourcePath)
    const target = resolve(raw)
    if (source === target) {
        throw new Error('备份目标不能等于源数据库')
    }
    if (/-wal$|-shm$|-journal$/.test(target)) {
        throw new Error('备份目标不能是 SQLite WAL / SHM / journal 文件')
    }
    const existing = [
        target, `${target}.manifest.json`, `${target}.attachments`, `${target}.backgrounds`,
        `${target}.avatars`, `${target}.artifacts`,
    ].filter((path) => existsSync(path))
    if (existing.length > 0) {
        throw new Error(`备份目标已存在：${target}`)
    }
    return target
}

async function readPasswordFromStdin(readStdin?: () => Promise<string>): Promise<string> {
    let text = ''
    if (readStdin) {
        text = await readStdin()
    } else {
        const chunks: Buffer[] = []
        for await (const chunk of process.stdin) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
        }
        text = Buffer.concat(chunks).toString('utf8')
    }
    return text.split(/\r?\n/, 1)[0] ?? ''
}

/**
 * 维护者 CLI 入口；只读盘点与安全变更命令，返回稳定退出码，便于单测与脚本编排。
 */
export async function runUserMaintenanceCli(
    argv: string[],
    io: UserMaintenanceCliIo = console,
    env: NodeJS.ProcessEnv = process.env,
    options: UserMaintenanceCliOptions = {},
): Promise<number> {
    let values: {
        help?: boolean
        user?: string
        database?: string
        json?: boolean
        'dry-run'?: boolean
        apply?: boolean
        confirm?: string
        'password-stdin'?: boolean
        purge?: boolean
        anonymize?: boolean
        backup?: string
    }
    let positionals: string[]
    try {
        const parsed = parseArgs({
            args: argv,
            options: {
                help: { type: 'boolean', short: 'h' },
                user: { type: 'string' },
                database: { type: 'string' },
                json: { type: 'boolean' },
                'dry-run': { type: 'boolean' },
                apply: { type: 'boolean' },
                confirm: { type: 'string' },
                'password-stdin': { type: 'boolean' },
                purge: { type: 'boolean' },
                anonymize: { type: 'boolean' },
                backup: { type: 'string' },
            },
            allowPositionals: true,
        })
        values = parsed.values
        positionals = parsed.positionals
    } catch (error) {
        io.error(errorMessage(error))
        io.error(USAGE)
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (values.help) {
        io.log(USAGE)
        return USER_MAINTENANCE_EXIT_CODES.ok
    }
    if (positionals.length !== 1) {
        io.error(positionals.length === 0 ? `需要子命令：${SUPPORTED_COMMANDS.join(' / ')}` : '只支持一个子命令')
        io.error(USAGE)
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    const command = positionals[0]!
    const mutationAction = MUTATION_COMMANDS.get(command)
    if (!READ_ONLY_COMMANDS.has(command) && !mutationAction) {
        io.error(`只支持子命令：${SUPPORTED_COMMANDS.join(' / ')}`)
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (values.anonymize && values.purge) {
        io.error('--anonymize 与 --purge 不能同时使用')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    let cleanupAction: 'anonymize' | 'purge' | null = null
    if (values.anonymize) {
        cleanupAction = 'anonymize'
    } else if (values.purge) {
        cleanupAction = 'purge'
    }
    if (cleanupAction && command !== 'delete') {
        io.error('--purge / --anonymize 仅支持 delete')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (values.backup !== undefined && !cleanupAction) {
        io.error('--backup 仅用于 delete --purge / --anonymize')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (values.backup !== undefined && !values.backup.trim()) {
        io.error('--backup 不能为空')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (cleanupAction && values.apply && !values.backup?.trim()) {
        io.error('匿名化 / 物理清理 --apply 需要显式 --backup <path> 备份目标')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (values['password-stdin'] && mutationAction !== 'reset-password') {
        io.error('--password-stdin 仅支持 reset-password')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (mutationAction === 'reset-password' && values['password-stdin'] && !values.apply) {
        io.error('--password-stdin 仅用于 reset-password --apply')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (mutationAction === 'reset-password' && values.apply && !values['password-stdin']) {
        io.error('reset-password --apply 需要 --password-stdin 从标准输入读取新密码')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (READ_ONLY_COMMANDS.has(command) && (values.apply || values.confirm !== undefined)) {
        io.error('只读盘点命令不支持 --apply / --confirm；请使用 disable / enable / revoke-sessions 等变更命令')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (values.database !== undefined && !values.database.trim()) {
        io.error('--database 不能为空')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (command === 'list' && values.user !== undefined) {
        io.error('list 不接受 --user；请使用 show --user <用户 ID 或邮箱>')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (command === 'show' && (!values.user || !values.user.trim())) {
        io.error('show 需要 --user <用户 ID 或邮箱>')
        return USER_MAINTENANCE_EXIT_CODES.usage
    }
    if (mutationAction && (!values.user || !values.user.trim())) {
        io.error(`${command} 需要 --user <用户 ID 或邮箱>`)
        return USER_MAINTENANCE_EXIT_CODES.usage
    }

    const now = options.now ?? new Date()
    let session: ReadonlyUserDatabase | null = null
    try {
        const databaseInput = values.database ?? env.DATABASE_URL ?? readDotEnvValue('DATABASE_URL')
        const sourcePath = resolveDatabaseFile(normalizeDatabaseUrl(databaseInput))

        if (mutationAction) {
            let user: UserInventoryRecord | null = null
            const readSession = openReadonlyUserDatabase(sourcePath)
            try {
                if (mutationAction === 'reset-password') {
                    assertUserPasswordResetSchema(readSession.reader)
                } else {
                    assertUserMutationSchema(readSession.reader)
                }
                if (cleanupAction) {
                    assertUserCleanupSchema(readSession.reader)
                }
                user = findUserInventory(readSession.reader, values.user!, { now })
            } finally {
                readSession.close()
            }
            if (!user) {
                io.error('未找到目标用户')
                return USER_MAINTENANCE_EXIT_CODES.notFound
            }
            if ((mutationAction === 'enable' || mutationAction === 'reset-password') && isAnonymizedAccount(user)) {
                io.error('已匿名化账号不可启用或重置密码；如需清理请使用 delete --purge')
                return USER_MAINTENANCE_EXIT_CODES.usage
            }
            if (cleanupAction && !user.disabled) {
                io.error('目标用户尚未禁用；请先执行 user:delete --apply --confirm <用户 ID 或邮箱> 软删除')
                return USER_MAINTENANCE_EXIT_CODES.usage
            }
            let confirmation: MutationConfirmation
            try {
                confirmation = resolveMutationConfirmation({
                    apply: values.apply,
                    dryRun: values['dry-run'],
                    confirm: values.confirm,
                    targetId: user.id,
                    targetEmail: user.email,
                })
            } catch (error) {
                io.error(errorMessage(error))
                return USER_MAINTENANCE_EXIT_CODES.usage
            }
            if (cleanupAction) {
                let backupPath = ''
                if (values.backup !== undefined) {
                    try {
                        backupPath = validateCleanupBackupTarget(sourcePath, values.backup)
                    } catch (error) {
                        io.error(errorMessage(error))
                        return USER_MAINTENANCE_EXIT_CODES.usage
                    }
                }
                const projectRoot = options.projectRoot ?? PROJECT_ROOT
                const attachmentsDir = resolve(
                    projectRoot,
                    firstNonEmpty(options.attachmentsDir, env.ATTACHMENTS_DIR, readDotEnvValue('ATTACHMENTS_DIR', projectRoot)) ?? './data/attachments',
                )
                const backgroundsDir = resolve(
                    projectRoot,
                    firstNonEmpty(options.backgroundsDir, env.LIST_BACKGROUNDS_DIR, readDotEnvValue('LIST_BACKGROUNDS_DIR', projectRoot)) ?? './data/list-backgrounds',
                )
                const configuredAvatars = firstNonEmpty(options.avatarsDir, env.AVATARS_DIR, readDotEnvValue('AVATARS_DIR', projectRoot))
                const avatarsDir = configuredAvatars ? resolve(projectRoot, configuredAvatars) : join(attachmentsDir, 'avatars')
                const artifactsDir = resolve(
                    projectRoot,
                    firstNonEmpty(options.artifactsDir, env.ARTIFACTS_DIR, readDotEnvValue('ARTIFACTS_DIR', projectRoot)) ?? './data/artifacts',
                )
                const cleanupOptions = { now, attachmentsDir, backgroundsDir, avatarsDir }
                if (confirmation.mode === 'dry-run') {
                    const planSession = openReadonlyUserDatabase(sourcePath)
                    try {
                        const plan = cleanupAction === 'anonymize'
                            ? planUserAnonymization(planSession.reader, user, cleanupOptions)
                            : planUserPurge(planSession.reader, user, cleanupOptions)
                        outputCleanup(plan, Boolean(values.json), io)
                    } finally {
                        planSession.close()
                    }
                    return USER_MAINTENANCE_EXIT_CODES.ok
                }
                try {
                    backupDatabase({
                        source: sourcePath,
                        target: backupPath,
                        root: options.backupRoot ?? projectRoot,
                        attachmentsDir,
                        backgroundsDir,
                        avatarsDir,
                        artifactsDir,
                        now,
                    })
                } catch (error) {
                    io.error(`备份失败：${errorMessage(error)}`)
                    return USER_MAINTENANCE_EXIT_CODES.dataSource
                }
                let result: UserAnonymizationResult | UserPurgeResult | null
                try {
                    result = cleanupAction === 'anonymize'
                        ? await applyUserAnonymization(sourcePath, user.id, { confirm: values.confirm!, ...cleanupOptions })
                        : await applyUserPurge(sourcePath, user.id, { confirm: values.confirm!, ...cleanupOptions })
                } catch (error) {
                    io.error(`用户维护失败（事务已回滚，备份保留：${backupPath}）：${errorMessage(error)}`)
                    return USER_MAINTENANCE_EXIT_CODES.dataSource
                }
                if (!result) {
                    io.error('未找到目标用户')
                    return USER_MAINTENANCE_EXIT_CODES.notFound
                }
                outputCleanup(result, Boolean(values.json), io)
                if (result.files.failed > 0 || result.files.skipped > 0) {
                    const parts: string[] = []
                    if (result.files.failed > 0) {
                        parts.push(`${result.files.failed} 个文件未能删除`)
                    }
                    if (result.files.skipped > 0) {
                        parts.push(`${result.files.skipped} 个文件路径无效或缺失记录而被跳过`)
                    }
                    io.error(`文件清理未完全成功（${parts.join('；')}），请按备份核对并手动清理`)
                    return USER_MAINTENANCE_EXIT_CODES.dataSource
                }
                return USER_MAINTENANCE_EXIT_CODES.ok
            }
            if (confirmation.mode === 'dry-run') {
                outputMutation(planUserMutation(user, mutationAction), Boolean(values.json), io)
                return USER_MAINTENANCE_EXIT_CODES.ok
            }
            if (mutationAction === 'reset-password') {
                let newPassword = ''
                try {
                    newPassword = await readPasswordFromStdin(options.readStdin)
                } catch (error) {
                    io.error(`无法读取新密码：${errorMessage(error)}`)
                    return USER_MAINTENANCE_EXIT_CODES.usage
                }
                if (!newPassword) {
                    io.error('标准输入未提供新密码')
                    return USER_MAINTENANCE_EXIT_CODES.usage
                }
                try {
                    validateNewPassword(newPassword)
                } catch (error) {
                    io.error(errorMessage(error))
                    return USER_MAINTENANCE_EXIT_CODES.usage
                }
                const result = await applyUserPasswordReset(sourcePath, user.id, newPassword, {
                    confirm: values.confirm!,
                    now,
                })
                if (!result) {
                    io.error('未找到目标用户')
                    return USER_MAINTENANCE_EXIT_CODES.notFound
                }
                outputMutation(result, Boolean(values.json), io)
                return USER_MAINTENANCE_EXIT_CODES.ok
            }
            const result = applyUserMutation(sourcePath, mutationAction, user.id, {
                confirm: values.confirm!,
                now,
            })
            if (!result) {
                io.error('未找到目标用户')
                return USER_MAINTENANCE_EXIT_CODES.notFound
            }
            outputMutation(result, Boolean(values.json), io)
            return USER_MAINTENANCE_EXIT_CODES.ok
        }

        session = openReadonlyUserDatabase(sourcePath)
        if (command === 'list') {
            const users = listUserInventory(session.reader, { now })
            if (values.json) {
                io.log(JSON.stringify({ users, total: users.length }, null, 2))
            } else {
                io.log(`用户总数：${users.length}`)
                for (const user of users) {
                    io.log(formatUserLine(user))
                }
            }
            return USER_MAINTENANCE_EXIT_CODES.ok
        }
        const user = findUserInventory(session.reader, values.user!, { now })
        if (!user) {
            io.error('未找到目标用户')
            return USER_MAINTENANCE_EXIT_CODES.notFound
        }
        if (values.json) {
            io.log(JSON.stringify({ user }, null, 2))
        } else {
            io.log(formatUserDetail(user))
        }
        return USER_MAINTENANCE_EXIT_CODES.ok
    } catch (error) {
        const prefix = mutationAction ? '用户维护失败' : '用户盘点失败'
        io.error(`${prefix}：${errorMessage(error)}`)
        return USER_MAINTENANCE_EXIT_CODES.dataSource
    } finally {
        session?.close()
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    runUserMaintenanceCli(process.argv.slice(2))
        .then((code) => {
            if (code !== 0) {
                process.exitCode = code
            }
        })
        .catch((error: unknown) => {
            console.error(errorMessage(error))
            process.exitCode = USER_MAINTENANCE_EXIT_CODES.dataSource
        })
}
