import {
    DEFAULT_TASK_RETURN_PATH,
    normalizeTaskReturnPath,
    shouldUseHistoryBack,
    sourcePathFromFullPath,
    taskCreateLocation,
    taskDetailLocation,
    type TaskCreateNavigationOptions,
} from '~~/shared/navigation/return'

/**
 * 任务相关路由的统一来源感知导航：
 * 进入详情 / 完整创建时把当前页面 fullPath 写入 `from`，返回按钮优先 history.back，
 * 深链或刷新无匹配历史时回退并 replace 到来源页，避免返回固定 /lists 或产生返回循环。
 */
export function useTaskNavigation() {
    const route = useRoute()
    const router = useRouter()

    function currentSourcePath(): string {
        return sourcePathFromFullPath(route.fullPath)
    }

    function currentReturnTo(fallback = DEFAULT_TASK_RETURN_PATH): string {
        return normalizeTaskReturnPath(route.query.from, fallback)
    }

    function detailLocation(taskId: string, returnTo = currentSourcePath()) {
        return taskDetailLocation(taskId, returnTo)
    }

    function createLocation(options: Omit<TaskCreateNavigationOptions, 'returnTo'> & { returnTo?: string }) {
        return taskCreateLocation({
            ...options,
            returnTo: options.returnTo ?? currentSourcePath(),
        })
    }

    async function openTaskDetail(taskId: string, options: { from?: string } = {}): Promise<void> {
        await navigateTo(detailLocation(taskId, options.from ?? currentSourcePath()))
    }

    async function openTaskCreate(options: Omit<TaskCreateNavigationOptions, 'returnTo'> & { returnTo?: string } = {}): Promise<void> {
        await navigateTo(createLocation(options))
    }

    async function navigateBack(options: { fallback?: string } = {}): Promise<void> {
        const target = currentReturnTo(options.fallback ?? DEFAULT_TASK_RETURN_PATH)
        if (import.meta.client && typeof window.history.state?.back === 'string'
            && shouldUseHistoryBack(window.history.state.back, target)) {
            router.back()
            return
        }
        await router.replace(target)
    }

    return {
        returnTo: computed(() => currentReturnTo()),
        currentSourcePath,
        currentReturnTo,
        detailLocation,
        createLocation,
        openTaskDetail,
        openTaskCreate,
        navigateBack,
    }
}
