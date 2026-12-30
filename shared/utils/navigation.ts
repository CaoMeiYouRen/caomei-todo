function normalizePath(value: string): string {
    const withoutQuery = value.split(/[?#]/, 1)[0] || '/'
    if (withoutQuery.length <= 1) {
        return withoutQuery || '/'
    }
    return withoutQuery.replace(/\/+$/, '') || '/'
}

/**
 * 侧边栏主导航激活态：'/' 仅首页；'/lists' 仅列表管理（不能匹配 /lists/:id 自定义列表）；
 * 其余入口按自身路径或子路径匹配，保证同一路径只激活一个入口。
 */
export function isMainNavActive(path: string, currentPath: string): boolean {
    const target = normalizePath(path)
    const current = normalizePath(currentPath)
    if (target === '/') {
        return current === '/'
    }
    if (target === '/lists') {
        return current === '/lists'
    }
    return current === target || current.startsWith(`${target}/`)
}

/**
 * 我的列表激活态：仅匹配 /lists/:id（含子路径），不匹配列表管理页或其他路由的 id 参数。
 */
export function isListNavActive(currentPath: string, listId: string): boolean {
    if (!listId) {
        return false
    }
    const current = normalizePath(currentPath)
    const target = `/lists/${listId}`
    return current === target || current.startsWith(`${target}/`)
}
