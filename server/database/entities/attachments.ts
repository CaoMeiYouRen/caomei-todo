import { EntitySchema } from 'typeorm'

export interface Attachment {
    id: string
    taskId: string
    filename: string
    mime: string
    size: number
    storageKey: string
    createdAt: string
    deletedAt: string | null
}

export const AttachmentSchema = new EntitySchema<Attachment>({
    name: 'Attachment',
    tableName: 'attachments',
    columns: {
        id: { type: 'text', primary: true },
        taskId: { type: 'text', name: 'task_id' },
        filename: { type: 'text' },
        mime: { type: 'text' },
        size: { type: 'integer' },
        storageKey: { type: 'text', name: 'storage_key' },
        createdAt: { type: 'text', name: 'created_at' },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    indices: [
        { name: 'idx_attachments_task', columns: ['taskId', 'deletedAt'] },
    ],
    uniques: [
        { name: 'uq_attachments_storage_key', columns: ['storageKey'] },
    ],
})
