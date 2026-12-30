export interface BackupResult {
    target: string
    attachmentsDir: string | null
    attachments: number
    backgroundsDir: string | null
    backgrounds: number
    avatarsDir: string | null
    avatars: number
    artifactsDir: string | null
    artifacts: number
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
        avatarsDir: string | null
        avatars: number
        avatarsDirExists: boolean
        artifactsDir: string | null
        artifacts: number
        artifactsDirExists: boolean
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
    avatarsDir?: string
    artifactsDir?: string
    now?: Date
    faults?: {
        failRename?: 'attachments' | 'backgrounds' | 'avatars' | 'artifacts' | 'manifest'
        failChmod?: boolean | string
    }
}): BackupResult
