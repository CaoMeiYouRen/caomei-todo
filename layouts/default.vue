<template>
    <div class="app-shell">
        <a class="skip-link" href="#main-content">{{ t('common.skipToContent') }}</a>
        <aside class="app-sidebar" :aria-label="t('nav.sidebarAria')">
            <NuxtLink
                to="/"
                class="app-brand"
                :aria-label="t('nav.homeAria')"
            >
                <img
                    src="/brand/mark-96.png"
                    alt=""
                    class="app-brand__mark"
                    width="28"
                    height="28"
                >
                <span>caomei-todo</span>
            </NuxtLink>

            <SidebarMainNav section="primary" />

            <div class="sidebar-scroll">
                <SidebarLists class="app-sidebar-lists" />
                <SidebarMainNav section="secondary" />
            </div>

            <div class="sidebar-footer">
                <NuxtLink
                    to="/profile"
                    class="sidebar-link"
                    :class="{'sidebar-link--active': route.path.startsWith('/profile')}"
                >
                    <span aria-hidden="true">👤</span>
                    <span>{{ t('nav.profile') }}</span>
                </NuxtLink>
                <NuxtLink
                    to="/settings"
                    class="sidebar-link"
                    :class="{'sidebar-link--active': route.path.startsWith('/settings')}"
                >
                    <span aria-hidden="true">⚙</span>
                    <span>{{ t('nav.settings') }}</span>
                </NuxtLink>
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
                        :aria-label="t('nav.openNav')"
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
            </CaomeiNavBar>

            <div
                v-if="!online"
                class="offline-banner"
                role="status"
            >
                {{ t('offline.mode') }}
            </div>
            <div
                v-if="conflicts.length"
                class="offline-banner offline-banner--conflict"
                role="alert"
            >
                <span>{{ t('offline.conflicts', {count: conflicts.length}) }}</span>
                <button
                    type="button"
                    class="offline-banner__action"
                    @click="dismissConflicts"
                >
                    {{ t('common.knowIt') }}
                </button>
            </div>
            <div
                v-if="rejections.length"
                class="offline-banner offline-banner--conflict"
                role="alert"
            >
                <span>{{ t('offline.rejections', {count: rejections.length}) }}</span>
                <span v-if="unmappedRejectionCount" class="offline-banner__hint">
                    {{ t('offline.rejectionsUnmapped', {count: unmappedRejectionCount}) }}
                </span>
                <button
                    v-if="recoverableListIds.length"
                    type="button"
                    class="offline-banner__action"
                    @click="returnFromRejectedList"
                >
                    {{ t('offline.backToList') }}
                </button>
                <button
                    type="button"
                    class="offline-banner__action"
                    @click="dismissRejections"
                >
                    {{ t('common.knowIt') }}
                </button>
            </div>

            <main
                id="main-content"
                class="app-main"
                tabindex="-1"
            >
                <slot />
            </main>

            <CaomeiTabbar
                class="app-tabbar"
                :model-value="activeTab"
                :items="tabItems"
                fixed
                :label="t('nav.mainNav')"
                @update:model-value="onTabChange"
            />
        </div>

        <CaomeiDrawer
            v-model:open="drawerOpen"
            position="left"
            size="sm"
            :title="t('nav.navigation')"
        >
            <SidebarMainNav section="primary" @navigate="drawerOpen = false" />
            <SidebarLists class="drawer-lists" @navigate="drawerOpen = false" />
            <SidebarMainNav section="secondary" @navigate="drawerOpen = false" />
            <div class="drawer-footer">
                <NuxtLink
                    to="/profile"
                    class="sidebar-link"
                    :class="{'sidebar-link--active': route.path.startsWith('/profile')}"
                    @click="drawerOpen = false"
                >
                    <span aria-hidden="true">👤</span>
                    <span>{{ t('nav.profile') }}</span>
                </NuxtLink>
                <NuxtLink
                    to="/settings"
                    class="sidebar-link"
                    :class="{'sidebar-link--active': route.path.startsWith('/settings')}"
                    @click="drawerOpen = false"
                >
                    <span aria-hidden="true">⚙</span>
                    <span>{{ t('nav.settings') }}</span>
                </NuxtLink>
            </div>
        </CaomeiDrawer>

        <BackToTop />
    </div>
</template>

<script setup lang="ts">
import { recoverableListIds as collectRecoverableListIds } from '~/lib/offline-rejection'

const route = useRoute()
const { t } = useI18n({ useScope: 'global' })
const { user } = useAuth()
const { lists, refresh } = useLists()
const { refresh: refreshSmartCounts } = useSmartListCounts()
const {
    online,
    conflicts,
    rejections,
    revision,
    dismissConflicts,
    dismissRejections,
    discardOutboxForLists,
    start: startOfflineSync,
    stop: stopOfflineSync,
} = useOfflineSync()
const { settings: userSettings, refresh: refreshPreferences } = useUserPreferences()
const drawerOpen = ref(false)

const recoverableListIds = computed(() => collectRecoverableListIds(
    rejections.value,
    new Set(lists.value.map((item) => item.id)),
))
// 旧队列条目没有 listId，无法定位到具体列表：提示用户这些改动已在本机丢弃。
const unmappedRejectionCount = computed(() => rejections.value.filter((item) => !item.listId).length)

async function returnFromRejectedList(): Promise<void> {
    try {
        await discardOutboxForLists(recoverableListIds.value)
        await refresh(true)
    } finally {
        await navigateTo('/lists')
    }
}

watch(revision, () => {
    // 拒绝后的快照会移除已不可见的列表，必须强制刷新缓存。
    void refresh(true)
})

function focusableElements(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((element) => element.offsetParent !== null)
}

function resolveFocusTarget(backwards = false): HTMLElement | null {
    const sidebar = document.querySelector<HTMLElement>('.app-sidebar')
    const main = document.querySelector<HTMLElement>('#main-content')
    if (!main) {
        return null
    }
    const sidebarVisible = Boolean(sidebar && sidebar.offsetParent !== null)
    const inSidebar = Boolean(sidebar?.contains(document.activeElement))
    // 侧栏在 ≤1023px 隐藏时回落到主区，避免 F6 变成无事发生的死键。
    const root = sidebar && sidebarVisible ? (inSidebar ? main : sidebar) : main
    const targets = focusableElements(root)
    return (backwards ? targets.at(-1) : targets[0]) ?? root
}

function onShortcut(event: KeyboardEvent): void {
    if (!userSettings.value.shortcutsEnabled) {
        return
    }
    if (event.key === 'F6' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat) {
        const target = resolveFocusTarget(event.shiftKey)
        if (!target) {
            return
        }
        event.preventDefault()
        target.focus()
        return
    }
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
    await Promise.all([refresh(), refreshSmartCounts(), refreshPreferences()])
}

const tabItems = computed(() => [
    { value: '/', label: t('nav.myDay') },
    { value: '/lists', label: t('nav.listsShort') },
    { value: '/search', label: t('nav.search') },
    { value: '/settings', label: t('nav.settings') },
])

const pageTitle = usePageTitle()

const activeTab = computed(() => {
    if (route.path.startsWith('/lists') || route.path.startsWith('/tasks')) {
        return '/lists'
    }
    if (route.path.startsWith('/smart/') || route.path.startsWith('/trash')) {
        return ''
    }
    if (route.path.startsWith('/profile')) {
        return '/settings'
    }
    return ['/', '/lists', '/search', '/settings'].includes(route.path) ? route.path : '/'
})

async function onTabChange(value: string | number | undefined): Promise<void> {
    if (typeof value === 'string' && value !== route.path) {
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
    position: sticky;
    top: 0;
    display: flex;
    width: 264px;
    height: 100dvh;
    flex: 0 0 264px;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
    padding: 16px 12px;
    border-right: 1px solid var(--caomei-color-border);
    background: var(--caomei-color-bg-elevated);
}

// 主列表与更多导航共享剩余高度并整体滚动；页脚始终固定在底部，不挤压、不覆盖。
.sidebar-scroll {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    overflow: hidden auto;
    padding: 2px 4px 2px 0;
    margin-right: -4px;
    overscroll-behavior: contain;
    scrollbar-width: thin;
}

.sidebar-scroll::-webkit-scrollbar {
    width: 8px;
}

.sidebar-scroll::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: var(--caomei-color-border);
}

.sidebar-scroll > * {
    flex: 0 0 auto;
}

.app-sidebar-lists {
    min-height: 0;
    flex: 0 0 auto;
}

.drawer-lists {
    margin-top: 8px;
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

.offline-banner__hint {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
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
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    gap: 8px;
    padding: 0 8px;
    color: var(--caomei-color-text);
    font-size: 16px;
    font-weight: 600;
    text-decoration: none;
}

.app-brand__mark {
    width: 28px;
    height: 28px;
    flex: 0 0 28px;
}

.sidebar-footer,
.drawer-footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: auto;
}

.sidebar-footer {
    flex: 0 0 auto;
    gap: 4px;
    padding-top: 8px;
    border-top: 1px solid var(--caomei-color-border);
}

.drawer-footer {
    position: sticky;
    bottom: 0;
    z-index: 1;
    margin-top: 16px;
    padding: 8px 0 calc(8px + var(--caomei-safe-area-bottom));
    border-top: 1px solid var(--caomei-color-border);
    background: var(--caomei-color-bg-elevated);
}

.sidebar-link {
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

.sidebar-link:hover,
.sidebar-link--active {
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
}

.sidebar-link:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -2px;
}

.sidebar-link--active {
    font-weight: 600;
}

@media (width >= 1024px) {
    .sidebar-link {
        min-height: 40px;
        padding: 4px 10px;
        font-size: 14px;
    }

    .sidebar-footer {
        gap: 4px;
    }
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

.app-main:focus {
    // 鼠标点击导航后浏览器会把焦点交接到主区，这里不应出现整块描边。
    outline: none;
}

/* 键盘用户（跳转到主内容）仍需要可见焦点。 */
.app-main:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -2px;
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
