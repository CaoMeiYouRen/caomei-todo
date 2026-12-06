<template>
    <div class="task-list-page" :class="{'task-list-page--detail': showDetail}">
        <section class="task-list-pane" aria-label="列表任务">
            <template v-if="list">
                <TaskListHeader
                    :title="list.name"
                    :emoji="list.icon || '📋'"
                    :count="incompleteTasks.length"
                    :show-actions="false"
                />

                <p
                    v-if="error || actionError"
                    class="task-list-pane__error"
                    role="alert"
                >
                    {{ error || actionError }}
                </p>

                <div class="list-toolbar">
                    <label class="list-toolbar__sort">
                        <span>排序</span>
                        <CaomeiSelect
                            :model-value="sortMode"
                            :options="sortOptions"
                            @update:model-value="changeSort"
                        />
                    </label>
                    <label class="list-toolbar__sort">
                        <span>标签</span>
                        <CaomeiSelect
                            :model-value="selectedTagId || 'all'"
                            :options="tagOptions"
                            @update:model-value="changeTagFilter"
                        />
                    </label>
                    <span class="list-toolbar__hint">
                        {{ sortMode === 'manual' && !selectedTagId ? '拖动左侧手柄调整顺序' : '切换为手动排序后可拖拽' }}
                    </span>
                </div>

                <AddTaskRow
                    ref="addRow"
                    :list-id="list.id"
                    @created="onTaskCreated"
                />

                <p v-if="loading && tasks.length === 0" class="task-list-pane__state">
                    正在加载任务…
                </p>

                <div
                    v-else
                    class="task-list"
                    role="list"
                >
                    <CaomeiDragSort
                        v-if="sortMode === 'manual' && !selectedTagId && incompleteTasks.length"
                        :model-value="incompleteTasks"
                        :item-key="taskKey"
                        handle=".drag-handle"
                        @update:model-value="onReorder"
                    >
                        <template #default="{item}">
                            <TaskListItem
                                :task="item as TaskDto"
                                draggable
                                @toggle="toggleTask(item as TaskDto)"
                                @open="openTask((item as TaskDto).id)"
                                @toggle-important="toggleImportant(item as TaskDto)"
                            />
                        </template>
                    </CaomeiDragSort>
                    <template v-else>
                        <TaskListItem
                            v-for="task in incompleteTasks"
                            :key="task.id"
                            :task="task"
                            @toggle="toggleTask(task)"
                            @open="openTask(task.id)"
                            @toggle-important="toggleImportant(task)"
                        />
                    </template>
                    <p v-if="incompleteTasks.length === 0" class="task-list-pane__empty">
                        还没有未完成的任务。在上方输入框添加一条。
                    </p>
                </div>

                <section v-if="completedTasks.length" class="completed-section">
                    <button
                        type="button"
                        class="completed-toggle"
                        :aria-expanded="!completedCollapsed"
                        @click="completedCollapsed = !completedCollapsed"
                    >
                        <span>已完成 {{ completedTasks.length }}</span>
                        <span
                            class="completed-toggle__chevron"
                            :class="{'completed-toggle__chevron--collapsed': completedCollapsed}"
                            aria-hidden="true"
                        >▾</span>
                    </button>
                    <div
                        v-if="!completedCollapsed"
                        class="task-list"
                        role="list"
                    >
                        <TaskListItem
                            v-for="task in completedTasks"
                            :key="task.id"
                            :task="task"
                            @toggle="toggleTask(task)"
                            @open="openTask(task.id)"
                            @toggle-important="toggleImportant(task)"
                        />
                    </div>
                </section>
            </template>

            <p v-else-if="!refreshing" class="task-list-pane__state">
                列表不存在或已删除。<NuxtLink to="/lists">返回列表</NuxtLink>
            </p>
        </section>

        <TaskDetailView
            v-if="showDetail && selectedTaskId"
            :key="selectedTaskId"
            class="task-detail-pane"
            :task-id="selectedTaskId"
            @close="closeDetail"
            @updated="onTaskUpdated"
            @deleted="onTaskDeleted"
        />

        <button
            type="button"
            class="task-fab"
            aria-label="添加任务"
            @click="addRow?.focus()"
        >
            <svg
                viewBox="0 0 24 24"
                width="24"
                height="24"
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
        </button>
    </div>
</template>

<script setup lang="ts">
import type { ListSortMode } from '~~/shared/types/lists'
import type { TaskDto } from '~~/shared/types/tasks'

const route = useRoute()
const router = useRouter()
const { lists, refreshing, refresh, updateList } = useLists()
const { tags: allTags, refresh: refreshTags } = useTags()

await Promise.all([refresh(), refreshTags()])

const listId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const list = computed(() => lists.value.find((item) => item.id === listId.value))

const { tasks, loading, error, load, update, toggle, reorder, replace, removeLocal } = useTasks(listId)

if (list.value) {
    await load()
}

const selectedTaskId = ref(typeof route.query.task === 'string' ? route.query.task : '')
const isDesktop = ref(false)
const completedCollapsed = ref(true)
const actionError = ref('')
const addRow = ref<{ focus: () => void } | null>(null)

const selectedTagId = ref('')
const allIncompleteTasks = computed(() => tasks.value
    .filter((task) => task.status !== 'done' && task.status !== 'cancelled'))
const allCompletedTasks = computed(() => tasks.value
    .filter((task) => task.status === 'done' || task.status === 'cancelled')
    .toSorted((left, right) => (right.completedAt ?? '').localeCompare(left.completedAt ?? '')))
const matchesTag = (task: TaskDto): boolean => !selectedTagId.value
    || task.tags.some((tag) => tag.id === selectedTagId.value)
const incompleteTasks = computed(() => allIncompleteTasks.value.filter(matchesTag))
const completedTasks = computed(() => allCompletedTasks.value.filter(matchesTag))
const sortMode = computed<ListSortMode>(() => list.value?.sortMode ?? 'manual')
const tagOptions = computed(() => [
    { label: '全部标签', value: 'all' },
    ...allTags.value.map((tag) => ({ label: tag.name, value: tag.id })),
])
const sortOptions = [
    { label: '手动', value: 'manual' },
    { label: '到期', value: 'due' },
    { label: '重要', value: 'importance' },
    { label: '字母', value: 'alpha' },
    { label: '创建时间', value: 'created' },
]

const showDetail = computed(() => isDesktop.value && Boolean(selectedTaskId.value))

let mediaQuery: MediaQueryList | null = null

function onViewportChange(event: MediaQueryListEvent | MediaQueryList): void {
    isDesktop.value = event.matches
    if (!event.matches) {
        selectedTaskId.value = ''
    }
}

onMounted(() => {
    mediaQuery = window.matchMedia('(min-width: 1024px)')
    onViewportChange(mediaQuery)
    mediaQuery.addEventListener('change', onViewportChange)
})

onBeforeUnmount(() => {
    mediaQuery?.removeEventListener('change', onViewportChange)
})

watch(() => route.query.task, (value) => {
    selectedTaskId.value = typeof value === 'string' ? value : ''
})

useHead(() => ({
    title: list.value ? `${list.value.name} · caomei-todo` : '列表 · caomei-todo',
}))

function taskKey(task: unknown): string {
    return (task as TaskDto).id
}

function changeTagFilter(value: string | number | null | undefined): void {
    selectedTagId.value = typeof value === 'string' && value !== 'all' ? value : ''
}

async function changeSort(value: string | number | null | undefined): Promise<void> {
    if (!list.value || typeof value !== 'string') {
        return
    }
    actionError.value = ''
    try {
        await updateList(list.value.id, { sortMode: value as ListSortMode })
        await load()
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

async function onReorder(values: unknown[]): Promise<void> {
    const ordered = values as TaskDto[]
    const listIdValue = list.value?.id
    if (!listIdValue) {
        return
    }
    actionError.value = ''
    try {
        await reorder(ordered.map((task) => task.id))
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
        await load()
    }
}

function onTaskCreated(task: TaskDto): void {
    tasks.value = [...tasks.value, task]
}

function onTaskUpdated(task: TaskDto): void {
    replace(task)
}

function onTaskDeleted(): void {
    if (selectedTaskId.value) {
        removeLocal(selectedTaskId.value)
    }
    closeDetail()
}

async function toggleTask(task: TaskDto): Promise<void> {
    actionError.value = ''
    try {
        await toggle(task)
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

async function toggleImportant(task: TaskDto): Promise<void> {
    actionError.value = ''
    try {
        await update(task.id, { importance: task.importance > 0 ? 0 : 1 })
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

function openTask(taskId: string): void {
    if (isDesktop.value) {
        selectedTaskId.value = taskId
        void router.replace({ query: { ...route.query, task: taskId } })
        return
    }
    void navigateTo(`/tasks/${taskId}`)
}

function closeDetail(): void {
    selectedTaskId.value = ''
    const query = { ...route.query }
    delete query.task
    void router.replace({ query })
}
</script>

<style scoped lang="scss">
.task-list-page {
    display: grid;
    width: 100%;
    max-width: 1180px;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
    margin: 0 auto;
    padding: 24px;
}

.task-list-page--detail {
    grid-template-columns: minmax(0, 1fr) 380px;
}

.task-list-pane {
    min-width: 0;
}

.task-list {
    display: flex;
    flex-direction: column;
    padding: 8px 0;
}

.task-list-pane__state,
.task-list-pane__empty {
    margin: 0;
    padding: 12px 16px;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.list-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    padding: 4px 12px;
}

.list-toolbar__sort {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 8px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    white-space: nowrap;
}

.list-toolbar__hint {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.task-list-pane__error {
    margin: 8px 12px;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.task-list :deep(.caomei-drag-sort__move) {
    opacity: 0;
    transition: opacity var(--caomei-motion-duration-base) var(--caomei-motion-ease-standard);
}

.task-list :deep(.caomei-drag-sort__item:hover .caomei-drag-sort__move),
.task-list :deep(.caomei-drag-sort__item:focus-within .caomei-drag-sort__move) {
    opacity: 1;
}

.completed-section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 8px;
}

.completed-toggle {
    display: flex;
    min-height: 44px;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
}

.completed-toggle:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
}

.completed-toggle__chevron {
    transition: transform var(--caomei-motion-duration-base) var(--caomei-motion-ease-standard);
}

.completed-toggle__chevron--collapsed {
    transform: rotate(-90deg);
}

.task-detail-pane {
    position: sticky;
    top: 24px;
    align-self: start;
    max-height: calc(100dvh - 48px);
    overflow-y: auto;
}

.task-fab {
    position: fixed;
    right: 16px;
    bottom: calc(72px + var(--caomei-safe-area-bottom));
    z-index: 20;
    display: none;
    width: 56px;
    height: 56px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--caomei-color-primary);
    color: var(--caomei-color-bg);
    box-shadow: var(--caomei-shadow-lg, 0 10px 24px rgb(0 0 0 / 0.18));
    cursor: pointer;
}

@media (width <= 1023px) {
    .task-list-page {
        gap: 16px;
        padding: 16px;
    }

    .task-detail-pane {
        position: static;
        max-height: none;
    }
}

@media (width <= 767px) {
    .task-list-page {
        padding: 8px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .task-fab {
        display: inline-flex;
    }
}
</style>
