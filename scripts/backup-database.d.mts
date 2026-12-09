export interface BackupResult {
    target: string
    attachmentsDir: string | null
    attachments: number
    backgroundsDir: string | null
    backgrounds: number
    dbRows: { lists: number, tasks: number, steps: number, attachments: number }
    manifest: {
        database: string
        source: string
        attachmentsDir: string | null
        attachments: number
        attachmentsDirExists: boolean
        backgroundsDir: string | null
        backgrounds: number
        backgroundsDirExists: boolean
        dbRows: { lists: number, tasks: number, steps: number, attachments: number }
        integrity: string
        createdAt: string
    }
}

export function backupDatabase(options?: {
    root?: string
    source?: string
    target?: string
    attachmentsDir?: string
    backgroundsDir?: string
    now?: Date
    faults?: { failRename?: 'attachments' | 'backgrounds' | 'manifest' }
}): BackupResult
