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
                    >
                        <SidebarIcon name="chevron-down" />
                    </span>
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
                        <span class="sidebar-list-link__icon" aria-hidden="true">
                            <SidebarIcon name="list" />
                        </span>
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
                <span class="sidebar-list-link__icon" aria-hidden="true">
                    <SidebarIcon name="list" />
                </span>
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
            <span class="sidebar-lists__create-icon" aria-hidden="true">
                <SidebarIcon name="plus" />
            </span>
            <span class="sidebar-lists__create-label">{{ t('nav.newList') }}</span>
        </button>

        <ListFormDialog
            v-model:open="dialogOpen"
            :groups="groups"
            @saved="dialogOpen = false"
        />
    </div>
</template>

<script setup lang="ts">
import { isListNavActive } from '~~/shared/utils/navigation'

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
    return isListNavActive(route.path, id)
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
    min-height: var(--app-sidebar-item-min-height);
    align-items: center;
    gap: var(--app-sidebar-item-gap);
    padding: var(--app-sidebar-item-padding-block) var(--app-sidebar-item-padding-inline);
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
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
    display: inline-flex;
    width: var(--app-sidebar-icon-size);
    height: var(--app-sidebar-icon-size);
    flex: 0 0 var(--app-sidebar-icon-size);
    align-items: center;
    justify-content: center;
    color: currentcolor;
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
.sidebar-list-link__count {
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

.sidebar-list-link {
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

.sidebar-list-link--grouped {
    padding-left: calc(var(--app-sidebar-item-padding-inline) + var(--app-sidebar-icon-size));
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
    display: inline-flex;
    width: var(--app-sidebar-icon-size);
    height: var(--app-sidebar-icon-size);
    flex: 0 0 var(--app-sidebar-icon-size);
    align-items: center;
    justify-content: center;
    color: currentcolor;
}

.sidebar-list-link__name {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sidebar-list-link__shared {
    display: inline-flex;
    min-height: 18px;
    flex: 0 0 auto;
    align-items: center;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text-muted);
    font-size: 10px;
    line-height: 1;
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
    min-height: var(--app-sidebar-item-min-height);
    align-items: center;
    gap: var(--app-sidebar-item-gap);
    margin-top: 2px;
    padding: var(--app-sidebar-item-padding-block) var(--app-sidebar-item-padding-inline);
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: var(--app-sidebar-item-font-size);
    font-weight: 500;
    line-height: 1.4;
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

.sidebar-lists__create-icon {
    display: inline-flex;
    width: var(--app-sidebar-icon-size);
    height: var(--app-sidebar-icon-size);
    flex: 0 0 var(--app-sidebar-icon-size);
    align-items: center;
    justify-content: center;
    color: currentcolor;
}

</style>
