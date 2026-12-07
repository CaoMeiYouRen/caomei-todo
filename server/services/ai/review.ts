import type { DataSource } from 'typeorm'
import type { AiReviewItem } from '../../../shared/types/ai'
import type { TaskSnapshot } from '../../../shared/ai/snapshot'
import { mapArtifact } from './artifacts'

interface ReviewRow {
    id: string
    title: string
    notes: string | null
    updated_at: string
    agent_id: string
    agent_name: string
    attempt: number
    snapshot: string
    last_error: string | null
    cost_usd: number
}

interface ArtifactRow {
    id: string
    task_id: string
    ai_run_id: string | null
    kind: 'url' | 'file' | 'summary' | 'diff'
    label: string
    location: string
    metadata: string | null
    created_at: string
}

/**
 * 待人工验收队列：只返回 owner 自己的 awaiting_human 任务。
 */
export async function listReviewQueue(dataSource: DataSource, ownerId: string): Promise<AiReviewItem[]> {
    const rows: ReviewRow[] = await dataSource.query(
        `SELECT t.id, t.title, t.notes, t.updated_at,
                ta.agent_id, ta.attempt, ta.snapshot, ta.last_error,
                a.name AS agent_name,
                COALESCE((
                    SELECT SUM(r.cost_usd) FROM ai_runs r
                    WHERE r.task_id = t.id AND r.attempt = ta.attempt
                ), 0) AS cost_usd
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         JOIN task_assignments ta ON ta.id = (
             SELECT latest.id FROM task_assignments latest
             WHERE latest.task_id = t.id
             ORDER BY latest.attempt DESC
             LIMIT 1
         )
         JOIN agents a ON a.id = ta.agent_id
         WHERE l.owner_id = ?
           AND t.status = 'awaiting_human'
           AND t.deleted_at IS NULL
           AND l.deleted_at IS NULL
         ORDER BY t.updated_at ASC`,
        [ownerId],
    )
    if (rows.length === 0) {
        return []
    }

    const taskIds = rows.map((row) => row.id)
    const placeholders = taskIds.map(() => '?').join(', ')
    const artifactRows: ArtifactRow[] = await dataSource.query(
        `SELECT id, task_id, ai_run_id, kind, label, location, metadata, created_at
         FROM task_artifacts
         WHERE task_id IN (${placeholders})
         ORDER BY created_at ASC`,
        taskIds,
    )
    const artifactsByTask = new Map<string, ReturnType<typeof mapArtifact>[]>()
    for (const artifact of artifactRows) {
        const list = artifactsByTask.get(artifact.task_id) ?? []
        list.push(mapArtifact(artifact))
        artifactsByTask.set(artifact.task_id, list)
    }

    return rows.map((row) => ({
        taskId: row.id,
        title: row.title,
        notes: row.notes,
        agentId: row.agent_id,
        agentName: row.agent_name,
        attempt: Number(row.attempt),
        snapshot: JSON.parse(row.snapshot) as TaskSnapshot,
        artifacts: artifactsByTask.get(row.id) ?? [],
        costUsd: Number(row.cost_usd ?? 0),
        lastError: row.last_error,
        updatedAt: row.updated_at,
    }))
}
