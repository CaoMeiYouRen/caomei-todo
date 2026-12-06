import type { SmartTaskDto } from './smart-lists'
import type { TodoListSummary } from './lists'

export interface SearchResponse {
    tasks: SmartTaskDto[]
    lists: TodoListSummary[]
}
