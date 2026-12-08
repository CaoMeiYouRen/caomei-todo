import { offlineDb } from './offline-db'
import type { SmartListCounts, SmartListKey, SmartTaskDto } from '~~/shared/types/smart-lists'
import type { TodoListSummary } from '~~/shared/types/lists'
import type { TaskDto } from '~~/shared/types/tasks'

function compareTasks(mode: string, left: TaskDto, right: TaskDto): number {
    switch (mode) {
        case 'due':
            if (left.dueAt === null && right.dueAt !== null) {
                return 1
            }
            if (left.dueAt !== null && right.dueAt === null) {
                return -1
            }
            return (left.dueAt ?? '').localeCompare(right.dueAt ?? '') || left.sortOrder - right.sortOrder
        case 'importance':
            return right.importance - left.importance || left.sortOrder - right.sortOrder
        case 'alpha':
            return left.title.localeCompare(right.title)
        case 'created':
            return right.createdAt.localeCompare(left.createdAt)
        default:
            return left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt)
    }
}

export async function readLocalLists(): Promise<TodoListSummary[]> {
    const [lists, tasks] = await Promise.all([
        offlineDb.lists.toArray(),
        offlineDb.tasks.toArray(),
    ])
    return lists
        .map((list) => {
            const listTasks = tasks.filter((task) => task.listId === list.id)
            return {
                ...list,
                totalTasks: listTasks.length,
                incompleteTasks: listTasks.filter((task) => task.status !== 'done' && task.status !== 'cancelled').length,
            }
        })
        .sort((left, right) => left.sortOrder - right.sortOrder)
}

export async function readLocalTasks(listId: string): Promise<TaskDto[]> {
    const [tasks, list] = await Promise.all([
        offlineDb.tasks.where('listId').equals(listId).toArray(),
        offlineDb.lists.get(listId),
    ])
    return tasks.sort((left, right) => compareTasks(list?.sortMode ?? 'manual', left, right))
}

export async function readLocalSmartTasks(view: SmartListKey, today: string, userId?: string | null): Promise<SmartTaskDto[]> {
    const [lists, tasks] = await Promise.all([
        offlineDb.lists.toArray(),
        offlineDb.tasks.toArray(),
    ])
    const listMap = new Map(lists.map((list) => [list.id, list]))
    const visible = tasks.filter((task) => listMap.has(task.listId))
    const withList = visible.map((task) => {
        const list = listMap.get(task.listId)
        return {
            ...task,
            listName: list?.name ?? '',
            listIcon: list?.icon ?? null,
            listColor: list?.color ?? null,
        }
    })
    const filtered = withList.filter((task) => {
        switch (view) {
            case 'my-day':
                return task.myDayOn === today
            case 'important':
                return task.importance > 0
            case 'planned':
                return task.dueAt !== null
            case 'assigned':
                return Boolean(userId) && task.assigneeType === 'user' && task.assigneeId === userId
            case 'completed':
                return task.status === 'done' || task.status === 'cancelled'
            default:
                return true
        }
    })
    if (view === 'planned') {
        filtered.sort((left, right) => (left.dueAt ?? '').localeCompare(right.dueAt ?? ''))
    } else if (view === 'completed') {
        filtered.sort((left, right) => (right.completedAt ?? '').localeCompare(left.completedAt ?? ''))
    } else {
        filtered.sort((left, right) => left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt))
    }
    if (view === 'assigned') {
        return filtered.toSorted((left, right) => {
            const leftDue = left.dueAt ?? '9999'
            const rightDue = right.dueAt ?? '9999'
            return leftDue.localeCompare(rightDue)
                || right.importance - left.importance
                || left.sortOrder - right.sortOrder
        })
    }
    return filtered
}

export async function readLocalSmartCounts(today: string, userId?: string | null): Promise<SmartListCounts> {
    const [lists, tasks] = await Promise.all([
        offlineDb.lists.toArray(),
        offlineDb.tasks.toArray(),
    ])
    const visible = tasks.filter((task) => lists.some((list) => list.id === task.listId))
    const active = visible.filter((task) => task.status !== 'done' && task.status !== 'cancelled')
    return {
        myDay: active.filter((task) => task.myDayOn === today).length,
        important: active.filter((task) => task.importance > 0).length,
        planned: active.filter((task) => task.dueAt !== null).length,
        assigned: userId
            ? active.filter((task) => task.assigneeType === 'user' && task.assigneeId === userId).length
            : 0,
        all: active.length,
        completed: visible.filter((task) => task.status === 'done' || task.status === 'cancelled').length,
    }
}
