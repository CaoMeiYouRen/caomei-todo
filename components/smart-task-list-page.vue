<template>
    <div class="smart-page">
        <section class="smart-pane" aria-label="智能清单任务">
            <TaskListHeader
                :title="meta.title"
                :emoji="meta.emoji"
                :count="incompleteTasks.length"
                :show-actions="false"
            />

            <p
                v-if="error || actionError"
                class="smart-pane__error"
                role="alert"
            >
                {{ error || actionError }}
            </p>

            <AddTaskRow
                v-if="showComposer && defaultListId"
                ref="addRow"
                :list-id="defaultListId"
                :defaults="composerDefaults"
                :placeholder="meta.placeholder"
                @created="onTaskCreated"
            />

            <p v-if="loading && tasks.length === 0" class="smart-pane__state">
                正在加载任务…
            </p>

            <template v-else>
                <template v-for="section in plannedSections" :key="section.key">
                    <section
                        v-if="view === 'planned' && section.tasks.length"
                        class="planned-section"
                    >
                        <h2 class="planned-section__title">
                            {{ section.label }}
                            <span>{{ section.tasks.length }}</span>
                        </h2>
                        <div class="task-list" role="list">
                            <TaskListItem
                                v-for="task in section.tasks"
                                :key="task.id"
                                :task="task"
                                :list-name="task.listName"
                                @toggle="toggleTask(task)"
                                @open="openTask(task.id)"
                                @toggle-important="toggleImportant(task)"
                            />
                        </div>
                    </section>
                </template>

                <div
                    v-if="view !== 'planned' && view !== 'completed'"
                    class="task-list"
                    role="list"
                >
                    <TaskListItem
                        v-for="task in incompleteTasks"
                        :key="task.id"
                        :task="task"
                        :list-name="task.listName"
                        @toggle="toggleTask(task)"
                        @open="openTask(task.id)"
                        @toggle-important="toggleImportant(task)"
                    />
                </div>

                <div
                    v-if="view === 'completed'"
                    class="task-list"
                    role="list"
                >
                    <TaskListItem
                        v-for="task in tasks"
                        :key="task.id"
                        :task="task"
                        :list-name="task.listName"
                        @toggle="toggleTask(task)"
                        @open="openTask(task.id)"
                        @toggle-important="toggleImportant(task)"
                    />
                </div>

                <section v-if="view !== 'completed' && completedTasks.length" class="completed-section">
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
                            :list-name="task.listName"
                            @toggle="toggleTask(task)"
                            @open="openTask(task.id)"
                            @toggle-important="toggleImportant(task)"
                        />
                    </div>
                </section>

                <p v-if="isEmpty" class="smart-pane__empty">
                    {{ meta.empty }}
                </p>
            </template>
        </section>

        <button
            v-if="showComposer && defaultListId"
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

        <CaomeiDrawer
            v-model:open="detailOpen"
            position="right"
            size="md"
            title="任务详情"
        >
            <TaskDetailView
                v-if="selectedTaskId"
                :task-id="selectedTaskId"
                standalone
                @updated="onDetailUpdated"
                @deleted="onDetailDeleted"
            />
        </CaomeiDrawer>
    </div>
</template>

<script setup lang="ts">
import type { SmartListKey, SmartTaskDto } from '~~/shared/types/smart-lists'
import type { TaskDto } from '~~/shared/types/tasks'
import type { CreateTaskInput } from '~~/shared/validation/tasks'
import {
    addDaysKey,
    currentTimeZone,
    dueDateKey,
    localDateKey,
    localDayStartIso,
} from '~~/shared/utils/dates'

const props = defineProps<{
    view: SmartListKey
}>()

const metaMap: Record<SmartListKey, { title: string, emoji: string, empty: string, placeholder: string }> = {
    'my-day': {
        title: '我的一天',
        emoji: '☀️',
        empty: '今天还没有安排任务。可以在任务详情里加入「我的一天」。',
        placeholder: '添加任务到我的一天',
    },
    important: {
        title: '重要',
        emoji: '★',
        empty: '还没有标记重要的任务。点击任务右侧星标即可标记。',
        placeholder: '添加重要任务',
    },
    planned: {
        title: '已计划',
        emoji: '◷',
        empty: '还没有设置到期的任务。在任务详情里选择今天或明天到期。',
        placeholder: '添加今天到期的任务',
    },
    all: {
        title: '全部任务',
        emoji: '≡',
        empty: '还没有任务。到列表里添加第一条。',
        placeholder: '添加任务',
    },
    completed: {
        title: '已完成',
        emoji: '✓',
        empty: '还没有已完成的任务。',
        placeholder: '添加任务',
    },
}

const meta = computed(() => metaMap[props.view])

const { lists, refresh: refreshLists } = useLists()
const { refresh: refreshCounts } = useSmartListCounts()
const {
    tasks,
    loading,
    error,
    load,
    toggle,
    patch,
    removeLocal,
} = useSmartTasks(() => props.view)

await Promise.all([refreshLists(), load()])

const actionError = ref('')
const completedCollapsed = ref(true)
const selectedTaskId = ref('')
const isDesktop = ref(false)
const addRow = ref<{ focus: () => void } | null>(null)

const detailOpen = computed({
    get: () => Boolean(selectedTaskId.value),
    set: (value: boolean) => {
        if (!value) {
            selectedTaskId.value = ''
        }
    },
})

const incompleteTasks = computed(() => tasks.value
    .filter((task) => task.status !== 'done' && task.status !== 'cancelled'))
const completedTasks = computed(() => tasks.value
    .filter((task) => task.status === 'done' || task.status === 'cancelled')
    .toSorted((left, right) => (right.completedAt ?? '').localeCompare(left.completedAt ?? '')))
const defaultListId = computed(() => lists.value[0]?.id ?? '')
const showComposer = computed(() => props.view !== 'completed' && Boolean(defaultListId.value))
const isEmpty = computed(() => tasks.value.length === 0)

const composerDefaults = computed<Partial<CreateTaskInput>>(() => {
    switch (props.view) {
        case 'my-day':
            return { myDayOn: localDateKey() }
        case 'important':
            return { importance: 1 }
        case 'planned':
            return { dueAt: localDayStartIso(localDateKey()), dueTz: currentTimeZone() }
        default:
            return {}
    }
})

const plannedSections = computed(() => {
    const groups: Record<'overdue' | 'today' | 'tomorrow' | 'later', SmartTaskDto[]> = {
        overdue: [],
        today: [],
        tomorrow: [],
        later: [],
    }
    const today = localDateKey()
    const tomorrow = addDaysKey(today, 1)
    for (const task of incompleteTasks.value) {
        const key = dueDateKey(task.dueAt)
        if (!key) {
            continue
        }
        if (key < today) {
            groups.overdue.push(task)
        } else if (key === today) {
            groups.today.push(task)
        } else if (key === tomorrow) {
            groups.tomorrow.push(task)
        } else {
            groups.later.push(task)
        }
    }
    return [
        { key: 'overdue', label: '已逾期', tasks: groups.overdue },
        { key: 'today', label: '今天', tasks: groups.today },
        { key: 'tomorrow', label: '明天', tasks: groups.tomorrow },
        { key: 'later', label: '以后', tasks: groups.later },
    ]
})

let mediaQuery: MediaQueryList | null = null

function onViewportChange(event: MediaQueryListEvent | MediaQueryList): void {
    isDesktop.value = event.matches
}

onMounted(() => {
    mediaQuery = window.matchMedia('(min-width: 1024px)')
    onViewportChange(mediaQuery)
    mediaQuery.addEventListener('change', onViewportChange)
})

onBeforeUnmount(() => {
    mediaQuery?.removeEventListener('change', onViewportChange)
})

watch(() => props.view, async () => {
    await Promise.all([load(), refreshLists()])
})

useHead(() => ({ title: `${meta.value.title} · caomei-todo` }))

function onTaskCreated(task: TaskDto): void {
    const list = lists.value.find((item) => item.id === defaultListId.value)
    const smartTask: SmartTaskDto = {
        ...task,
        listName: list?.name ?? '',
        listIcon: list?.icon ?? null,
        listColor: list?.color ?? null,
    }
    tasks.value = [...tasks.value, smartTask]
}

async function refreshAll(): Promise<void> {
    await Promise.all([load(), refreshCounts(), refreshLists(true)])
}

async function toggleTask(task: SmartTaskDto): Promise<void> {
    actionError.value = ''
    try {
        await toggle(task)
        if (props.view === 'completed') {
            await load()
        }
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

async function toggleImportant(task: SmartTaskDto): Promise<void> {
    actionError.value = ''
    try {
        await patch(task.id, { importance: task.importance > 0 ? 0 : 1 })
        if (props.view === 'important' && task.importance > 0) {
            await load()
        }
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

function openTask(taskId: string): void {
    if (isDesktop.value) {
        selectedTaskId.value = taskId
        return
    }
    void navigateTo(`/tasks/${taskId}`)
}

async function onDetailUpdated(): Promise<void> {
    await refreshAll()
    if (selectedTaskId.value && !tasks.value.some((task) => task.id === selectedTaskId.value)) {
        selectedTaskId.value = ''
    }
}

async function onDetailDeleted(): Promise<void> {
    if (selectedTaskId.value) {
        removeLocal(selectedTaskId.value)
    }
    selectedTaskId.value = ''
    await refreshAll()
}
</script>

<style scoped lang="scss">
.smart-page {
    display: flex;
    width: 100%;
    max-width: 960px;
    flex-direction: column;
    margin: 0 auto;
    padding: 24px;
}

.smart-pane {
    min-width: 0;
}

.task-list {
    display: flex;
    flex-direction: column;
    padding: 8px 0;
}

.smart-pane__state,
.smart-pane__empty {
    margin: 0;
    padding: 12px 16px;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.smart-pane__error {
    margin: 8px 12px;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.planned-section {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 12px;
}

.planned-section__title {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0;
    padding: 8px 12px 0;
    font-size: 14px;
    line-height: 1.5;
}

.planned-section__title span {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    font-weight: 400;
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
    .smart-page {
        padding: 16px;
    }
}

@media (width <= 767px) {
    .smart-page {
        padding: 8px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .task-fab {
        display: inline-flex;
    }
}
</style>
