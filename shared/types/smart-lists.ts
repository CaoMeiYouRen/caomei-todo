import type { TaskDto } from './tasks'

export type SmartListKey = 'my-day' | 'important' | 'planned' | 'all' | 'completed'

export interface SmartListCounts {
    myDay: number
    important: number
    planned: number
    all: number
    completed: number
}

export interface SmartTaskDto extends TaskDto {
    listName: string
    listIcon: string | null
    listColor: string | null
}
