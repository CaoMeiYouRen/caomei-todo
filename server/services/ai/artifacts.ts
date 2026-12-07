import { existsSync } from 'node:fs'
import { isAbsolute, resolve, sep } from 'node:path'
import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { ArtifactKind, TaskArtifactDto } from '../../../shared/types/ai'
import type { CreateArtifactInput } from '../../../shared/validation/ai'
import { getEnv } from '../../../shared/validation/env'
import { uuidv7 } from '../../utils/id'
import { requireActiveAssignment, requireOwnedTask, type AgentIdentity } from './access'

interface ArtifactRow {
    id: string
    task_id: string
    ai_run_id: string | null
    kind: ArtifactKind
    label: string
    location: string
    metadata: string | null
    created_at: string
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

export function mapArtifact(row: ArtifactRow): TaskArtifactDto {
    let metadata: Record<string, unknown> | null = null
    if (row.metadata) {
        try {
            metadata = JSON.parse(row.metadata) as Record<string, unknown>
        } catch {
            metadata = null
        }
    }
    return {
        id: row.id,
        taskId: row.task_id,
        aiRunId: row.ai_run_id,
        kind: row.kind,
        label: row.label,
        location: row.location,
        metadata,
        createdAt: row.created_at,
    }
}

/**
 * 把 file artifact 的相对路径限制在 ARTIFACTS_DIR 内，阻止绝对路径与穿越。
 */
export function resolveArtifactPath(location: string): string {
    if (!location || location.includes('\0') || isAbsolute(location)) {
        badRequest('文件产出物必须使用相对路径')
    }
    const root = resolve(process.cwd(), getEnv().ARTIFACTS_DIR)
    const target = resolve(root, location)
    if (target !== root && !target.startsWith(`${root}${sep}`)) {
        badRequest('文件产出物路径越界')
    }
    return target
}

function assertLocation(kind: ArtifactKind, location: string): void {
    if (kind === 'url') {
        let parsed: URL
        try {
            parsed = new URL(location)
        } catch {
            badRequest('URL 产出物格式无效')
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            badRequest('URL 产出物只接受 http / https')
        }
        return
    }
    if (kind === 'file') {
        resolveArtifactPath(location)
    }
}

async function selectArtifact(dataSource: DataSource, taskId: string, artifactId: string): Promise<ArtifactRow> {
    const rows: ArtifactRow[] = await dataSource.query(
        `SELECT id, task_id, ai_run_id, kind, label, location, metadata, created_at
         FROM task_artifacts WHERE id = ? AND task_id = ?`,
        [artifactId, taskId],
    )
    const row = rows[0]
    if (!row) {
        notFound('产出物不存在')
    }
    return row
}

/**
 * agent 在指派进行中追加产出物；url 只存引用，file 只存相对路径。
 */
export async function createArtifact(
    dataSource: DataSource,
    agent: AgentIdentity,
    taskId: string,
    input: CreateArtifactInput,
): Promise<TaskArtifactDto> {
    const assignment = await requireActiveAssignment(dataSource, agent, taskId)
    assertLocation(input.kind, input.location)

    const runRows: Array<{ id: string }> = await dataSource.query(
        `SELECT id FROM ai_runs
         WHERE task_id = ? AND agent_id = ? AND attempt = ?
         ORDER BY started_at DESC LIMIT 1`,
        [taskId, agent.id, assignment.attempt],
    )

    const id = uuidv7()
    await dataSource.query(
        `INSERT INTO task_artifacts (id, task_id, ai_run_id, kind, label, location, metadata, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            taskId,
            runRows[0]?.id ?? null,
            input.kind,
            input.label,
            input.location,
            input.metadata === undefined ? null : JSON.stringify(input.metadata),
            new Date().toISOString(),
        ],
    )
    return mapArtifact(await selectArtifact(dataSource, taskId, id))
}

/**
 * 任务 owner 查看产出物。
 */
export async function listArtifacts(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
): Promise<TaskArtifactDto[]> {
    await requireOwnedTask(dataSource, ownerId, taskId)
    const rows: ArtifactRow[] = await dataSource.query(
        `SELECT id, task_id, ai_run_id, kind, label, location, metadata, created_at
         FROM task_artifacts WHERE task_id = ? ORDER BY created_at ASC`,
        [taskId],
    )
    return rows.map(mapArtifact)
}

/**
 * 文件下载前校验：任务 owner、kind=file、路径在 ARTIFACTS_DIR 内且存在。
 */
export async function resolveArtifactFile(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    artifactId: string,
): Promise<{ path: string, label: string }> {
    await requireOwnedTask(dataSource, ownerId, taskId)
    const artifact = await selectArtifact(dataSource, taskId, artifactId)
    if (artifact.kind !== 'file') {
        badRequest('只有 file 产出物可以下载')
    }
    const path = resolveArtifactPath(artifact.location)
    if (!existsSync(path)) {
        notFound('产出物文件不存在')
    }
    return { path, label: artifact.label }
}
