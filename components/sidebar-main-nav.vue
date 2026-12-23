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
                <span class="main-nav__icon" aria-hidden="true">{{ item.icon }}</span>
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
                <span class="main-nav__icon" aria-hidden="true">{{ item.icon }}</span>
                <span class="main-nav__label">{{ t(item.labelKey) }}</span>
            </NuxtLink>
        </template>
    </nav>
</template>

<script setup lang="ts">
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

const smartItems = computed(() => [
    { to: '/', labelKey: 'nav.myDay', icon: '☀', count: counts.value.myDay },
    { to: '/smart/important', labelKey: 'nav.important', icon: '★', count: counts.value.important },
    { to: '/smart/planned', labelKey: 'nav.planned', icon: '◷', count: counts.value.planned },
    { to: '/smart/assigned', labelKey: 'nav.assigned', icon: '👤', count: counts.value.assigned },
    { to: '/smart/all', labelKey: 'nav.all', icon: '≡', count: counts.value.all },
    { to: '/smart/completed', labelKey: 'nav.completed', icon: '✓', count: counts.value.completed },
])

const utilityItems = [
    { to: '/calendar', labelKey: 'nav.calendar', icon: '▦', count: 0 },
    { to: '/ai/review', labelKey: 'nav.aiReview', icon: '🤖', count: 0 },
    { to: '/lists', labelKey: 'nav.lists', icon: '▤', count: 0 },
    { to: '/search', labelKey: 'nav.search', icon: '⌕', count: 0 },
    { to: '/trash', labelKey: 'nav.trash', icon: '♻', count: 0 },
]

function isActive(path: string): boolean {
    if (path === '/') {
        return route.path === '/'
    }
    if (path === '/lists') {
        return route.path.startsWith('/lists')
    }
    if (path === '/search') {
        return route.path.startsWith('/search')
    }
    if (path === '/trash') {
        return route.path.startsWith('/trash')
    }
    if (path === '/calendar') {
        return route.path.startsWith('/calendar')
    }
    if (path === '/ai/review') {
        return route.path.startsWith('/ai/review')
    }
    return route.path === path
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
    min-height: 44px;
    align-items: center;
    gap: 10px;
    padding: 6px 12px;
    border-radius: var(--caomei-radius-md);
    color: var(--caomei-color-text-muted);
    font-size: 15px;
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
    width: 20px;
    flex: 0 0 20px;
    color: var(--caomei-color-text-muted);
    text-align: center;
}

.main-nav__label {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.main-nav__count {
    min-width: 20px;
    flex: 0 0 auto;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    line-height: 20px;
    text-align: center;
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
    .main-nav__link {
        min-height: 36px;
        gap: 8px;
        padding: 4px 10px;
        font-size: 14px;
    }

    .main-nav__icon {
        width: 18px;
        flex-basis: 18px;
    }

    .main-nav__count {
        min-width: 18px;
        padding: 0 5px;
        font-size: 11px;
        line-height: 18px;
    }

    .main-nav__section-label {
        padding: 2px 10px;
    }
}
</style>
