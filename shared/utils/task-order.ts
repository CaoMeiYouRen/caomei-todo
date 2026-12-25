/**
 * 按“顶部添加”偏好插入新建任务：开启时放到最前，关闭时追加到末尾。
 * 同一 id 的既有项会被替换，避免同步刷新与本地新建交错时出现重复行。
 */
export function insertCreatedTask<T extends { id: string }>(tasks: T[], task: T, addToTop: boolean): T[] {
    const rest = tasks.filter((item) => item.id !== task.id)
    return addToTop ? [task, ...rest] : [...rest, task]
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
