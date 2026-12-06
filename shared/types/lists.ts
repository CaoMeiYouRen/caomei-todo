/**
 * 列表与分组 API 的跨端类型。
 */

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
    version: number
    totalTasks: number
    incompleteTasks: number
}

export interface ListsResponse {
    groups: TodoListGroup[]
    lists: TodoListSummary[]
}
