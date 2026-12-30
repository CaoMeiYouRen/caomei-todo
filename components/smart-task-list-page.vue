<template>
    <div class="smart-page">
        <section class="smart-pane" :aria-label="t('smart.aria')">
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

            <div v-if="showComposer && defaultListId" class="smart-pane__create">
                <CaomeiButton
                    size="sm"
                    variant="primary"
                    @click="openCreateTask"
                >
                    {{ t('tasks.newTask') }}
                </CaomeiButton>
            </div>

            <AddTaskRow
                v-if="showComposer && defaultListId"
                ref="addRow"
                :list-id="defaultListId"
                :defaults="composerDefaults"
                :placeholder="meta.placeholder"
                @created="onTaskCreated"
            />

            <p v-if="loading && tasks.length === 0" class="smart-pane__state">
                {{ t('common.loading') }}
            </p>

            <section
                v-if="view === 'my-day' && suggestionsReady && visibleSuggestions.length"
                class="suggestions"
                :aria-label="t('smart.suggestions')"
            >
                <div class="suggestions__header">
                    <h2>{{ t('smart.suggestions') }}</h2>
                    <span>{{ t('smart.suggestionHint') }}</span>
                </div>
                <ul class="suggestions__list">
                    <li
                        v-for="item in visibleSuggestions"
                        :key="item.taskId"
                        class="suggestion"
                    >
                        <div class="suggestion__main">
                            <span class="suggestion__title">{{ item.title }}</span>
                            <span class="suggestion__meta">
                                {{ suggestionLabels[item.reason] }}<template v-if="item.listName"> · {{ item.listName }}</template>
                            </span>
                        </div>
                        <div class="suggestion__actions">
                            <CaomeiButton
                                variant="secondary"
                                :loading="suggestionBusyId === item.taskId"
                                @click="addSuggestion(item)"
                            >
                                {{ t('smart.join') }}
                            </CaomeiButton>
                            <button
                                type="button"
                                class="suggestion__ignore"
                                @click="ignoreSuggestion(item)"
                            >
                                {{ t('smart.ignore') }}
                            </button>
                        </div>
                    </li>
                </ul>
                <p
                    v-if="suggestionError"
                    class="smart-pane__error"
                    role="alert"
                >
                    {{ suggestionError }}
                </p>
            </section>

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
                        <span>{{ t('smart.completedCount', {count: completedTasks.length}) }}</span>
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
            :aria-label="t('tasks.newTask')"
            @click="openCreateTask"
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
            :title="t('tasks.detailTitle')"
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
const { t } = useI18n({ useScope: 'global' })
import type { SmartListKey, SmartTaskDto } from '~~/shared/types/smart-lists'
import type { MyDaySuggestionDto, MyDaySuggestionResponse } from '~~/shared/types/suggestions'
import type { TaskDto } from '~~/shared/types/tasks'
import type { CreateTaskInput } from '~~/shared/validation/tasks'
import { pinImportantTasks } from '~~/shared/utils/task-order'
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

const metaMap = computed<Record<SmartListKey, { title: string, emoji: string, empty: string, placeholder: string }>>(() => ({
    'my-day': { title: t('smart.myDay.title'), emoji: '☀️', empty: t('smart.myDay.empty'), placeholder: t('smart.myDay.placeholder') },
    important: { title: t('smart.important.title'), emoji: '★', empty: t('smart.important.empty'), placeholder: t('smart.important.placeholder') },
    planned: { title: t('smart.planned.title'), emoji: '◷', empty: t('smart.planned.empty'), placeholder: t('smart.planned.placeholder') },
    assigned: { title: t('smart.assigned.title'), emoji: '👤', empty: t('smart.assigned.empty'), placeholder: t('smart.assigned.placeholder') },
    all: { title: t('smart.all.title'), emoji: '≡', empty: t('smart.all.empty'), placeholder: t('smart.all.placeholder') },
    completed: { title: t('smart.completed.title'), emoji: '✓', empty: t('smart.completed.empty'), placeholder: t('smart.completed.placeholder') },
}))

const meta = computed(() => metaMap.value[props.view])

const { lists, refresh: refreshLists } = useLists()
const { refresh: refreshCounts } = useSmartListCounts()
const { settings: userSettings, refresh: refreshPreferences } = useUserPreferences()
const { play: playCompletionSound } = useCompletionSound()
const { openTaskDetail, openTaskCreate } = useTaskNavigation()
const {
    tasks,
    loading,
    error,
    load,
    toggle,
    patch,
    removeLocal,
} = useSmartTasks(() => props.view)
const { revision } = useOfflineSync()

const actionError = ref('')
const completedCollapsed = ref(true)
const selectedTaskId = ref('')
const isDesktop = ref(false)
const addRow = ref<{ focus: () => void } | null>(null)

const requestFetch = useRequestFetch()
const suggestionLabels = computed<Record<string, string>>(() => ({
    overdue: t('smart.overdue'),
    'due-today': t('smart.today'),
    important: t('smart.important.title'),
    yesterday: t('smart.yesterday'),
}))
const suggestions = ref<MyDaySuggestionDto[]>([])
const ignoredIds = ref<string[]>([])
const suggestionsReady = ref(false)
const suggestionBusyId = ref('')
const suggestionError = ref('')
const todayKey = localDateKey()

function ignoredStorageKey(): string {
    return `caomei-todo:my-day-ignored:${todayKey}`
}

function loadIgnoredIds(): string[] {
    if (!import.meta.client) {
        return []
    }
    try {
        const raw = localStorage.getItem(ignoredStorageKey())
        const parsed: unknown = raw ? JSON.parse(raw) : []
        return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
    } catch {
        return []
    }
}

function persistIgnoredIds(taskId: string): void {
    ignoredIds.value = [...new Set([...ignoredIds.value, taskId])]
    if (!import.meta.client) {
        return
    }
    localStorage.setItem(ignoredStorageKey(), JSON.stringify(ignoredIds.value))
}

const visibleSuggestions = computed(() => suggestions.value
    .filter((item) => !ignoredIds.value.includes(item.taskId)))

async function loadSuggestions(): Promise<void> {
    suggestionError.value = ''
    if (!import.meta.client || props.view !== 'my-day') {
        suggestions.value = []
        return
    }
    suggestionsReady.value = false
    try {
        const response = await requestFetch<MyDaySuggestionResponse>('/api/my-day/suggestions', {
            query: { today: todayKey, tz: currentTimeZone() },
        })
        ignoredIds.value = loadIgnoredIds()
        suggestions.value = response.suggestions
    } catch (cause) {
        suggestions.value = []
        suggestionError.value = apiErrorMessage(cause)
    } finally {
        suggestionsReady.value = true
    }
}

async function addSuggestion(item: MyDaySuggestionDto): Promise<void> {
    suggestionBusyId.value = item.taskId
    suggestionError.value = ''
    try {
        await patch(item.taskId, { myDayOn: todayKey })
        suggestions.value = suggestions.value.filter((entry) => entry.taskId !== item.taskId)
        await load()
    } catch (cause) {
        suggestionError.value = apiErrorMessage(cause)
    } finally {
        suggestionBusyId.value = ''
    }
}

function ignoreSuggestion(item: MyDaySuggestionDto): void {
    persistIgnoredIds(item.taskId)
    suggestions.value = suggestions.value.filter((entry) => entry.taskId !== item.taskId)
}

await Promise.all([refreshLists(), load(), loadSuggestions(), refreshPreferences()])

const detailOpen = computed({
    get: () => Boolean(selectedTaskId.value),
    set: (value: boolean) => {
        if (!value) {
            selectedTaskId.value = ''
        }
    },
})

const incompleteTasks = computed(() => pinImportantTasks(
    tasks.value.filter((task) => task.status !== 'done' && task.status !== 'cancelled'),
    userSettings.value.pinImportant,
))
const completedTasks = computed(() => tasks.value
    .filter((task) => task.status === 'done' || task.status === 'cancelled')
    .toSorted((left, right) => (right.completedAt ?? '').localeCompare(left.completedAt ?? '')))
const editableLists = computed(() => lists.value.filter((item) => item.role !== 'viewer'))
const defaultListId = computed(() => editableLists.value[0]?.id ?? '')
const showComposer = computed(() => props.view !== 'completed' && props.view !== 'assigned' && Boolean(defaultListId.value))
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
    const pinned = (group: SmartTaskDto[]): SmartTaskDto[] => pinImportantTasks(group, userSettings.value.pinImportant)
    return [
        { key: 'overdue', label: t('smart.overdue'), tasks: pinned(groups.overdue) },
        { key: 'today', label: t('smart.today'), tasks: pinned(groups.today) },
        { key: 'tomorrow', label: t('smart.tomorrow'), tasks: pinned(groups.tomorrow) },
        { key: 'later', label: t('smart.later'), tasks: pinned(groups.later) },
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
    ignoredIds.value = loadIgnoredIds()
    void loadSuggestions()
})

onBeforeUnmount(() => {
    mediaQuery?.removeEventListener('change', onViewportChange)
})

watch(() => props.view, async () => {
    await Promise.all([load(), refreshLists(), loadSuggestions()])
})

watch(revision, () => {
    void refreshAll()
    void loadSuggestions()
})

function onTaskCreated(): void {
    // 智能清单跨列表排序由服务端决定，重新拉取避免新任务越过其它列表置顶。
    void load()
}

async function refreshAll(): Promise<void> {
    await Promise.all([load(), refreshCounts(), refreshLists(true)])
}

async function toggleTask(task: SmartTaskDto): Promise<void> {
    actionError.value = ''
    const completing = task.status !== 'done'
    try {
        await toggle(task)
        if (props.view === 'completed') {
            await load()
        }
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
        return
    }
    if (completing) {
        playCompletionSound()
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
    void openTaskDetail(taskId)
}

async function openCreateTask(): Promise<void> {
    const defaults = composerDefaults.value
    await openTaskCreate({
        listId: defaultListId.value,
        myDayOn: defaults.myDayOn ?? undefined,
        dueAt: defaults.dueAt ?? undefined,
        dueTz: defaults.dueTz ?? undefined,
        importance: defaults.importance ?? undefined,
    })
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

.smart-pane__create {
    display: none;
    justify-content: flex-end;
    padding: 0 12px;
}

@media (width >= 768px) {
    .smart-pane__create {
        display: flex;
    }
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

.suggestions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 12px 0 0;
    padding: 10px 12px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.suggestions__header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
}

.suggestions__header h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
}

.suggestions__header span {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.suggestions__list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.suggestion {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    border-top: 1px solid var(--caomei-color-border);
}

.suggestion:first-child {
    border-top: 0;
}

.suggestion__main {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
}

.suggestion__title {
    overflow-wrap: anywhere;
    font-size: 14px;
}

.suggestion__meta {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.suggestion__actions {
    display: flex;
    align-items: center;
    gap: 4px;
}

.suggestion__actions :deep(.caomei-button) {
    padding: 0 14px;
}

.suggestion__ignore {
    min-height: 36px;
    padding: 0 8px;
    border: 0;
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
}

.suggestion__ignore:hover {
    color: var(--caomei-color-text);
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

    .suggestion__actions :deep(.caomei-button),
    .suggestion__ignore {
        min-height: 44px;
    }
}
</style>
