import { createHash } from 'node:crypto'
import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import { uuidv7 } from '../../utils/id'

type IdempotentStatus = 'pending' | 'succeeded' | 'failed'

interface RequestRow {
    id: string
    agent_id: string
    tool: string
    client_request_id: string
    request_hash: string
    status: IdempotentStatus
    response: string | null
    last_error: string | null
}

export interface IdempotentKey {
    agentId: string
    tool: string
    clientRequestId: string
    requestHash: string
}

/**
 * 稳定序列化：对象键排序，保证同一请求不同键顺序得到同一哈希。
 */
export function stableStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') {
        return JSON.stringify(value) ?? 'null'
    }
    if (Array.isArray(value)) {
        return `[${value.map((item) => stableStringify(item)).join(',')}]`
    }
    const entries = Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(',')}}`
}

export function hashRequest(value: unknown): string {
    return createHash('sha256').update(stableStringify(value)).digest('hex')
}

async function selectRequest(dataSource: DataSource, key: IdempotentKey): Promise<RequestRow | null> {
    const rows: RequestRow[] = await dataSource.query(
        `SELECT id, agent_id, tool, client_request_id, request_hash, status, response, last_error
         FROM mcp_requests
         WHERE agent_id = ? AND tool = ? AND client_request_id = ?`,
        [key.agentId, key.tool, key.clientRequestId],
    )
    return rows[0] ?? null
}

function replay<T>(row: RequestRow, key: IdempotentKey): T {
    if (row.request_hash !== key.requestHash) {
        throw createError({
            statusCode: 409,
            statusMessage: '同一个 clientRequestId 不能用于不同的请求参数',
        })
    }
    if (row.status === 'succeeded' && row.response !== null) {
        return JSON.parse(row.response) as T
    }
    if (row.status === 'pending') {
        throw createError({ statusCode: 409, statusMessage: '同一请求正在处理中' })
    }
    throw createError({
        statusCode: 409,
        statusMessage: `上次请求失败：${row.last_error ?? '未知错误'}`,
    })
}

/**
 * 写操作幂等：同一 agent + 工具 + clientRequestId 只执行一次。
 */
export async function executeIdempotent<T>(
    dataSource: DataSource,
    key: IdempotentKey,
    handler: () => Promise<T>,
): Promise<T> {
    const existing = await selectRequest(dataSource, key)
    if (existing) {
        return replay<T>(existing, key)
    }

    const id = uuidv7()
    try {
        await dataSource.query(
            `INSERT INTO mcp_requests (id, agent_id, tool, client_request_id, request_hash, status, response, last_error, created_at, finished_at)
             VALUES (?, ?, ?, ?, ?, 'pending', NULL, NULL, ?, NULL)`,
            [id, key.agentId, key.tool, key.clientRequestId, key.requestHash, new Date().toISOString()],
        )
    } catch {
        const raced = await selectRequest(dataSource, key)
        if (raced) {
            return replay<T>(raced, key)
        }
        throw createError({ statusCode: 409, statusMessage: '请求冲突，请重试' })
    }

    try {
        const result = await handler()
        await dataSource.query(
            `UPDATE mcp_requests SET status = 'succeeded', response = ?, finished_at = ? WHERE id = ?`,
            [JSON.stringify(result), new Date().toISOString(), id],
        )
        return result
    } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误'
        await dataSource.query(
            `UPDATE mcp_requests SET status = 'failed', last_error = ?, finished_at = ? WHERE id = ?`,
            [message, new Date().toISOString(), id],
        )
        throw error
    }
}
