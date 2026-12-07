/**
 * 指派给 agent 的上下文快照。
 *
 * 只读、只追加：重新指派生成新快照，旧快照保留在 task_assignments 中。
 */

export type SnapshotAcceptance =
    | { type: 'url', value: string }
    | { type: 'assertion', value: string }

export interface TaskSnapshot {
    capturedAt: string
    title: string
    notes: string | null
    steps: string[]
    acceptance: SnapshotAcceptance[]
    attachments: string[]
}

export interface SnapshotSource {
    title: string
    notes?: string | null
    steps?: Array<{ title: string }>
    acceptance?: SnapshotAcceptance[]
    attachments?: Array<{ name: string }>
}

const DEFAULT_ACCEPTANCE: SnapshotAcceptance[] = [
    { type: 'assertion', value: '人类确认任务已完成' },
]

const SECRET_PATTERNS: Array<readonly [RegExp, string]> = [
    // sk- 开头的模型 API key
    [/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]'],
    // Authorization: Bearer <token>
    [/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]'],
    // password / secret / token / api_key = value
    [/("?(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key)["']?\s*[:=]\s*["']?)[^\s"',;}]{4,}/gi, '$1[REDACTED]'],
]

/**
 * 脱敏疑似密钥；保留字段名，替换值。
 */
export function redactSecrets(value: string): string {
    return SECRET_PATTERNS.reduce(
        (text, [pattern, replacement]) => text.replace(pattern, replacement),
        value,
    )
}

function redactOptional(value: string | null | undefined): string | null {
    if (value === null || value === undefined) {
        return null
    }
    return redactSecrets(value)
}

/**
 * 生成不可变快照；附件只保留名称引用，不包含正文。
 */
export function buildTaskSnapshot(source: SnapshotSource, capturedAt: Date = new Date()): TaskSnapshot {
    const acceptance = (source.acceptance && source.acceptance.length > 0)
        ? source.acceptance
        : DEFAULT_ACCEPTANCE

    return {
        capturedAt: capturedAt.toISOString(),
        title: redactSecrets(source.title),
        notes: redactOptional(source.notes),
        steps: (source.steps ?? []).map((step) => redactSecrets(step.title)),
        acceptance: acceptance.map((item) => ({ ...item, value: redactSecrets(item.value) })),
        attachments: (source.attachments ?? []).map((attachment) => attachment.name),
    }
}
