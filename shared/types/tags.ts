export interface TagDto {
    id: string
    name: string
    color: string | null
    taskCount: number
}

export interface TagsResponse {
    tags: TagDto[]
}
