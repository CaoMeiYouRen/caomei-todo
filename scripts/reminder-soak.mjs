import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const baseUrl = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '')
const secret = process.env.CRON_SECRET
if (!secret) {
    throw new Error('缺少 CRON_SECRET')
}

const hours = Number(process.env.SOAK_HOURS ?? 72)
const intervalMs = Number(process.env.SOAK_INTERVAL_MS ?? 60_000)
if (!Number.isFinite(hours) || hours <= 0) {
    throw new Error('SOAK_HOURS 必须为大于 0 的数字')
}
if (!Number.isFinite(intervalMs) || intervalMs < 1000) {
    throw new Error('SOAK_INTERVAL_MS 至少为 1000')
}

const logPath = resolve(process.cwd(), process.env.SOAK_LOG ?? 'artifacts/reminder-soak.jsonl')
mkdirSync(dirname(logPath), { recursive: true })

function sleep(milliseconds) {
    return new Promise((resolvePromise) => {
        setTimeout(resolvePromise, milliseconds)
    })
}

async function tick() {
    const at = new Date().toISOString()
    try {
        const response = await fetch(`${baseUrl}/api/internal/tick`, {
            method: 'POST',
            headers: { authorization: `Bearer ${secret}` },
        })
        const body = await response.json().catch(() => ({}))
        return {
            at,
            status: response.status,
            ...body,
        }
    } catch (error) {
        return {
            at,
            status: 0,
            error: error instanceof Error ? error.message : String(error),
        }
    }
}

const startedAt = Date.now()
const deadline = startedAt + hours * 60 * 60 * 1000
let ticks = 0
let failures = 0
let claimed = 0
let sent = 0
let failed = 0
let lastAt = startedAt
let maxGapMs = 0

console.info(`提醒 soak 开始：${hours} 小时，间隔 ${intervalMs} ms，日志 ${logPath}`)
while (Date.now() < deadline) {
    const record = await tick()
    ticks += 1
    claimed += Number(record.claimed ?? 0)
    sent += Number(record.sent ?? 0)
    failed += Number(record.failed ?? 0)
    if (record.status !== 200) {
        failures += 1
    }
    const now = Date.now()
    maxGapMs = Math.max(maxGapMs, now - lastAt)
    lastAt = now
    appendFileSync(logPath, `${JSON.stringify(record)}\n`, 'utf8')
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
        break
    }
    await sleep(Math.min(intervalMs, remaining))
}

console.info(JSON.stringify({
    ticks,
    failures,
    claimed,
    sent,
    failed,
    maxGapSeconds: Math.round(maxGapMs / 1000),
    logPath,
}, null, 2))
