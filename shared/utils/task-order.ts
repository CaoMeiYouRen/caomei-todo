/**
 * 按“顶部添加”偏好插入新建任务：开启时放到最前，关闭时追加到末尾。
 */
export function insertCreatedTask<T>(tasks: T[], task: T, addToTop: boolean): T[] {
    return addToTop ? [task, ...tasks] : [...tasks, task]
}

/**
 * 按“星标置顶”偏好稳定分组：已加星任务在前，组内保持传入顺序。
 * 关闭时原样返回，调用方继续使用 sortMode 的服务端顺序。
 */
export function pinImportantTasks<T extends { importance: number }>(tasks: T[], enabled: boolean): T[] {
    if (!enabled) {
        return tasks
    }
    const important: T[] = []
    const rest: T[] = []
    for (const task of tasks) {
        if (task.importance > 0) {
            important.push(task)
        } else {
            rest.push(task)
        }
    }
    return [...important, ...rest]
}
