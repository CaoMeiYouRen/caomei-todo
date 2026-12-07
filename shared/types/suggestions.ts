export type MyDaySuggestionReason = 'overdue' | 'due-today' | 'important' | 'yesterday'

export interface MyDaySuggestionDto {
    taskId: string
    title: string
    listName: string
    dueAt: string | null
    importance: number
    reason: MyDaySuggestionReason
}

export interface MyDaySuggestionResponse {
    today: string
    tz: string
    suggestions: MyDaySuggestionDto[]
}

export const MY_DAY_SUGGESTION_LABELS: Record<MyDaySuggestionReason, string> = {
    overdue: '已逾期',
    'due-today': '今天到期',
    important: '重要',
    yesterday: '昨日未完成',
}
