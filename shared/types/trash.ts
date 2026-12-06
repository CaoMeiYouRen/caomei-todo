export interface TrashTask {
    id: string
    title: string
    listId: string
    listName: string
    listDeleted: boolean
    deletedAt: string
}

export interface TrashList {
    id: string
    name: string
    icon: string | null
    taskCount: number
    deletedAt: string
}

export interface TrashResponse {
    tasks: TrashTask[]
    lists: TrashList[]
    totalTasks: number
    totalLists: number
    limit: number
    offset: number
}
