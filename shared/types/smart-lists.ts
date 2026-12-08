import type { TaskDto } from './tasks'

export type SmartListKey = 'my-day' | 'important' | 'planned' | 'assigned' | 'all' | 'completed'

export interface SmartListCounts {
    myDay: number
    important: number
    planned: number
    assigned: number
    all: number
    completed: number
}

export interface SmartTaskDto extends TaskDto {
    listName: string
    listIcon: string | null
    listColor: string | null
}
