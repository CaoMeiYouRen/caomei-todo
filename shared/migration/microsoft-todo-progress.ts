export type MigrationProgressStage = 'auth' | 'lists' | 'tasks' | 'steps' | 'attachments' | 'normalize' | 'write'

export const PROGRESS_STAGE_LABELS: Record<MigrationProgressStage, string> = {
    auth: '设备码授权',
    lists: '拉取清单',
    tasks: '拉取任务',
    steps: '拉取步骤',
    attachments: '拉取附件元数据',
    normalize: '规范化',
    write: '写入文件',
}

export interface MigrationProgressCounts {
    lists?: number
    listIndex?: number
    listTotal?: number
    tasks?: number
    taskIndex?: number
    taskTotal?: number
    steps?: number
    attachments?: number
    pages?: number
}

export interface MigrationRetryInfo {
    attempt: number
    maxAttempts: number
    delayMs: number
    reason: string
}

export interface MigrationProgressUpdate {
    stage: MigrationProgressStage
    counts?: MigrationProgressCounts
    retry?: MigrationRetryInfo
    force?: boolean
}

export interface MigrationProgressSnapshot {
    stage: MigrationProgressStage | null
    counts: MigrationProgressCounts
    elapsedMs: number
    line: string
}

export interface MigrationProgressReporter {
    update(update: MigrationProgressUpdate): void
    tick(): void
    breakLine(): void
    finish(): void
    snapshot(): MigrationProgressSnapshot
}

export interface CreateProgressReporterOptions {
    isTTY?: boolean
    write?: (chunk: string) => void
    now?: () => number
    renderIntervalMs?: number
    logIntervalMs?: number
}

const DEFAULT_RENDER_INTERVAL_MS = 250
const DEFAULT_LOG_INTERVAL_MS = 5000

function formatElapsed(elapsedMs: number): string {
    return `${(Math.max(0, elapsedMs) / 1000).toFixed(1)}s`
}

function formatCounts(counts: MigrationProgressCounts): string[] {
    const parts: string[] = []
    if (counts.lists !== undefined) {
        parts.push(`清单 ${counts.lists}`)
    }
    if (counts.listTotal !== undefined) {
        parts.push(`清单进度 ${counts.listIndex ?? 0}/${counts.listTotal}`)
    }
    if (counts.tasks !== undefined) {
        parts.push(`任务 ${counts.tasks}`)
    }
    if (counts.taskTotal !== undefined) {
        parts.push(`当前清单任务 ${counts.taskIndex ?? 0}/${counts.taskTotal}`)
    }
    if (counts.steps !== undefined) {
        parts.push(`步骤 ${counts.steps}`)
    }
    if (counts.attachments !== undefined) {
        parts.push(`附件元数据 ${counts.attachments}`)
    }
    if (counts.pages !== undefined) {
        parts.push(`分页 ${counts.pages}`)
    }
    return parts
}

export function formatProgressLine(
    stage: MigrationProgressStage,
    counts: MigrationProgressCounts,
    elapsedMs: number,
): string {
    const parts = formatCounts(counts)
    parts.push(`已用 ${formatElapsed(elapsedMs)}`)
    return `[${PROGRESS_STAGE_LABELS[stage]}] ${parts.join(' · ')}`
}

export function formatRetryLine(update: MigrationProgressUpdate): string {
    const retry = update.retry
    if (!retry) {
        return ''
    }
    return `[${PROGRESS_STAGE_LABELS[update.stage]}] 第 ${retry.attempt}/${retry.maxAttempts} 次重试，等待 ${retry.delayMs}ms（${retry.reason}）`
}

/**
 * 只输出阶段、计数与耗时，不接收也不输出任务标题 / 内容或凭据。
 */
export function createProgressReporter(options: CreateProgressReporterOptions = {}): MigrationProgressReporter {
    const isTTY = Boolean(options.isTTY)
    const write = options.write ?? ((chunk: string) => {
        process.stdout.write(chunk)
    })
    const now = options.now ?? Date.now
    const renderIntervalMs = options.renderIntervalMs ?? DEFAULT_RENDER_INTERVAL_MS
    const logIntervalMs = options.logIntervalMs ?? DEFAULT_LOG_INTERVAL_MS
    const startedAt = now()
    let stage: MigrationProgressStage | null = null
    let counts: MigrationProgressCounts = {}
    let lastLine = ''
    let lastEmitAt = Number.NEGATIVE_INFINITY
    let lastRenderAt = Number.NEGATIVE_INFINITY
    let ttyLineOpen = false
    let finished = false

    const buildLine = () => {
        if (!stage) {
            return ''
        }
        return formatProgressLine(stage, counts, now() - startedAt)
    }

    const emitLineNonTTY = (line: string, force: boolean) => {
        const current = now()
        if (!force && current - lastEmitAt < logIntervalMs) {
            return
        }
        write(`${line}\n`)
        lastLine = line
        lastEmitAt = current
    }

    const renderTTY = (force: boolean) => {
        const line = buildLine()
        if (!line) {
            return
        }
        const current = now()
        if (!force && current - lastRenderAt < renderIntervalMs) {
            return
        }
        write(`\r\x1b[K${line}`)
        ttyLineOpen = true
        lastLine = line
        lastRenderAt = current
        lastEmitAt = current
    }

    const update: MigrationProgressReporter['update'] = (next) => {
        if (finished) {
            return
        }
        const stageChanged = stage !== next.stage
        if (stageChanged) {
            if (isTTY && ttyLineOpen) {
                write('\n')
                ttyLineOpen = false
            }
            stage = next.stage
            counts = { ...(next.counts ?? {}) }
        } else if (next.counts) {
            counts = { ...counts, ...next.counts }
        }
        if (next.retry) {
            const retryLine = formatRetryLine({ ...next, stage: next.stage })
            if (isTTY) {
                if (ttyLineOpen) {
                    write('\n')
                    ttyLineOpen = false
                }
                write(`${retryLine}\n`)
                renderTTY(true)
            } else {
                write(`${retryLine}\n`)
                lastLine = retryLine
                lastEmitAt = now()
            }
            return
        }
        if (isTTY) {
            renderTTY(stageChanged || Boolean(next.force))
        } else {
            emitLineNonTTY(buildLine(), stageChanged || Boolean(next.force))
        }
    }

    const tick: MigrationProgressReporter['tick'] = () => {
        if (finished || !stage) {
            return
        }
        if (isTTY) {
            renderTTY(false)
        } else {
            emitLineNonTTY(buildLine(), false)
        }
    }

    const breakLine: MigrationProgressReporter['breakLine'] = () => {
        if (isTTY && ttyLineOpen) {
            write('\n')
            ttyLineOpen = false
        }
    }

    const finish: MigrationProgressReporter['finish'] = () => {
        if (finished) {
            return
        }
        if (stage) {
            if (isTTY) {
                if (ttyLineOpen) {
                    write('\n')
                    ttyLineOpen = false
                } else {
                    write(`${buildLine()}\n`)
                }
            } else {
                const line = buildLine()
                if (line !== lastLine) {
                    write(`${line}\n`)
                    lastLine = line
                }
            }
        }
        finished = true
    }

    const snapshot: MigrationProgressReporter['snapshot'] = () => ({
        stage,
        counts: { ...counts },
        elapsedMs: Math.max(0, now() - startedAt),
        line: stage ? buildLine() : '尚未开始拉取',
    })

    return { update, tick, breakLine, finish, snapshot }
}
