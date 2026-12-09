/**
 * 按“顶部添加”偏好插入新建任务：开启时放到最前，关闭时追加到末尾。
 */
export function insertCreatedTask<T>(tasks: T[], task: T, addToTop: boolean): T[] {
    return addToTop ? [task, ...tasks] : [...tasks, task]
}
