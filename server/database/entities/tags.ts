import { EntitySchema } from 'typeorm'

export interface Tag {
    id: string
    ownerId: string
    name: string
    color: string | null
    deletedAt: string | null
}

export interface TaskTag {
    taskId: string
    tagId: string
}

export const TagSchema = new EntitySchema<Tag>({
    name: 'Tag',
    tableName: 'tags',
    columns: {
        id: { type: 'text', primary: true },
        ownerId: { type: 'text', name: 'owner_id' },
        name: { type: 'text' },
        color: { type: 'text', nullable: true },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    uniques: [
        { name: 'uq_tags_owner_name', columns: ['ownerId', 'name'] },
    ],
    indices: [
        { name: 'idx_tags_owner', columns: ['ownerId'] },
    ],
})

export const TaskTagSchema = new EntitySchema<TaskTag>({
    name: 'TaskTag',
    tableName: 'task_tags',
    columns: {
        taskId: { type: 'text', name: 'task_id', primary: true },
        tagId: { type: 'text', name: 'tag_id', primary: true },
    },
    indices: [
        { name: 'idx_task_tags_tag', columns: ['tagId'] },
    ],
})
