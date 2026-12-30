export interface RestoreResult {
    database: string
    attachments: string | null
    backgrounds: string | null
    avatars: string | null
    artifacts: string | null
    counts: { lists: number, tasks: number, steps: number, attachments: number }
    manifest: string
}

export function restoreDatabase(options: {
    backup: string
    to: string
    force?: boolean
    /** 仅单测使用：换入前注入失败。 */
    onBeforeSwap?: () => void
}): RestoreResult

export function resolveInside(directory: string, key: string): string | null
