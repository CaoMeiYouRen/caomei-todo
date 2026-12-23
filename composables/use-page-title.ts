const TITLES: Record<string, Record<string, string>> = {
    'zh-CN': {
        '/': '我的一天',
        '/lists': '列表',
        '/search': '搜索',
        '/settings': '设置',
        '/profile': '个人中心',
        '/smart/my-day': '我的一天',
        '/smart/important': '重要',
        '/smart/planned': '已计划',
        '/smart/assigned': '分配给我',
        '/smart/all': '全部任务',
        '/smart/completed': '已完成',
        '/trash': '回收站',
        '/calendar': '日历',
        '/ai/review': 'AI 验收',
        '/styleguide': '视觉基线',
        '/login': '登录',
        '/register': '注册',
        '/offline': '离线',
        taskDetail: '任务详情',
        taskCreate: '新建任务',
        listFallback: '列表',
    },
    'en-US': {
        '/': 'My Day',
        '/lists': 'Lists',
        '/search': 'Search',
        '/settings': 'Settings',
        '/profile': 'Profile',
        '/smart/my-day': 'My Day',
        '/smart/important': 'Important',
        '/smart/planned': 'Planned',
        '/smart/assigned': 'Assigned to me',
        '/smart/all': 'All tasks',
        '/smart/completed': 'Completed',
        '/trash': 'Trash',
        '/calendar': 'Calendar',
        '/ai/review': 'AI review',
        '/styleguide': 'Style guide',
        '/login': 'Login',
        '/register': 'Register',
        '/offline': 'Offline',
        taskDetail: 'Task details',
        taskCreate: 'New task',
        listFallback: 'List',
    },
}

/**
 * 全站标题与 html lang；默认布局与 auth 布局共用。
 */
export function usePageTitle() {
    const route = useRoute()
    const { lists } = useLists()
    const { locale } = useI18n({ useScope: 'global' })
    const pageTitle = computed(() => {
        const titles = TITLES[locale.value] ?? TITLES['zh-CN']!
        if (route.path === '/tasks/new') {
            return titles.taskCreate
        }
        if (route.path.startsWith('/tasks/')) {
            return titles.taskDetail
        }
        if (route.path.startsWith('/lists/')) {
            const id = typeof route.params.id === 'string' ? route.params.id : ''
            return lists.value.find((list) => list.id === id)?.name ?? titles.listFallback
        }
        return titles[route.path] ?? 'caomei-todo'
    })
    useHead(() => ({
        htmlAttrs: { lang: locale.value },
        title: pageTitle.value === 'caomei-todo' ? pageTitle.value : `${pageTitle.value} · caomei-todo`,
    }))
    return pageTitle
}
