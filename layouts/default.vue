<template>
    <div class="app-shell">
        <aside class="app-sidebar" aria-label="侧边栏">
            <NuxtLink to="/" class="app-brand">🍓 caomei-todo</NuxtLink>

            <SidebarMainNav />

            <SidebarLists class="app-sidebar-lists" />

            <div class="sidebar-footer">
                <NuxtLink
                    to="/settings"
                    class="sidebar-settings"
                    :class="{'sidebar-settings--active': route.path.startsWith('/settings')}"
                >
                    <span aria-hidden="true">⚙</span>
                    <span>设置</span>
                </NuxtLink>
                <CaomeiButton
                    size="sm"
                    variant="ghost"
                    block
                    @click="cycleMode"
                >
                    主题：{{ labels[mode] }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="user"
                    size="sm"
                    variant="ghost"
                    block
                    @click="logout"
                >
                    退出（{{ user.name || user.email }}）
                </CaomeiButton>
            </div>
        </aside>

        <div class="app-body">
            <CaomeiNavBar
                class="app-mobile-nav"
                :title="pageTitle"
                :back="false"
                sticky
            >
                <template #start>
                    <button
                        type="button"
                        class="mobile-menu-button"
                        aria-label="打开导航"
                        @click="drawerOpen = true"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            width="20"
                            height="20"
                            aria-hidden="true"
                        >
                            <path
                                d="M4 7h16M4 12h16M4 17h16"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                            />
                        </svg>
                    </button>
                </template>
                <template #end>
                    <CaomeiButton
                        size="sm"
                        variant="ghost"
                        aria-label="更多操作"
                        @click="sheetOpen = true"
                    >
                        更多
                    </CaomeiButton>
                </template>
            </CaomeiNavBar>

            <div
                v-if="!online"
                class="offline-banner"
                role="status"
            >
                离线模式：改动会先保存在本机，联网后自动同步。
            </div>
            <div
                v-if="conflicts.length"
                class="offline-banner offline-banner--conflict"
                role="alert"
            >
                <span>{{ conflicts.length }} 条离线改动因版本冲突未应用，已采用服务端版本。</span>
                <button
                    type="button"
                    class="offline-banner__action"
                    @click="dismissConflicts"
                >
                    知道了
                </button>
            </div>

            <main class="app-main">
                <slot />
            </main>

            <CaomeiTabbar
                class="app-tabbar"
                :model-value="activeTab"
                :items="tabItems"
                fixed
                label="主导航"
                @update:model-value="onTabChange"
            />
        </div>

        <CaomeiDrawer
            v-model:open="drawerOpen"
            position="left"
            size="sm"
            title="导航"
        >
            <SidebarMainNav @navigate="drawerOpen = false" />
            <SidebarLists class="drawer-lists" @navigate="drawerOpen = false" />
            <div class="drawer-footer">
                <NuxtLink
                    to="/settings"
                    class="sidebar-settings"
                    :class="{'sidebar-settings--active': route.path.startsWith('/settings')}"
                    @click="drawerOpen = false"
                >
                    <span aria-hidden="true">⚙</span>
                    <span>设置</span>
                </NuxtLink>
                <CaomeiButton
                    size="sm"
                    variant="ghost"
                    block
                    @click="cycleMode"
                >
                    主题：{{ labels[mode] }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="user"
                    size="sm"
                    variant="ghost"
                    block
                    @click="logout"
                >
                    退出（{{ user.name || user.email }}）
                </CaomeiButton>
            </div>
        </CaomeiDrawer>

        <CaomeiActionSheet
            v-model:open="sheetOpen"
            title="更多"
            :groups="sheetGroups"
            @select="onSheetSelect"
        />
    </div>
</template>

<script setup lang="ts">
const route = useRoute()
const { mode, labels, cycleMode } = useAppTheme()
const { user, logout } = useAuth()
const { lists, refresh } = useLists()
const { refresh: refreshSmartCounts } = useSmartListCounts()
const { online, conflicts, dismissConflicts, start: startOfflineSync, stop: stopOfflineSync } = useOfflineSync()
const sheetOpen = ref(false)
const drawerOpen = ref(false)

function onShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    const typing = target?.tagName === 'INPUT'
        || target?.tagName === 'TEXTAREA'
        || target?.tagName === 'SELECT'
        || target?.isContentEditable
    if (typing) {
        return
    }
    if (event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        window.dispatchEvent(new CustomEvent('caomei:focus-add'))
        return
    }
    if (event.altKey && event.key.toLowerCase() === 'l') {
        event.preventDefault()
        void navigateTo('/lists')
        return
    }
    if (event.altKey && event.key.toLowerCase() === 'm') {
        event.preventDefault()
        void navigateTo('/')
        return
    }
    if (event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void navigateTo('/search')
        return
    }
    if (event.key === '/') {
        event.preventDefault()
        void navigateTo('/search')
    }
}

onMounted(() => {
    startOfflineSync()
    window.addEventListener('keydown', onShortcut)
})

onBeforeUnmount(() => {
    stopOfflineSync()
    window.removeEventListener('keydown', onShortcut)
})

if (user.value) {
    await Promise.all([refresh(), refreshSmartCounts()])
}

const tabItems = [
    { value: '/', label: '我的一天' },
    { value: '/lists', label: '列表' },
    { value: '/search', label: '搜索' },
    { value: '/settings', label: '设置' },
]

const pageTitles: Record<string, string> = {
    '/': '我的一天',
    '/lists': '列表',
    '/search': '搜索',
    '/settings': '设置',
    '/smart/my-day': '我的一天',
    '/smart/important': '重要',
    '/smart/planned': '已计划',
    '/smart/all': '全部任务',
    '/smart/completed': '已完成',
    '/trash': '回收站',
}

const pageTitle = computed(() => {
    if (route.path.startsWith('/tasks/')) {
        return '任务详情'
    }
    if (route.path.startsWith('/lists/')) {
        const id = typeof route.params.id === 'string' ? route.params.id : ''
        return lists.value.find((list) => list.id === id)?.name ?? '列表'
    }
    return pageTitles[route.path] ?? 'caomei-todo'
})

const activeTab = computed(() => {
    if (route.path.startsWith('/lists') || route.path.startsWith('/tasks')) {
        return '/lists'
    }
    if (route.path.startsWith('/smart/') || route.path.startsWith('/trash')) {
        return ''
    }
    return pageTitles[route.path] ? route.path : '/'
})

async function onTabChange(value: string | number | undefined): Promise<void> {
    if (typeof value === 'string' && value !== route.path) {
        await navigateTo(value)
    }
}

const sheetGroups = computed(() => [{
    items: [
        { label: `主题：${labels[mode.value]}`, value: 'theme' },
        { label: '设置', value: '/settings' },
        { label: '退出', value: 'logout', danger: true },
    ],
}])

async function onSheetSelect(value: string | number | undefined): Promise<void> {
    sheetOpen.value = false
    if (value === 'theme') {
        cycleMode()
        return
    }
    if (value === 'logout') {
        await logout()
        return
    }
    if (typeof value === 'string') {
        await navigateTo(value)
    }
}
</script>

<style scoped lang="scss">
.app-shell {
    display: flex;
    min-height: 100dvh;
    flex-direction: row;
    background: var(--caomei-color-bg);
}

.app-sidebar {
    display: flex;
    width: 264px;
    flex: 0 0 264px;
    flex-direction: column;
    gap: 16px;
    padding: 20px 16px;
    border-right: 1px solid var(--caomei-color-border);
    background: var(--caomei-color-bg-elevated);
}

.app-sidebar-lists {
    min-height: 0;
    flex: 1;
}

.drawer-lists {
    margin-top: 16px;
}

.offline-banner {
    padding: 8px 16px;
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    text-align: center;
}

.offline-banner--conflict {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: var(--caomei-color-danger);
}

.offline-banner__action {
    min-height: 36px;
    padding: 4px 12px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
}

.mobile-menu-button {
    display: inline-flex;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
    cursor: pointer;
}

.mobile-menu-button:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 2px;
}

.app-brand {
    padding: 0 8px;
    color: var(--caomei-color-text);
    font-size: 16px;
    font-weight: 600;
    text-decoration: none;
}

.sidebar-footer,
.drawer-footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: auto;
}

.sidebar-settings {
    display: flex;
    min-height: 44px;
    align-items: center;
    gap: 10px;
    padding: 6px 12px;
    border-radius: var(--caomei-radius-md);
    color: var(--caomei-color-text-muted);
    font-size: 15px;
    text-decoration: none;
}

.sidebar-settings:hover,
.sidebar-settings--active {
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
}

.sidebar-settings--active {
    font-weight: 600;
}

.app-body {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
}

.app-main {
    min-width: 0;
    flex: 1;
}

.app-mobile-nav,
.app-tabbar {
    display: none;
}

@media (width <= 1023px) {
    .app-sidebar {
        display: none;
    }

    .app-mobile-nav {
        display: flex;
    }

    .app-tabbar {
        display: flex;
    }

    .app-tabbar :deep(.caomei-tabbar__list) {
        width: 100%;
    }

    .app-main {
        padding-bottom: calc(64px + var(--caomei-safe-area-bottom));
    }

    .task-page {
        padding-bottom: calc(80px + var(--caomei-safe-area-bottom));
    }
}
</style>
