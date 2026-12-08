import type { DataSource } from 'typeorm'
import type { AuditLogDto } from '../../../shared/types/ai'
import { uuidv7 } from '../../utils/id'
import type { AgentIdentity } from './access'

export type AuditValue = string | number | boolean | null | undefined | string[]
export type AuditSummary = Record<string, AuditValue>

interface AuditRow {
    id: string
    actor_type: 'user' | 'agent' | 'system'
    actor_id: string | null
    action: string
    entity: string
    entity_id: string | null
    at: string
    meta: string | null
    actor_name?: string | null
}

function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message
    }
    return '未知错误'
}

/**
 * 写审计日志；参数摘要由调用方提供，不传正文。
 */
export async function recordAudit(
    dataSource: DataSource,
    input: {
        actorType: 'user' | 'agent' | 'system'
        actorId: string | null
        action: string
        entity: string
        entityId?: string | null
        meta?: AuditSummary
    },
): Promise<void> {
    await dataSource.query(
        `INSERT INTO audit_log (id, actor_type, actor_id, action, entity, entity_id, at, meta)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            uuidv7(),
            input.actorType,
            input.actorId,
            input.action,
            input.entity,
            input.entityId ?? null,
            new Date().toISOString(),
            input.meta === undefined ? null : JSON.stringify(input.meta),
        ],
    )
}

export async function safeRecord(
    dataSource: DataSource,
    input: Parameters<typeof recordAudit>[1],
): Promise<void> {
    try {
        await recordAudit(dataSource, input)
    } catch (error) {
        console.error('[audit] 写入失败', errorMessage(error))
    }
}

function entityForAction(action: string): string {
    if (action.startsWith('tasks_')) {
        return 'task'
    }
    if (action.startsWith('lists_')) {
        return 'list'
    }
    return 'agent'
}

/**
 * 记录一次 agent 工具调用的成功 / 失败；审计写失败不阻断业务。
 */
export async function withAgentAudit<T>(
    dataSource: DataSource,
    agent: AgentIdentity,
    action: string,
    summary: AuditSummary,
    handler: () => Promise<T>,
): Promise<T> {
    const entity = entityForAction(action)
    const entityId = typeof summary.taskId === 'string' ? summary.taskId : null
    try {
        const result = await handler()
        await safeRecord(dataSource, {
            actorType: 'agent',
            actorId: agent.id,
            action,
            entity,
            entityId,
            meta: { ...summary, outcome: 'succeeded' },
        })
        return result
    } catch (error) {
        await safeRecord(dataSource, {
            actorType: 'agent',
            actorId: agent.id,
            action,
            entity,
            entityId,
            meta: { ...summary, outcome: 'failed', error: errorMessage(error) },
        })
        throw error
    }
}

function mapAudit(row: AuditRow): AuditLogDto {
    let meta: Record<string, unknown> | null = null
    if (row.meta) {
        try {
            meta = JSON.parse(row.meta) as Record<string, unknown>
        } catch {
            meta = null
        }
    }
    return {
        id: row.id,
        actorType: row.actor_type,
        actorId: row.actor_id,
        actorName: row.actor_name ?? null,
        action: row.action,
        entity: row.entity,
        entityId: row.entity_id,
        at: row.at,
        meta,
    }
}

/**
 * 人类查看自己 agent 的审计；跨 owner 不可见。
 */
export async function listAuditForOwner(
    dataSource: DataSource,
    ownerId: string,
    limit = 100,
): Promise<AuditLogDto[]> {
    const rows: AuditRow[] = await dataSource.query(
        `SELECT l.id, l.actor_type, l.actor_id, l.action, l.entity, l.entity_id, l.at, l.meta,
                a.name AS actor_name
         FROM audit_log l
         JOIN agents a ON a.id = l.actor_id AND a.owner_id = ?
         WHERE l.actor_type = 'agent'
         ORDER BY l.at DESC
         LIMIT ?`,
        [ownerId, Math.min(Math.max(limit, 1), 200)],
    )
    return rows.map(mapAudit)
}
