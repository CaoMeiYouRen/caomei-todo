export type IcsImportStrategy = 'update' | 'skip' | 'create'

export interface IcsImportPreviewItem {
    uid: string
    title: string
    status: 'todo' | 'doing' | 'done' | 'cancelled'
    dueAt: string | null
    allDay: boolean
    tagNames: string[]
    hasAlarm: boolean
    conflictTaskId: string | null
    conflictTitle: string | null
    duplicateInFile: boolean
}

export interface IcsImportIssue {
    line: number
    message: string
}

export interface IcsImportPreview {
    tasks: IcsImportPreviewItem[]
    issues: IcsImportIssue[]
    conflicts: number
    newCount: number
}

export interface IcsImportFailure {
    uid: string
    title: string
    message: string
}

export interface IcsImportResult {
    created: number
    updated: number
    skipped: number
    tagsCreated: number
    failed: IcsImportFailure[]
}
