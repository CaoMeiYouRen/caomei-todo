/**
 * 列表与分组 API 的跨端类型。
 */

export type ListSortMode = 'manual' | 'due' | 'importance' | 'alpha' | 'created'

/** 列表级角色：owner 由 lists.owner_id 决定，不可转让；editor 可写，viewer 只读。 */
export type ListRole = 'owner' | 'editor' | 'viewer'

/** 可授予共享成员的角色；owner 只能由列表创建者持有。 */
export type ListShareRole = Exclude<ListRole, 'owner'>

export interface ListMemberDto {
    userId: string
    name: string | null
    email: string | null
    role: ListRole
    createdAt: string
}

export interface ListActivityDto {
    id: string
    actorId: string | null
    actorName: string | null
    action: string
    entity: string
    entityId: string | null
    at: string
}

export interface ListInviteDto {
    id: string
    role: ListShareRole
    createdBy: string
    expiresAt: string | null
    revokedAt: string | null
    usedAt: string | null
    createdAt: string
}

export interface TodoListGroup {
    id: string
    name: string
    sortOrder: number
}

export interface TodoListSummary {
    id: string
    name: string
    role: ListRole
    memberCount: number
    color: string | null
    icon: string | null
    groupId: string | null
    sortOrder: number
    sortMode: ListSortMode
    backgroundKey: string | null
    version: number
    totalTasks: number
    incompleteTasks: number
}

export interface ListsResponse {
    groups: TodoListGroup[]
    lists: TodoListSummary[]
}
