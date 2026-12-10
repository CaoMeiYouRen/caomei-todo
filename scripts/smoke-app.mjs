#!/usr/bin/env node

/**
 * 应用冒烟：启动已构建的 Nuxt 产物（`.output`），校验健康检查、登录页、
 * SQLite 落盘与重启后仍可用。
 *
 * 用法：pnpm build && node scripts/smoke-app.mjs [--port 3210] [--timeout 90000]
 *
 * 与 `tests/integration` 的区别：这里只做「能不能起来、能不能服务」的最小断言，
 * 不校验业务语义；业务语义在集成层覆盖。
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SERVER_ENTRY = '.output/server/index.mjs'
const DEFAULT_PORT = 3210
const DEFAULT_TIMEOUT_MS = 90_000
const LOG_LIMIT = 60

/**
 * 解析命令行参数；未知参数直接报错，避免静默忽略拼写错误。
 */
export function parseSmokeArgs(argv) {
    const options = { port: DEFAULT_PORT, timeoutMs: DEFAULT_TIMEOUT_MS }
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index]
        if (arg === '--port') {
            const value = Number(argv[index + 1])
            if (!Number.isInteger(value) || value < 1 || value > 65535) {
                throw new Error(`--port 需要 1-65535 的整数，收到 ${String(argv[index + 1])}`)
            }
            options.port = value
            index += 1
            continue
        }
        if (arg === '--timeout') {
            const value = Number(argv[index + 1])
            if (!Number.isFinite(value) || value <= 0) {
                throw new Error(`--timeout 需要正数毫秒，收到 ${String(argv[index + 1])}`)
            }
            options.timeoutMs = value
            index += 1
            continue
        }
        throw new Error(`未知参数：${arg}`)
    }
    return options
}

/**
 * 构造冒烟用环境变量：独立数据目录、固定密钥、关闭注册。
 */
export function createSmokeEnv({ dataDir, port, baseEnv = process.env }) {
    return {
        ...baseEnv,
        NODE_ENV: 'production',
        PORT: String(port),
        APP_URL: `http://127.0.0.1:${port}`,
        DATABASE_URL: `sqlite://${join(dataDir, 'smoke.sqlite')}`,
        SESSION_SECRET: 'smoke-session-secret-0123456789abcdef',
        ENCRYPTION_KEY: 'smoke-encryption-key-0123456789',
        CRON_SECRET: 'smoke-cron-secret-0123456789',
        MCP_TOKEN_PEPPER: 'smoke-token-pepper-0123456789abcdef',
        ALLOW_REGISTRATION: 'false',
        AUTH_RATE_LIMIT_MAX: '1000',
        LOG_LEVEL: 'warn',
        ARTIFACTS_DIR: join(dataDir, 'artifacts'),
        ATTACHMENTS_DIR: join(dataDir, 'attachments'),
    }
}

/**
 * 只保留日志尾部，失败输出不至于淹没 CI。
 */
export function tailOutput(text, lines = LOG_LIMIT) {
    const all = String(text ?? '').split('\n').filter(Boolean)
    return all.slice(-lines).join('\n')
}

/**
 * 轮询健康检查，直到就绪、进程退出或超时。
 */
async function waitForHealth(baseUrl, { timeoutMs, isAlive }) {
    const deadline = Date.now() + timeoutMs
    let lastError = '尚未请求'
    while (Date.now() < deadline) {
        if (!isAlive()) {
            throw new Error('应用进程在健康检查就绪前退出')
        }
        try {
            const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(5_000) })
            if (response.ok) {
                return
            }
            lastError = `HTTP ${response.status}`
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error)
        }
        await new Promise((done) => setTimeout(done, 2_000))
    }
    throw new Error(`健康检查超时（${timeoutMs}ms），最后错误：${lastError}`)
}

async function stopProcess(child) {
    if (child.exitCode !== null || child.signalCode !== null) {
        return
    }
    await new Promise((done) => {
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

/**
 * 执行一次完整的冒烟：启动 → 健康检查 → 登录页 → 数据落盘 → 重启。
 */
export async function runSmoke({ rootDir = projectRoot, port = DEFAULT_PORT, timeoutMs = DEFAULT_TIMEOUT_MS, log = console.info } = {}) {
    const entry = resolve(rootDir, SERVER_ENTRY)
    if (!existsSync(entry)) {
        throw new Error(`缺少构建产物 ${SERVER_ENTRY}：先运行 pnpm build`)
    }
    const dataDir = mkdtempSync(join(tmpdir(), 'caomei-todo-smoke-'))
    const env = createSmokeEnv({ dataDir, port })
    const baseUrl = `http://127.0.0.1:${port}`
    const output = []
    const collect = (chunk) => {
        output.push(String(chunk))
        if (output.length > 200) {
            output.splice(0, output.length - 200)
        }
    }
    const start = () => {
        const child = spawn(process.execPath, [entry], { cwd: rootDir, env, stdio: ['ignore', 'pipe', 'pipe'] })
        child.stdout.on('data', collect)
        child.stderr.on('data', collect)
        return child
    }
    const checks = []
    let child = start()
    try {
        await waitForHealth(baseUrl, { timeoutMs, isAlive: () => child.exitCode === null })
        checks.push('/api/health 就绪（迁移已执行）')

        const loginStatus = await fetch(`${baseUrl}/login`, { signal: AbortSignal.timeout(10_000) })
        if (loginStatus.status !== 200) {
            throw new Error(`/login 期望 200，实际 ${loginStatus.status}`)
        }
        checks.push('/login 200')

        const databaseFile = join(dataDir, 'smoke.sqlite')
        if (!existsSync(databaseFile)) {
            throw new Error(`数据库文件未生成：${databaseFile}`)
        }
        checks.push('SQLite 文件落盘')

        await stopProcess(child)
        child = start()
        await waitForHealth(baseUrl, { timeoutMs, isAlive: () => child.exitCode === null })
        checks.push('重启后健康检查通过')

        for (const check of checks) {
            log(`  ✓ ${check}`)
        }
        return { checks }
    } catch (error) {
        throw new Error(`${error instanceof Error ? error.message : error}\n--- 应用日志 ---\n${tailOutput(output.join(''))}`)
    } finally {
        await stopProcess(child)
        rmSync(dataDir, { recursive: true, force: true })
    }
}

function main() {
    let options
    try {
        options = parseSmokeArgs(process.argv.slice(2))
    } catch (error) {
        console.error(error instanceof Error ? error.message : error)
        process.exitCode = 1
        return
    }
    console.info(`应用冒烟：端口 ${options.port}，超时 ${options.timeoutMs}ms`)
    runSmoke(options).then(() => {
        console.info('应用冒烟通过')
    }).catch((error) => {
        console.error(`应用冒烟失败：${error instanceof Error ? error.message : error}`)
        process.exitCode = 1
    })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main()
}
