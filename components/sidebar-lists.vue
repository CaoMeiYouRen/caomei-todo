<template>
    <div class="sidebar-lists">
        <div class="sidebar-lists__header">
            <span class="sidebar-lists__title">{{ t('nav.myLists') }}</span>
        </div>

        <p
            v-if="error"
            class="sidebar-lists__error"
            role="alert"
        >
            {{ error }}
        </p>

        <nav class="sidebar-lists__nav" :aria-label="t('nav.myLists')">
            <template v-for="group in groupedLists" :key="group.id">
                <button
                    type="button"
                    class="sidebar-lists__group"
                    :aria-expanded="!isCollapsed(group.id)"
                    :title="group.name"
                    @click="toggleGroup(group.id)"
                >
                    <span
                        class="sidebar-lists__chevron"
                        :class="{'sidebar-lists__chevron--collapsed': isCollapsed(group.id)}"
                        aria-hidden="true"
                    >▾</span>
                    <span class="sidebar-lists__group-name">{{ group.name }}</span>
                    <span v-if="group.incompleteTasks > 0" class="sidebar-lists__count">
                        {{ group.incompleteTasks }}
                    </span>
                </button>
                <template v-if="!isCollapsed(group.id)">
                    <NuxtLink
                        v-for="list in group.lists"
                        :key="list.id"
                        :to="`/lists/${list.id}`"
                        class="sidebar-list-link sidebar-list-link--grouped"
                        :class="{'sidebar-list-link--active': isActive(list.id)}"
                        :aria-current="isActive(list.id) ? 'page' : undefined"
                        :title="list.name"
                        @click="emit('navigate')"
                    >
                        <span class="sidebar-list-link__icon" aria-hidden="true">{{ list.icon || '📋' }}</span>
                        <span class="sidebar-list-link__name">{{ list.name }}</span>
                        <span v-if="list.role && list.role !== 'owner'" class="sidebar-list-link__shared">{{ t('nav.shared') }}</span>
                        <span v-if="list.incompleteTasks > 0" class="sidebar-list-link__count">
                            {{ list.incompleteTasks }}
                        </span>
                    </NuxtLink>
                </template>
            </template>

            <NuxtLink
                v-for="list in ungroupedLists"
                :key="list.id"
                :to="`/lists/${list.id}`"
                class="sidebar-list-link"
                :class="{'sidebar-list-link--active': isActive(list.id)}"
                :aria-current="isActive(list.id) ? 'page' : undefined"
                :title="list.name"
                @click="emit('navigate')"
            >
                <span class="sidebar-list-link__icon" aria-hidden="true">{{ list.icon || '📋' }}</span>
                <span class="sidebar-list-link__name">{{ list.name }}</span>
                <span v-if="list.role && list.role !== 'owner'" class="sidebar-list-link__shared">{{ t('nav.shared') }}</span>
                <span v-if="list.incompleteTasks > 0" class="sidebar-list-link__count">
                    {{ list.incompleteTasks }}
                </span>
            </NuxtLink>
        </nav>

        <p v-if="loaded && lists.length === 0" class="sidebar-lists__empty">
            {{ t('nav.noLists') }}
        </p>

        <button
            type="button"
            class="sidebar-lists__create"
            @click="dialogOpen = true"
        >
            <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
            >
                <path
                    d="M12 5v14M5 12h14"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                />
            </svg>
            <span>{{ t('nav.newList') }}</span>
        </button>

        <ListFormDialog
            v-model:open="dialogOpen"
            :groups="groups"
            @saved="dialogOpen = false"
        />
    </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{
    navigate: []
}>()

const route = useRoute()
const { t } = useI18n({ useScope: 'global' })
const { groups, lists, loaded, error } = useLists()

const dialogOpen = ref(false)
const collapsed = useState<Record<string, boolean>>('todo-list-groups-collapsed', () => ({}))

const ungroupedLists = computed(() => lists.value.filter((list) => !list.groupId))

const groupedLists = computed(() => groups.value.map((group) => {
    const groupLists = lists.value.filter((list) => list.groupId === group.id)
    return {
        ...group,
        lists: groupLists,
        incompleteTasks: groupLists.reduce((total, list) => total + list.incompleteTasks, 0),
    }
}))

function isCollapsed(id: string): boolean {
    return collapsed.value[id] === true
}

function toggleGroup(id: string): void {
    collapsed.value = {
        ...collapsed.value,
        [id]: !isCollapsed(id),
    }
}

function isActive(id: string): boolean {
    return route.params.id === id
}
</script>

<style scoped lang="scss">
.sidebar-lists {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex: 0 0 auto;
    flex-direction: column;
    gap: 4px;
}

.sidebar-lists__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 10px 2px;
}

.sidebar-lists__title {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
}

.sidebar-lists__error {
    margin: 0;
    padding: 0 10px;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.sidebar-lists__nav {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
}

.sidebar-lists__group {
    display: flex;
    min-width: 0;
    min-height: 40px;
    align-items: center;
    gap: 6px;
    padding: 4px 8px 4px 6px;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    text-align: left;
}

.sidebar-lists__group:hover {
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
}

.sidebar-lists__group:hover .sidebar-lists__count {
    background: var(--caomei-color-bg-elevated);
}

.sidebar-lists__group:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -2px;
}

.sidebar-lists__chevron {
    width: 18px;
    flex: 0 0 18px;
    text-align: center;
    transition: transform var(--caomei-motion-duration-base) var(--caomei-motion-ease-standard);
}

.sidebar-lists__chevron--collapsed {
    transform: rotate(-90deg);
}

.sidebar-lists__group-name {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sidebar-lists__count,
.sidebar-list-link__shared {
    flex: 0 0 auto;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text-muted);
    font-size: 11px;
    line-height: 18px;
}

.sidebar-list-link__count {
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

.sidebar-list-link {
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

.sidebar-list-link--grouped {
    padding-left: 24px;
}

.sidebar-list-link:hover,
.sidebar-list-link--active {
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
}

.sidebar-list-link:hover .sidebar-list-link__count,
.sidebar-list-link--active .sidebar-list-link__count,
.sidebar-list-link:hover .sidebar-list-link__shared,
.sidebar-list-link--active .sidebar-list-link__shared {
    background: var(--caomei-color-bg-elevated);
}

.sidebar-list-link:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -2px;
}

.sidebar-list-link--active {
    font-weight: 600;
}

.sidebar-list-link__icon {
    width: 20px;
    flex: 0 0 20px;
    text-align: center;
}

.sidebar-list-link__name {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sidebar-list-link__shared {
    font-size: 10px;
    line-height: 16px;
}

.sidebar-lists__empty {
    margin: 0;
    padding: 4px 10px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.sidebar-lists__create {
    display: flex;
    min-width: 0;
    min-height: 44px;
    align-items: center;
    gap: 8px;
    margin-top: 2px;
    padding: 4px 10px;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    text-align: left;
}

.sidebar-lists__create:hover {
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
}

.sidebar-lists__create:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -2px;
}

.sidebar-lists__create svg {
    width: 20px;
    height: 20px;
    flex: 0 0 20px;
}

@media (width >= 1024px) {
    .sidebar-lists__group {
        min-height: 34px;
        font-size: 12px;
    }

    .sidebar-list-link {
        min-height: 36px;
        gap: 8px;
        padding: 4px 10px;
        font-size: 14px;
    }

    .sidebar-list-link--grouped {
        padding-left: 22px;
    }

    .sidebar-list-link__icon {
        width: 18px;
        flex-basis: 18px;
    }

    .sidebar-list-link__count {
        min-width: 18px;
        padding: 0 5px;
        font-size: 11px;
        line-height: 18px;
    }

    .sidebar-lists__create {
        min-height: 36px;
        padding: 4px 10px;
        font-size: 13px;
    }

    .sidebar-lists__create svg {
        width: 18px;
        height: 18px;
        flex-basis: 18px;
    }
}
</style>
