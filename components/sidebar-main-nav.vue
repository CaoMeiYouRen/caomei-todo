<template>
    <nav
        class="main-nav"
        :class="`main-nav--${section}`"
        :aria-label="section === 'secondary' ? t('nav.more') : t('smart.aria')"
    >
        <template v-if="showPrimary">
            <NuxtLink
                v-for="item in smartItems"
                :key="item.to"
                :to="item.to"
                class="main-nav__link"
                :class="{'main-nav__link--active': isActive(item.to)}"
                :aria-current="isActive(item.to) ? 'page' : undefined"
                :title="t(item.labelKey)"
                @click="emit('navigate')"
            >
                <span class="main-nav__icon" aria-hidden="true">
                    <SidebarIcon :name="item.icon" />
                </span>
                <span class="main-nav__label">{{ t(item.labelKey) }}</span>
                <span v-if="item.count > 0" class="main-nav__count">{{ item.count }}</span>
            </NuxtLink>
        </template>

        <div
            v-if="section === 'all'"
            class="main-nav__divider"
            role="presentation"
        />

        <template v-if="showSecondary">
            <span
                v-if="section === 'secondary'"
                class="main-nav__section-label"
                aria-hidden="true"
            >{{ t('nav.more') }}</span>
            <NuxtLink
                v-for="item in utilityItems"
                :key="item.to"
                :to="item.to"
                class="main-nav__link"
                :class="{'main-nav__link--active': isActive(item.to)}"
                :aria-current="isActive(item.to) ? 'page' : undefined"
                :title="t(item.labelKey)"
                @click="emit('navigate')"
            >
                <span class="main-nav__icon" aria-hidden="true">
                    <SidebarIcon :name="item.icon" />
                </span>
                <span class="main-nav__label">{{ t(item.labelKey) }}</span>
            </NuxtLink>
        </template>
    </nav>
</template>

<script setup lang="ts">
import type { SidebarIconName } from '~~/shared/types/sidebar'
import { isMainNavActive } from '~~/shared/utils/navigation'

const props = withDefaults(defineProps<{
    section?: 'all' | 'primary' | 'secondary'
}>(), {
    section: 'all',
})

const showPrimary = computed(() => props.section !== 'secondary')
const showSecondary = computed(() => props.section !== 'primary')

const emit = defineEmits<{
    navigate: []
}>()

const route = useRoute()
const { t } = useI18n({ useScope: 'global' })
const { counts } = useSmartListCounts()

interface MainNavItem {
    to: string
    labelKey: string
    icon: SidebarIconName
    count: number
}

const smartItems = computed<MainNavItem[]>(() => [
    { to: '/', labelKey: 'nav.myDay', icon: 'sun', count: counts.value.myDay },
    { to: '/smart/important', labelKey: 'nav.important', icon: 'star', count: counts.value.important },
    { to: '/smart/planned', labelKey: 'nav.planned', icon: 'calendar', count: counts.value.planned },
    { to: '/smart/assigned', labelKey: 'nav.assigned', icon: 'user-check', count: counts.value.assigned },
    { to: '/smart/all', labelKey: 'nav.all', icon: 'list-checks', count: counts.value.all },
    { to: '/smart/completed', labelKey: 'nav.completed', icon: 'circle-check', count: counts.value.completed },
])

const utilityItems: MainNavItem[] = [
    { to: '/calendar', labelKey: 'nav.calendar', icon: 'calendar', count: 0 },
    { to: '/ai/review', labelKey: 'nav.aiReview', icon: 'sparkles', count: 0 },
    { to: '/lists', labelKey: 'nav.lists', icon: 'list', count: 0 },
    { to: '/search', labelKey: 'nav.search', icon: 'search', count: 0 },
    { to: '/trash', labelKey: 'nav.trash', icon: 'trash', count: 0 },
]

function isActive(path: string): boolean {
    return isMainNavActive(path, route.path)
}
</script>

<style scoped lang="scss">
.main-nav {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
}

.main-nav__section-label {
    padding: 4px 12px 2px;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
}

.main-nav__link {
    display: flex;
    min-width: 0;
    min-height: var(--app-sidebar-item-min-height);
    align-items: center;
    gap: var(--app-sidebar-item-gap);
    padding: var(--app-sidebar-item-padding-block) var(--app-sidebar-item-padding-inline);
    border-radius: var(--caomei-radius-md);
    color: var(--caomei-color-text-muted);
    font-size: var(--app-sidebar-item-font-size);
    line-height: 1.4;
    text-decoration: none;
}

.main-nav__link:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -2px;
}

.main-nav__link:hover,
.main-nav__link--active {
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
}

.main-nav__link--active {
    font-weight: 600;
}

.main-nav__icon {
    display: inline-flex;
    width: var(--app-sidebar-icon-size);
    height: var(--app-sidebar-icon-size);
    flex: 0 0 var(--app-sidebar-icon-size);
    align-items: center;
    justify-content: center;
    color: currentcolor;
}

.main-nav__label {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.main-nav__count {
    display: inline-flex;
    min-width: 20px;
    height: 20px;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    line-height: 1;
}

.main-nav__link:hover .main-nav__count,
.main-nav__link--active .main-nav__count {
    background: var(--caomei-color-bg-elevated);
}

.main-nav__divider {
    height: 1px;
    margin: 6px 8px;
    background: var(--caomei-color-border);
}

@media (width >= 1024px) {
    .main-nav__section-label {
        padding: 2px var(--app-sidebar-item-padding-inline);
    }
}
</style>
