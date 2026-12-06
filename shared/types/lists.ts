/**
 * 列表与分组 API 的跨端类型。
 */

export type ListSortMode = 'manual' | 'due' | 'importance' | 'alpha' | 'created'

export interface TodoListGroup {
    id: string
    name: string
    sortOrder: number
}

export interface TodoListSummary {
    id: string
    name: string
    color: string | null
    icon: string | null
    groupId: string | null
    sortOrder: number
    sortMode: ListSortMode
    version: number
    totalTasks: number
    incompleteTasks: number
}

export interface ListsResponse {
    groups: TodoListGroup[]
    lists: TodoListSummary[]
}
