import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import {
    USER_MAINTENANCE_EXIT_CODES,
    applyUserMutation,
    applyUserPasswordReset,
    assertUserMutationSchema,
    assertUserPasswordResetSchema,
    findUserInventory,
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
  pnpm user:reset-password --user <用户 ID 或邮箱> [--dry-run] [--password-stdin --apply --confirm <用户 ID 或邮箱>] [--database <path>] [--json]
  pnpm exec tsx scripts/user-maintenance.ts <${SUPPORTED_COMMANDS.join('|')}> [选项]

选项：
  --user <id|email>     目标用户的 ID 或邮箱（show / 变更命令必填）
  --database <path>     SQLite 文件或 sqlite:// URL；默认 DATABASE_URL / .env / sqlite://./data/caomei-todo.sqlite
  --json                输出 JSON（仅白名单元数据与变更计数）
  --dry-run             显式声明只读预览（变更命令默认 dry-run，不写库）
  --apply               变更操作显式写入；必须同时提供匹配目标的 --confirm
  --confirm <值>        变更操作二次确认（必须匹配目标用户 ID 或邮箱）；未提供 --apply 时拒绝
  --password-stdin      仅 reset-password --apply：从标准输入读取新密码（不通过命令行参数）
  --purge / --anonymize 未授权预留：本轮拒绝；物理清理 / 匿名化需单独授权、先备份并明确保留策略
  -h, --help            显示本帮助

退出码：
  0 成功；1 参数 / 命令 / 确认拒绝；2 数据源错误；3 目标用户不存在

安全边界：
  - list / show 严格只读；disable / enable / revoke-sessions / delete / reset-password 默认 dry-run，仅 --apply + --confirm 写入。
  - 不读取 / 输出密码哈希、会话 token、验证值、任务或邮件正文；新密码仅从标准输入读取且不写入日志。
  - 不修改任务 / 附件数据；delete 为软删除（禁用并撤销会话，保留用户与任务 / 附件数据，可经 enable 恢复）；不物理删除用户 / 任务 / 附件。`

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
        // .env 不可读时退回环境变量 / 默认路径。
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

function outputMutation(result: UserMutationResult, json: boolean, io: UserMaintenanceCliIo): void {
    if (json) {
        io.log(JSON.stringify({ mutation: result }, null, 2))
    } else {
        io.log(formatMutationResult(result))
    }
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
    if (values.purge || values.anonymize) {
        io.error('物理清理 / 匿名化未授权：本轮不实现，需先备份并取得单独授权与明确保留策略')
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
                user = findUserInventory(readSession.reader, values.user!, { now })
            } finally {
                readSession.close()
            }
            if (!user) {
                io.error('未找到目标用户')
                return USER_MAINTENANCE_EXIT_CODES.notFound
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
