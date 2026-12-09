export interface RestoreResult {
    database: string
    attachments: string | null
    backgrounds: string | null
    counts: { lists: number, tasks: number, steps: number, attachments: number }
    manifest: string
}

export function restoreDatabase(options: {
    backup: string
    to: string
    force?: boolean
}): RestoreResult
