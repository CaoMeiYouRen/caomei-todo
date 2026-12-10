import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const SERVER_ENTRY = '.output/server/index.mjs'

export const INTEGRATION_PORT = 3220
export const INTEGRATION_BASE_URL = `http://127.0.0.1:${INTEGRATION_PORT}`

export interface IntegrationServer {
    baseUrl: string
    dataDir: string
    stop: () => Promise<void>
}

/**
 * 集成层环境：真实进程 + 磁盘 SQLite；注册保持生产默认（仅首用户开放）。
 */
export function integrationEnv(dataDir: string, port = INTEGRATION_PORT): NodeJS.ProcessEnv {
    return {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(port),
        APP_URL: `http://127.0.0.1:${port}`,
        DATABASE_URL: `sqlite://${join(dataDir, 'integration.sqlite')}`,
        SESSION_SECRET: 'integration-session-secret-0123456789abcdef',
        ENCRYPTION_KEY: 'integration-encryption-key-0123456789',
        CRON_SECRET: 'integration-cron-secret-0123456789',
        MCP_TOKEN_PEPPER: 'integration-token-pepper-0123456789abcdef',
        ALLOW_REGISTRATION: 'false',
        AUTH_RATE_LIMIT_MAX: '1000',
        AUTH_SIGNUP_RATE_LIMIT_MAX: '1000',
        LOG_LEVEL: 'warn',
        ARTIFACTS_DIR: join(dataDir, 'artifacts'),
        ATTACHMENTS_DIR: join(dataDir, 'attachments'),
    }
}

async function stopProcess(child: ChildProcess): Promise<void> {
    if (child.exitCode !== null || child.signalCode !== null) {
        return
    }
    await new Promise<void>((done) => {
        const timer = setTimeout(() => {
            child.kill('SIGKILL')
            done()
        }, 10_000)
        child.once('exit', () => {
            clearTimeout(timer)
            done()
        })
        child.kill('SIGTERM')
    })
}

async function waitForHealth(baseUrl: string, timeoutMs: number, child: ChildProcess, output: string[]): Promise<void> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
        if (child.exitCode !== null) {
            throw new Error(`集成层应用进程提前退出\n${output.join('')}`)
        }
        try {
            const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(5_000) })
            if (response.ok) {
                return
            }
        } catch {
            // 端口尚未监听，继续等待。
        }
        await new Promise((done) => setTimeout(done, 1_000))
    }
    throw new Error(`集成层应用 ${timeoutMs}ms 内未就绪\n${output.join('')}`)
}

/**
 * 启动已构建产物供集成层使用；缺少 `.output` 时给出可执行提示。
 */
export async function startIntegrationServer({ port = INTEGRATION_PORT, timeoutMs = 90_000 } = {}): Promise<IntegrationServer> {
    const entry = resolve(projectRoot, SERVER_ENTRY)
    if (!existsSync(entry)) {
        throw new Error(`缺少构建产物 ${SERVER_ENTRY}：先运行 pnpm build 再跑集成层`)
    }
    const dataDir = mkdtempSync(join(tmpdir(), 'caomei-todo-integration-'))
    const output: string[] = []
    const child = spawn(process.execPath, [entry], {
        cwd: projectRoot,
        env: integrationEnv(dataDir, port),
        stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout?.on('data', (chunk) => output.push(String(chunk)))
    child.stderr?.on('data', (chunk) => output.push(String(chunk)))
    const baseUrl = `http://127.0.0.1:${port}`
    try {
        await waitForHealth(baseUrl, timeoutMs, child, output)
    } catch (error) {
        await stopProcess(child)
        rmSync(dataDir, { recursive: true, force: true })
        throw error
    }
    return {
        baseUrl,
        dataDir,
        stop: async () => {
            await stopProcess(child)
            rmSync(dataDir, { recursive: true, force: true })
        },
    }
}

/**
 * 提取 Set-Cookie 中可回传的 `name=value` 片段。
 */
export function readCookies(response: Response): string {
    return response.headers.getSetCookie()
        .map((cookie) => cookie.split(';', 1)[0]?.trim())
        .filter(Boolean)
        .join('; ')
}
