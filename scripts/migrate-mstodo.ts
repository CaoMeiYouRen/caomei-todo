import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { uuidv7 } from '../server/utils/id'
import {
    convertMicrosoftTodo,
    normalizeImportMap,
    type GraphChecklistItem,
    type GraphTodoList,
    type GraphTodoTask,
    type MicrosoftTodoImportMap,
    type MicrosoftTodoRawBundle,
} from '../shared/migration/microsoft-todo'
import { acquireMicrosoftTodoAccessTokenByDeviceCode } from '../shared/migration/microsoft-todo-auth'
import {
    fetchMicrosoftTodoRaw,
    GraphRequestError,
} from '../shared/migration/microsoft-todo-graph'
import {
    createProgressReporter,
    PROGRESS_STAGE_LABELS,
    type MigrationProgressSnapshot,
} from '../shared/migration/microsoft-todo-progress'

export interface MigrationCliIo {
    log(message: string): void
    error(message: string): void
    write?(chunk: string): void
    isTTY?: boolean
}

const USAGE = `Microsoft To Do 一次性只读迁入 CLI

用法：
  pnpm migrate:mstodo --raw <raw 目录或 JSON> --out <输出目录> [--dry-run] [--account <标签>]
  MSTODO_ACCESS_TOKEN=<token> pnpm migrate:mstodo --from-graph --out <输出目录> [--dry-run]
  MSTODO_CLIENT_ID=<client-id> pnpm migrate:mstodo --from-graph --out <输出目录> [--dry-run] [--tenant common]

选项：
  --raw <path>        使用已有 Graph 原始导出目录（lists.json + tasks/ + checklists/）或单个 JSON
  --from-graph        通过只读 Graph API 拉取原始数据（权限 Tasks.Read）
  --device-code       强制使用 OAuth 2.0 设备码登录；未设置 MSTODO_ACCESS_TOKEN 时自动启用
  --client-id <id>    Entra 应用 client_id；默认读取 MSTODO_CLIENT_ID（不写入文件 / 日志）
  --tenant <tenant>   common / consumers / organizations / 目录 GUID；默认 common 或 MSTODO_TENANT
  --out <dir>         输出目录，默认 migration/mstodo（已在 .gitignore）
  --dry-run           只打印导入计划与警告摘要，不写任何文件
  --account <label>   写入 manifest / import-map 的账号标签，默认 me
  --import-map <path> import-map 路径，默认 <out>/import-map.json
  -h, --help          显示本帮助

说明：
  - --from-graph 优先使用本机临时 MSTODO_ACCESS_TOKEN；未提供时可用 MSTODO_CLIENT_ID 走公共客户端设备码流程（无需 client secret，scope 仅 Tasks.Read）。
  - access token 与设备码仅存在于当前进程内存，不写入文件、日志、数据库或 .env，不打印 token；进程失败退出后 token 失效，重跑命令会重新设备码授权，无需清理本地 token。
  - 拉取阶段会输出进度（TTY 状态行 / 非 TTY 定时进度行，仅含阶段、计数与耗时，不含任务内容）；Graph 请求带单次超时与有界重试，仅对网络错误 / 超时 / 429 / 5xx 重试，401 / 403 等直接报错。
  - 所有输出先写入临时暂存文件，全部成功后原子替换；失败不会用不完整数据覆盖已有输出。不支持断点续传，重跑会从头拉取。
  - 本轮只生成规范化导入包、提醒映射、警告与幂等 import-map，不直接修改数据库。
  - 不执行运行时 delta / 双向同步；重复运行会复用 import-map 中的 ID 并报告 update/unchanged。`

export interface MigrationOutputPayload {
    fromGraph: boolean
    rawBundle: MicrosoftTodoRawBundle
    importMapPath: string
    importMap: MicrosoftTodoImportMap
    packageValue: unknown
    reminders: unknown
    warnings: unknown
    manifest: unknown
}

function readJson(path: string): unknown {
    try {
        return JSON.parse(readFileSync(path, 'utf8')) as unknown
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(`无法解析 JSON 文件 ${path}：${message}`)
    }
}

function unwrapCollection<T>(value: unknown, label: string): T[] {
    if (Array.isArray(value)) {
        return value as T[]
    }
    if (value && typeof value === 'object' && Array.isArray((value as { value?: unknown }).value)) {
        return (value as { value: T[] }).value
    }
    throw new Error(`${label} 需要是数组或 Graph 分页集合（value 数组）`)
}

function safeSegment(id: string): string {
    return encodeURIComponent(id)
}

/**
 * 读取 Graph 原始导出目录或单个原始 JSON；目录结构见 docs/guides/microsoft-todo-migration.md。
 */
export function readRawBundle(inputPath: string): MicrosoftTodoRawBundle {
    const absolute = resolve(inputPath)
    if (!existsSync(absolute)) {
        throw new Error(`原始导出不存在：${absolute}`)
    }
    const stat = statSync(absolute)
    if (stat.isFile()) {
        const parsed = readJson(absolute)
        if (Array.isArray(parsed)) {
            return { lists: parsed as GraphTodoList[] }
        }
        if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { lists?: unknown }).lists)) {
            const value = parsed as Partial<MicrosoftTodoRawBundle>
            return {
                account: value.account,
                exportedAt: value.exportedAt,
                lists: value.lists ?? [],
            }
        }
        throw new Error('原始 JSON 需要是 lists 数组或 { lists: [...] }')
    }
    const listsPath = join(absolute, 'lists.json')
    if (!existsSync(listsPath)) {
        throw new Error(`原始导出目录缺少 lists.json：${absolute}`)
    }
    const listValues = unwrapCollection<GraphTodoList>(readJson(listsPath), 'raw/lists.json')
    const lists: GraphTodoList[] = listValues.map((rawList) => {
        if (!rawList || typeof rawList !== 'object') {
            return rawList
        }
        const list = { ...rawList }
        let tasks: GraphTodoTask[] = Array.isArray(list.tasks) ? [...list.tasks] : []
        if (list.id) {
            const tasksPath = join(absolute, 'tasks', `${safeSegment(list.id)}.json`)
            if (existsSync(tasksPath)) {
                tasks = unwrapCollection<GraphTodoTask>(readJson(tasksPath), `raw/tasks/${list.id}.json`)
            }
        }
        tasks = tasks.map((task) => {
            if (!task || typeof task !== 'object' || typeof task.id !== 'string' || !task.id) {
                return task
            }
            const taskId = task.id
            const nextTask = { ...task, id: taskId }
            if (!Array.isArray(nextTask.checklistItems)) {
                const checklistPath = join(absolute, 'checklists', `${safeSegment(taskId)}.json`)
                if (existsSync(checklistPath)) {
                    nextTask.checklistItems = unwrapCollection<GraphChecklistItem>(readJson(checklistPath), `raw/checklists/${taskId}.json`)
                }
            }
            return nextTask
        })
        list.tasks = tasks
        return list
    })
    return {
        account: 'me',
        exportedAt: new Date().toISOString(),
        lists,
    }
}

/** 把原始导出写成可复跑的目录布局（与 readRawBundle 对称）。 */
export function writeRawBundle(
    directory: string,
    bundle: MicrosoftTodoRawBundle,
    writeFileImpl: typeof writeFileSync = writeFileSync,
): void {
    const root = resolve(directory)
    mkdirSync(join(root, 'tasks'), { recursive: true })
    mkdirSync(join(root, 'checklists'), { recursive: true })
    const listMeta = bundle.lists.map((list) => {
        const meta = { ...list }
        delete meta.tasks
        return meta
    })
    writeFileImpl(join(root, 'lists.json'), `${JSON.stringify(listMeta, null, 2)}\n`, 'utf8')
    for (const list of bundle.lists) {
        if (!list.id) {
            continue
        }
        const tasks = Array.isArray(list.tasks) ? list.tasks : []
        writeFileImpl(join(root, 'tasks', `${safeSegment(list.id)}.json`), `${JSON.stringify(tasks, null, 2)}\n`, 'utf8')
        for (const task of tasks) {
            if (!task.id || !Array.isArray(task.checklistItems) || task.checklistItems.length === 0) {
                continue
            }
            writeFileImpl(
                join(root, 'checklists', `${safeSegment(task.id)}.json`),
                `${JSON.stringify(task.checklistItems, null, 2)}\n`,
                'utf8',
            )
        }
    }
}

function writeJson(path: string, value: unknown, writeFileImpl: typeof writeFileSync = writeFileSync): void {
    mkdirSync(dirname(path), { recursive: true })
    writeFileImpl(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function loadImportMap(path: string, account: string): MicrosoftTodoImportMap | undefined {
    if (!existsSync(path)) {
        return undefined
    }
    return normalizeImportMap(readJson(path), account)
}

function isInsideDirectory(parentDir: string, candidatePath: string): boolean {
    const rel = relative(parentDir, candidatePath)
    return Boolean(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

function assertImportMapPathSafe(targetDir: string, importMapPath: string): void {
    if (!isInsideDirectory(targetDir, importMapPath)) {
        return
    }
    const rel = relative(targetDir, importMapPath).split(sep).join('/')
    const reserved = ['raw', 'normalized', 'warnings.json', 'manifest.json']
    if (reserved.some((item) => rel === item || rel.startsWith(`${item}/`))) {
        throw new Error(`--import-map 路径不能与受管输出重名或位于其目录内：${rel}`)
    }
}

/**
 * 原子写出迁移输出：先全部写入同级暂存目录，全部成功后再按条目替换目标；
 * 任一步失败会回滚已替换条目并保留旧输出，不会留下半成品。
 */
export function writeMigrationOutputs(
    outDir: string,
    payload: MigrationOutputPayload,
    options: { writeFileImpl?: typeof writeFileSync, renameImpl?: typeof renameSync } = {},
): void {
    const writeFileImpl = options.writeFileImpl ?? writeFileSync
    const renameImpl = options.renameImpl ?? renameSync
    const targetDir = resolve(outDir)
    const parentDir = dirname(targetDir)
    const baseName = basename(targetDir)
    const nonce = `${process.pid}-${Date.now()}`
    const stagingDir = join(parentDir, `.${baseName}.staging-${nonce}`)
    const backupDir = join(parentDir, `.${baseName}.backup-${nonce}`)
    const importMapPath = resolve(payload.importMapPath)
    assertImportMapPathSafe(targetDir, importMapPath)
    const importMapInside = isInsideDirectory(targetDir, importMapPath)
    const importMapRelative = importMapInside ? relative(targetDir, importMapPath) : undefined
    const externalImportTemp = importMapRelative ? undefined : `${importMapPath}.tmp-${nonce}`
    const entries: string[] = []
    let preserveBackup = false

    try {
        mkdirSync(stagingDir, { recursive: true })
        if (payload.fromGraph) {
            writeRawBundle(join(stagingDir, 'raw'), payload.rawBundle, writeFileImpl)
            entries.push('raw')
        }
        writeJson(join(stagingDir, 'normalized', 'import.json'), payload.packageValue, writeFileImpl)
        writeJson(join(stagingDir, 'normalized', 'reminders.json'), payload.reminders, writeFileImpl)
        writeJson(join(stagingDir, 'warnings.json'), payload.warnings, writeFileImpl)
        writeJson(join(stagingDir, 'manifest.json'), payload.manifest, writeFileImpl)
        entries.push('normalized', 'warnings.json', 'manifest.json')
        if (importMapRelative) {
            writeJson(join(stagingDir, importMapRelative), payload.importMap, writeFileImpl)
            entries.push(importMapRelative)
        } else if (externalImportTemp) {
            writeJson(externalImportTemp, payload.importMap, writeFileImpl)
        }

        const committed: Array<{ relativePath: string, backupPath: string, hadExisting: boolean, placedNew: boolean }> = []
        try {
            mkdirSync(targetDir, { recursive: true })
            for (const relativePath of entries) {
                const stagedPath = join(stagingDir, relativePath)
                const targetPath = join(targetDir, relativePath)
                const backupPath = join(backupDir, relativePath)
                let hadExisting = false
                try {
                    lstatSync(targetPath)
                    hadExisting = true
                } catch {
                    hadExisting = false
                }
                if (hadExisting) {
                    mkdirSync(dirname(backupPath), { recursive: true })
                    renameImpl(targetPath, backupPath)
                }
                const entry = { relativePath, backupPath, hadExisting, placedNew: false }
                committed.push(entry)
                mkdirSync(dirname(targetPath), { recursive: true })
                renameImpl(stagedPath, targetPath)
                entry.placedNew = true
            }
            if (externalImportTemp) {
                mkdirSync(dirname(importMapPath), { recursive: true })
                renameImpl(externalImportTemp, importMapPath)
            }
        } catch (error) {
            const restoreErrors: string[] = []
            for (const entry of committed.reverse()) {
                const targetPath = join(targetDir, entry.relativePath)
                if (entry.placedNew) {
                    try {
                        rmSync(targetPath, { recursive: true, force: true })
                    } catch (removeError) {
                        restoreErrors.push(`${entry.relativePath} 清理新输出失败：${removeError instanceof Error ? removeError.message : String(removeError)}`)
                    }
                }
                if (entry.hadExisting) {
                    try {
                        mkdirSync(dirname(targetPath), { recursive: true })
                        renameImpl(entry.backupPath, targetPath)
                    } catch (restoreError) {
                        restoreErrors.push(`${entry.relativePath} 恢复旧输出失败：${restoreError instanceof Error ? restoreError.message : String(restoreError)}`)
                    }
                }
            }
            if (restoreErrors.length > 0) {
                preserveBackup = true
                const original = error instanceof Error ? error.message : String(error)
                throw new Error(`写入失败且回滚不完整：${original}；旧输出备份保留在 ${backupDir}（${restoreErrors.join('；')}）`)
            }
            throw error
        }
    } finally {
        rmSync(stagingDir, { recursive: true, force: true })
        if (!preserveBackup) {
            rmSync(backupDir, { recursive: true, force: true })
        }
        if (externalImportTemp) {
            rmSync(externalImportTemp, { recursive: true, force: true })
        }
    }
}

function summarizeRawCounts(bundle: MicrosoftTodoRawBundle) {
    let tasks = 0
    let steps = 0
    let attachments = 0
    for (const list of bundle.lists) {
        for (const task of list.tasks ?? []) {
            tasks += 1
            steps += task.checklistItems?.length ?? 0
            attachments += task.attachments?.length ?? 0
        }
    }
    return { lists: bundle.lists.length, tasks, steps, attachments }
}

function graphErrorTypeLabel(error: GraphRequestError): string {
    if (error.kind === 'auth') {
        return error.status === 403 ? '权限不足（HTTP 403）' : '鉴权失败（HTTP 401）'
    }
    if (error.kind === 'timeout') {
        return '请求超时'
    }
    if (error.kind === 'network') {
        return '网络错误'
    }
    if (error.kind === 'http') {
        return `HTTP 错误（HTTP ${error.status ?? '未知'}）`
    }
    if (error.kind === 'same-origin') {
        return '异地地址被拒绝'
    }
    return '响应解析错误'
}

function graphFailureHint(error: GraphRequestError): string {
    if (error.kind === 'auth') {
        if (error.status === 403) {
            return '请确认 Entra 应用已授予 delegated Tasks.Read 权限；重新运行命令会重新走设备码授权（access token 不落盘，无需清理本地 token）。'
        }
        return 'access token 仅存在当前进程内存且可能已过期；请重新运行命令完成设备码授权（无需清理本地 token）。'
    }
    if (error.kind === 'timeout' || error.kind === 'network' || (error.kind === 'http' && error.retryable)) {
        const retryText = error.attempts > 0 ? `已在当前进程自动重试 ${error.attempts} 次仍失败` : '这是暂时性错误且未自动重试'
        return `${retryText}；请检查网络或稍后重新运行命令（重跑会重新设备码授权，access token 不落盘、无需清理）。`
    }
    return '请检查错误信息后重新运行命令（重跑会重新设备码授权，access token 不落盘、无需清理本地 token）。'
}

function printFailure(io: MigrationCliIo, error: unknown, snapshot: MigrationProgressSnapshot): void {
    let stageLabel = '初始化'
    if (snapshot.stage) {
        stageLabel = PROGRESS_STAGE_LABELS[snapshot.stage]
    } else if (error instanceof GraphRequestError) {
        stageLabel = PROGRESS_STAGE_LABELS[error.stage]
    }
    io.error('迁移失败：')
    if (error instanceof GraphRequestError) {
        let retryable = '否'
        if (error.retryable) {
            retryable = error.attempts > 0 ? `是（已自动重试 ${error.attempts}/${error.maxAttempts} 次）` : '是（未自动重试）'
        }
        io.error(`- 阶段：${stageLabel}`)
        io.error(`- 错误类型：${graphErrorTypeLabel(error)}；可重试：${retryable}`)
        io.error(`- 错误信息：${error.message}`)
        io.error(`- 已获取进度：${snapshot.line}`)
        io.error(`- 下一步：${graphFailureHint(error)}`)
    } else {
        const message = error instanceof Error ? error.message : String(error)
        io.error(`- 阶段：${stageLabel}`)
        io.error('- 错误类型：本地处理错误；可重试：否')
        io.error(`- 错误信息：${message}`)
        io.error(`- 已获取进度：${snapshot.line}`)
        io.error('- 下一步：请检查错误信息后重新运行命令；若为授权失败，重跑会重新设备码授权（access token 不落盘、无需清理本地 token）。')
    }
    io.error('- 输出保护：本次未提交不完整数据，已有输出目录保持不变；本工具不支持断点续传，重跑会从头拉取。')
}

export interface MigrationCliOptions {
    fetchImpl?: typeof fetch
    now?: Date
    sleep?: (ms: number) => Promise<void>
    authNow?: () => number
    authBaseUrl?: string
    graphBaseUrl?: string
    graphSleep?: (ms: number) => Promise<void>
    graphRequestTimeoutMs?: number
    graphMaxRetries?: number
    graphRetryDelayMs?: number
    graphMaxRetryDelayMs?: number
    progressNow?: () => number
    progressRenderIntervalMs?: number
    progressLogIntervalMs?: number
    progressTickMs?: number
    isTTY?: boolean
    write?: (chunk: string) => void
    writeFileImpl?: typeof writeFileSync
}

export async function runMigrationCli(
    argv: string[],
    io: MigrationCliIo = console,
    env: NodeJS.ProcessEnv = process.env,
    options: MigrationCliOptions = {},
): Promise<number> {
    let values: {
        help?: boolean
        raw?: string
        'from-graph'?: boolean
        'device-code'?: boolean
        'client-id'?: string
        tenant?: string
        out?: string
        'dry-run'?: boolean
        account?: string
        'import-map'?: string
    }
    try {
        const parsed = parseArgs({
            args: argv,
            options: {
                help: { type: 'boolean', short: 'h' },
                raw: { type: 'string' },
                'from-graph': { type: 'boolean' },
                'device-code': { type: 'boolean' },
                'client-id': { type: 'string' },
                tenant: { type: 'string' },
                out: { type: 'string' },
                'dry-run': { type: 'boolean' },
                account: { type: 'string' },
                'import-map': { type: 'string' },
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
    if (values.raw && values['from-graph']) {
        io.error('--raw 与 --from-graph 不能同时使用')
        return 1
    }
    if (!values.raw && !values['from-graph']) {
        io.error('需要指定 --raw <path> 或 --from-graph')
        io.error(USAGE)
        return 1
    }

    const outDir = resolve(values.out ?? 'migration/mstodo')
    const importMapPath = resolve(values['import-map'] ?? join(outDir, 'import-map.json'))
    const account = values.account?.trim() || 'me'
    const dryRun = Boolean(values['dry-run'])
    const now = options.now ?? new Date()
    const isTTY = options.isTTY ?? io.isTTY ?? (io === console && Boolean(process.stdout.isTTY))
    const writeChunk = options.write ?? io.write ?? ((chunk: string) => {
        if (isTTY) {
            process.stdout.write(chunk)
            return
        }
        if (chunk.endsWith('\n')) {
            io.log(chunk.slice(0, -1))
        } else {
            io.log(chunk)
        }
    })
    const reporter = createProgressReporter({
        isTTY,
        write: writeChunk,
        now: options.progressNow,
        renderIntervalMs: options.progressRenderIntervalMs,
        logIntervalMs: options.progressLogIntervalMs,
    })
    const ticker = setInterval(() => reporter.tick(), Math.max(50, options.progressTickMs ?? 1000))
    ticker.unref?.()
    try {
        let rawBundle: MicrosoftTodoRawBundle
        if (values.raw) {
            rawBundle = readRawBundle(values.raw)
        } else {
            let accessToken = env.MSTODO_ACCESS_TOKEN?.trim() ?? ''
            const useDeviceCode = Boolean(values['device-code']) || !accessToken
            if (useDeviceCode) {
                const clientId = values['client-id']?.trim() || env.MSTODO_CLIENT_ID?.trim() || ''
                if (!clientId) {
                    io.error('--from-graph 需要 MSTODO_ACCESS_TOKEN，或提供 MSTODO_CLIENT_ID/--client-id 使用只读 Tasks.Read 设备码登录')
                    return 1
                }
                reporter.update({ stage: 'auth', force: true })
                accessToken = await acquireMicrosoftTodoAccessTokenByDeviceCode({
                    clientId,
                    tenant: values.tenant?.trim() || env.MSTODO_TENANT?.trim() || undefined,
                    fetchImpl: options.fetchImpl,
                    baseUrl: options.authBaseUrl,
                    sleep: options.sleep,
                    now: options.authNow,
                    onDeviceCode: (prompt) => {
                        reporter.breakLine()
                        io.log(`请在浏览器打开：${prompt.verificationUri}`)
                        io.log(`输入一次性设备码：${prompt.userCode}`)
                        io.log('等待浏览器授权完成（仅请求只读 Tasks.Read；access token 仅保留在当前进程内存）…')
                    },
                })
                reporter.breakLine()
                io.log('设备码授权完成，开始只读拉取 Graph 数据…')
            }
            try {
                rawBundle = await fetchMicrosoftTodoRaw({
                    accessToken,
                    fetchImpl: options.fetchImpl,
                    baseUrl: options.graphBaseUrl,
                    sleep: options.graphSleep ?? options.sleep,
                    maxRetries: options.graphMaxRetries,
                    retryDelayMs: options.graphRetryDelayMs,
                    maxRetryDelayMs: options.graphMaxRetryDelayMs,
                    requestTimeoutMs: options.graphRequestTimeoutMs,
                    onProgress: (update) => reporter.update(update),
                })
            } finally {
                accessToken = ''
            }
            rawBundle = { ...rawBundle, account: values.account?.trim() || rawBundle.account }
        }
        const rawCounts = summarizeRawCounts(rawBundle)
        reporter.update({
            stage: 'normalize',
            counts: {
                lists: rawCounts.lists,
                tasks: rawCounts.tasks,
                steps: rawCounts.steps,
                attachments: rawCounts.attachments,
            },
            force: true,
        })
        const existingMap = loadImportMap(importMapPath, account)
        const result = convertMicrosoftTodo(rawBundle, {
            existingMap,
            idFactory: () => uuidv7(now.getTime()),
            now,
            account,
            defaultTimeZone: env.TZ || 'UTC',
        })
        const normalizedCounts = {
            lists: result.package.lists.length,
            tasks: result.package.tasks.length,
            steps: result.manifest.normalized.steps,
            attachments: rawCounts.attachments,
        }
        reporter.update({ stage: 'normalize', counts: normalizedCounts, force: true })
        const summary = [
            `原始数据：清单 ${result.manifest.raw.lists} / 任务 ${result.manifest.raw.tasks} / 步骤 ${result.manifest.raw.steps} / 附件引用 ${result.manifest.raw.attachments}`,
            `规范化：清单 ${result.package.lists.length} / 任务 ${result.package.tasks.length} / 步骤 ${result.manifest.normalized.steps} / 标签 ${result.package.tags.length} / 提醒 ${result.reminders.length}`,
            `导入计划：清单 create ${result.plan.lists.create} / update ${result.plan.lists.update} / unchanged ${result.plan.lists.unchanged}；任务 create ${result.plan.tasks.create} / update ${result.plan.tasks.update} / unchanged ${result.plan.tasks.unchanged}；步骤 create ${result.plan.steps.create} / update ${result.plan.steps.update} / unchanged ${result.plan.steps.unchanged}；标签 create ${result.plan.tags.create} / unchanged ${result.plan.tags.unchanged}`,
            `警告：共 ${result.warnings.length} 条（warning ${result.manifest.warnings.warning} / info ${result.manifest.warnings.info}）`,
        ]
        if (dryRun) {
            reporter.finish()
            for (const line of summary) {
                io.log(`[dry-run] ${line}`)
            }
            return 0
        }
        reporter.update({ stage: 'write', counts: normalizedCounts, force: true })
        writeMigrationOutputs(outDir, {
            fromGraph: Boolean(values['from-graph']),
            rawBundle,
            importMapPath,
            importMap: result.importMap,
            packageValue: result.package,
            reminders: result.reminders,
            warnings: result.warnings,
            manifest: result.manifest,
        }, { writeFileImpl: options.writeFileImpl })
        reporter.update({ stage: 'write', counts: normalizedCounts, force: true })
        reporter.finish()
        for (const line of summary) {
            io.log(line)
        }
        io.log(`已写出：${outDir}（normalized/import.json、normalized/reminders.json、warnings.json、manifest.json、import-map.json）`)
        return 0
    } catch (error) {
        reporter.finish()
        printFailure(io, error, reporter.snapshot())
        return 1
    } finally {
        clearInterval(ticker)
        reporter.finish()
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    runMigrationCli(process.argv.slice(2))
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
