import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import { calculateCost, UnknownModelError } from '../../../shared/ai/pricing'
import type { AiRunDto, AiRunStatus } from '../../../shared/types/ai'
import type { StartRunInput, UpdateRunInput } from '../../../shared/validation/ai'
import { uuidv7 } from '../../utils/id'
import { requireActiveAssignment, type AgentIdentity } from './access'
import { getBudgetDecision } from './cost'
import { failAssignment } from './state'

interface RunRow {
    id: string
    task_id: string
    agent_id: string
    attempt: number
    status: AiRunStatus
    model: string | null
    tokens_in: number
    tokens_out: number
    cost_usd: number
    started_at: string
    finished_at: string | null
    last_error: string | null
}

function nowIso(): string {
    return new Date().toISOString()
}

function mapRun(row: RunRow): AiRunDto {
    return {
        id: row.id,
        taskId: row.task_id,
        agentId: row.agent_id,
        attempt: Number(row.attempt),
        status: row.status,
        model: row.model,
        tokensIn: Number(row.tokens_in),
        tokensOut: Number(row.tokens_out),
        costUsd: Number(row.cost_usd),
        startedAt: row.started_at,
        finishedAt: row.finished_at,
        lastError: row.last_error,
    }
}

async function selectRun(dataSource: DataSource, id: string): Promise<RunRow> {
    const rows: RunRow[] = await dataSource.query(
        `SELECT id, task_id, agent_id, attempt, status, model, tokens_in, tokens_out, cost_usd, started_at, finished_at, last_error
         FROM ai_runs WHERE id = ?`,
        [id],
    )
    const row = rows[0]
    if (!row) {
        throw createError({ statusCode: 404, statusMessage: '运行记录不存在' })
    }
    return row
}

async function selectExistingRun(dataSource: DataSource, taskId: string, attempt: number): Promise<RunRow | null> {
    const rows: RunRow[] = await dataSource.query(
        `SELECT id, task_id, agent_id, attempt, status, model, tokens_in, tokens_out, cost_usd, started_at, finished_at, last_error
         FROM ai_runs WHERE task_id = ? AND attempt = ?`,
        [taskId, attempt],
    )
    return rows[0] ?? null
}

/**
 * 开始一次运行；同一 task + attempt 重复调用返回已有记录。
 */
export async function startRun(
    dataSource: DataSource,
    agent: AgentIdentity,
    input: StartRunInput,
): Promise<AiRunDto> {
    const assignment = await requireActiveAssignment(dataSource, agent, input.taskId)
    const existing = await selectExistingRun(dataSource, input.taskId, Number(assignment.attempt))
    if (existing) {
        return mapRun(existing)
    }

    const budget = await getBudgetDecision(dataSource, agent.ownerId, agent.id)
    if (budget.message) {
        await failAssignment(dataSource, agent, input.taskId, budget.message, { maxAttempts: 1 })
        throw createError({ statusCode: 409, statusMessage: budget.message })
    }

    const id = uuidv7()
    await dataSource.query(
        `INSERT INTO ai_runs (id, task_id, agent_id, attempt, status, model, tokens_in, tokens_out, cost_usd, started_at, finished_at, last_error)
         VALUES (?, ?, ?, ?, 'running', ?, 0, 0, 0, ?, NULL, NULL)`,
        [id, input.taskId, agent.id, Number(assignment.attempt), input.model ?? null, nowIso()],
    )
    return mapRun(await selectRun(dataSource, id))
}

/**
 * 更新运行结果；已结束的记录不可再改。
 */
export async function updateRun(
    dataSource: DataSource,
    agent: { id: string },
    runId: string,
    input: UpdateRunInput,
): Promise<AiRunDto> {
    const existing = await selectRun(dataSource, runId)
    if (existing.agent_id !== agent.id) {
        throw createError({ statusCode: 404, statusMessage: '运行记录不存在' })
    }
    if (existing.status !== 'running') {
        throw createError({ statusCode: 409, statusMessage: '运行记录已结束' })
    }

    const model = input.model !== undefined ? input.model : existing.model
    const tokensIn = input.tokensIn ?? Number(existing.tokens_in)
    const tokensOut = input.tokensOut ?? Number(existing.tokens_out)
    let costUsd = Number(existing.cost_usd)
    if (model) {
        try {
            costUsd = calculateCost(model, tokensIn, tokensOut)
        } catch (error) {
            if (error instanceof UnknownModelError) {
                throw createError({ statusCode: 400, statusMessage: error.message })
            }
            throw error
        }
    } else if (tokensIn > 0 || tokensOut > 0) {
        throw createError({ statusCode: 400, statusMessage: '缺少模型，无法计算成本' })
    }

    const fields: string[] = []
    const values: unknown[] = []
    const assign = (column: string, value: unknown): void => {
        fields.push(`${column} = ?`)
        values.push(value)
    }
    if (input.model !== undefined) {
        assign('model', input.model)
    }
    if (input.tokensIn !== undefined) {
        assign('tokens_in', input.tokensIn)
    }
    if (input.tokensOut !== undefined) {
        assign('tokens_out', input.tokensOut)
    }
    if (input.lastError !== undefined) {
        assign('last_error', input.lastError)
    }
    assign('cost_usd', costUsd)
    if (input.status !== undefined) {
        assign('status', input.status)
        assign('finished_at', nowIso())
    }
    values.push(runId)
    await dataSource.query(`UPDATE ai_runs SET ${fields.join(', ')} WHERE id = ?`, values)
    return mapRun(await selectRun(dataSource, runId))
}

/**
 * 人类视角：任务所属 owner 可以查看该任务的所有运行记录。
 */
export async function listRunsForTask(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
): Promise<AiRunDto[]> {
    const owned: Array<{ id: string }> = await dataSource.query(
        `SELECT t.id FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE t.id = ? AND l.owner_id = ? AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [taskId, ownerId],
    )
    if (!owned[0]) {
        throw createError({ statusCode: 404, statusMessage: '任务不存在' })
    }
    const rows: RunRow[] = await dataSource.query(
        `SELECT id, task_id, agent_id, attempt, status, model, tokens_in, tokens_out, cost_usd, started_at, finished_at, last_error
         FROM ai_runs WHERE task_id = ? ORDER BY started_at ASC`,
        [taskId],
    )
    return rows.map(mapRun)
}
