export interface BackupResult {
    target: string
    attachmentsDir: string | null
    attachments: number
    dbRows: number
    manifest: {
        database: string
        source: string
        attachmentsDir: string | null
        attachments: number
        attachmentsDirExists: boolean
        dbRows: { attachments: number }
        integrity: string
        createdAt: string
    }
}

export function backupDatabase(options?: {
    root?: string
    source?: string
    target?: string
    attachmentsDir?: string
    now?: Date
    faults?: { failRename?: 'attachments' | 'manifest' }
}): BackupResult
