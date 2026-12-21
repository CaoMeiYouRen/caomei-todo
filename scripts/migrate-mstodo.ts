import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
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
import { fetchMicrosoftTodoRaw } from '../shared/migration/microsoft-todo-graph'

export interface MigrationCliIo {
    log(message: string): void
    error(message: string): void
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
  - access token 与设备码仅存在于当前进程内存，不写入文件、日志、数据库或 .env，不打印 token。
  - 本轮只生成规范化导入包、提醒映射、警告与幂等 import-map，不直接修改数据库。
  - 不执行运行时 delta / 双向同步；重复运行会复用 import-map 中的 ID 并报告 update/unchanged。`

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
export function writeRawBundle(directory: string, bundle: MicrosoftTodoRawBundle): void {
    const root = resolve(directory)
    mkdirSync(join(root, 'tasks'), { recursive: true })
    mkdirSync(join(root, 'checklists'), { recursive: true })
    const listMeta = bundle.lists.map((list) => {
        const meta = { ...list }
        delete meta.tasks
        return meta
    })
    writeFileSync(join(root, 'lists.json'), `${JSON.stringify(listMeta, null, 2)}\n`, 'utf8')
    for (const list of bundle.lists) {
        if (!list.id) {
            continue
        }
        const tasks = Array.isArray(list.tasks) ? list.tasks : []
        writeFileSync(join(root, 'tasks', `${safeSegment(list.id)}.json`), `${JSON.stringify(tasks, null, 2)}\n`, 'utf8')
        for (const task of tasks) {
            if (!task.id || !Array.isArray(task.checklistItems) || task.checklistItems.length === 0) {
                continue
            }
            writeFileSync(
                join(root, 'checklists', `${safeSegment(task.id)}.json`),
                `${JSON.stringify(task.checklistItems, null, 2)}\n`,
                'utf8',
            )
        }
    }
}

function writeJson(path: string, value: unknown): void {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function loadImportMap(path: string, account: string): MicrosoftTodoImportMap | undefined {
    if (!existsSync(path)) {
        return undefined
    }
    return normalizeImportMap(readJson(path), account)
}

export async function runMigrationCli(
    argv: string[],
    io: MigrationCliIo = console,
    env: NodeJS.ProcessEnv = process.env,
    options: {
        fetchImpl?: typeof fetch
        now?: Date
        sleep?: (ms: number) => Promise<void>
        authNow?: () => number
        authBaseUrl?: string
    } = {},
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
                accessToken = await acquireMicrosoftTodoAccessTokenByDeviceCode({
                    clientId,
                    tenant: values.tenant?.trim() || env.MSTODO_TENANT?.trim() || undefined,
                    fetchImpl: options.fetchImpl,
                    baseUrl: options.authBaseUrl,
                    sleep: options.sleep,
                    now: options.authNow,
                    onDeviceCode: (prompt) => {
                        io.log(`请在浏览器打开：${prompt.verificationUri}`)
                        io.log(`输入一次性设备码：${prompt.userCode}`)
                        io.log('等待浏览器授权完成（仅请求只读 Tasks.Read；access token 仅保留在当前进程内存）…')
                    },
                })
                io.log('设备码授权完成，开始只读拉取 Graph 数据…')
            }
            try {
                rawBundle = await fetchMicrosoftTodoRaw({
                    accessToken,
                    fetchImpl: options.fetchImpl,
                })
            } finally {
                accessToken = ''
            }
            rawBundle = { ...rawBundle, account: values.account?.trim() || rawBundle.account }
        }
        const existingMap = loadImportMap(importMapPath, account)
        const result = convertMicrosoftTodo(rawBundle, {
            existingMap,
            idFactory: () => uuidv7(now.getTime()),
            now,
            account,
            defaultTimeZone: env.TZ || 'UTC',
        })
        const summary = [
            `原始数据：清单 ${result.manifest.raw.lists} / 任务 ${result.manifest.raw.tasks} / 步骤 ${result.manifest.raw.steps} / 附件引用 ${result.manifest.raw.attachments}`,
            `规范化：清单 ${result.package.lists.length} / 任务 ${result.package.tasks.length} / 步骤 ${result.manifest.normalized.steps} / 标签 ${result.package.tags.length} / 提醒 ${result.reminders.length}`,
            `导入计划：清单 create ${result.plan.lists.create} / update ${result.plan.lists.update} / unchanged ${result.plan.lists.unchanged}；任务 create ${result.plan.tasks.create} / update ${result.plan.tasks.update} / unchanged ${result.plan.tasks.unchanged}；步骤 create ${result.plan.steps.create} / update ${result.plan.steps.update} / unchanged ${result.plan.steps.unchanged}；标签 create ${result.plan.tags.create} / unchanged ${result.plan.tags.unchanged}`,
            `警告：共 ${result.warnings.length} 条（warning ${result.manifest.warnings.warning} / info ${result.manifest.warnings.info}）`,
        ]
        if (dryRun) {
            for (const line of summary) {
                io.log(`[dry-run] ${line}`)
            }
            return 0
        }
        if (values['from-graph']) {
            writeRawBundle(join(outDir, 'raw'), rawBundle)
        }
        writeJson(importMapPath, result.importMap)
        writeJson(join(outDir, 'normalized', 'import.json'), result.package)
        writeJson(join(outDir, 'normalized', 'reminders.json'), result.reminders)
        writeJson(join(outDir, 'warnings.json'), result.warnings)
        writeJson(join(outDir, 'manifest.json'), result.manifest)
        for (const line of summary) {
            io.log(line)
        }
        io.log(`已写出：${outDir}（normalized/import.json、normalized/reminders.json、warnings.json、manifest.json、import-map.json）`)
        return 0
    } catch (error) {
        io.error(error instanceof Error ? error.message : String(error))
        return 1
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
