import { EntitySchema } from 'typeorm'

export interface ListGroup {
    id: string
    ownerId: string
    name: string
    sortOrder: number
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface TodoList {
    id: string
    ownerId: string
    groupId: string | null
    name: string
    color: string | null
    icon: string | null
    sortOrder: number
    sortMode: string
    backgroundKey: string | null
    version: number
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export const ListGroupSchema = new EntitySchema<ListGroup>({
    name: 'ListGroup',
    tableName: 'list_groups',
    columns: {
        id: { type: 'text', primary: true },
        ownerId: { type: 'text', name: 'owner_id' },
        name: { type: 'text' },
        sortOrder: { type: 'integer', name: 'sort_order', default: 0 },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    indices: [
        { name: 'idx_list_groups_owner', columns: ['ownerId', 'deletedAt'] },
    ],
})

export const TodoListSchema = new EntitySchema<TodoList>({
    name: 'TodoList',
    tableName: 'lists',
    columns: {
        id: { type: 'text', primary: true },
        ownerId: { type: 'text', name: 'owner_id' },
        groupId: { type: 'text', name: 'group_id', nullable: true },
        name: { type: 'text' },
        color: { type: 'text', nullable: true },
        icon: { type: 'text', nullable: true },
        sortOrder: { type: 'integer', name: 'sort_order', default: 0 },
        sortMode: { type: 'text', name: 'sort_mode', default: 'manual' },
        backgroundKey: { type: 'text', name: 'background_key', nullable: true },
        version: { type: 'integer', default: 0 },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    indices: [
        { name: 'idx_lists_owner', columns: ['ownerId', 'deletedAt'] },
        { name: 'idx_lists_group', columns: ['groupId'] },
    ],
})
