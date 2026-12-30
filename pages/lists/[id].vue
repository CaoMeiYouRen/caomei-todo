<template>
    <div class="task-list-page" :class="{'task-list-page--detail': showDetail}">
        <section class="task-list-pane" :aria-label="t('tasks.listAria')">
            <template v-if="list">
                <TaskListHeader
                    :title="list.name"
                    :emoji="list.icon || '📋'"
                    :count="incompleteTasks.length"
                    :role="list.role"
                    :member-count="list.memberCount"
                    :list-id="list.id"
                    :background-key="list.backgroundKey"
                    :background-version="list.version"
                    :show-actions="true"
                    @share="shareOpen = true"
                    @background="backgroundOpen = true"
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
                        <span>{{ t('tasks.sort') }}</span>
                        <CaomeiSelect
                            :model-value="sortMode"
                            :options="sortOptions"
                            @update:model-value="changeSort"
                        />
                    </label>
                    <label class="list-toolbar__sort">
                        <span>{{ t('tasks.tagsFilter') }}</span>
                        <CaomeiSelect
                            :model-value="selectedTagId || 'all'"
                            :options="tagOptions"
                            @update:model-value="changeTagFilter"
                        />
                    </label>
                    <span class="list-toolbar__hint">
                        {{ dragHint }}
                    </span>
                    <span v-if="!isViewer" class="task-create-entry">
                        <CaomeiButton
                            size="sm"
                            variant="primary"
                            @click="openCreateTask"
                        >
                            {{ t('tasks.newTask') }}
                        </CaomeiButton>
                    </span>
                    <CaomeiButton
                        size="sm"
                        variant="ghost"
                        @click="shareOpen = true"
                    >
                        {{ t('tasks.share') }}
                    </CaomeiButton>
                    <CaomeiButton
                        v-if="!isViewer"
                        size="sm"
                        variant="ghost"
                        @click="copyOpen = true"
                    >
                        {{ t('tasks.copyList') }}
                    </CaomeiButton>
                    <CaomeiButton
                        v-if="!isViewer"
                        size="sm"
                        variant="ghost"
                        @click="toggleSelection"
                    >
                        {{ selectionMode ? t('tasks.unselect') : t('tasks.select') }}
                    </CaomeiButton>
                </div>

                <AddTaskRow
                    v-if="!isViewer"
                    ref="addRow"
                    :list-id="list.id"
                    @created="onTaskCreated"
                />

                <div v-if="selectionMode" class="batch-bar">
                    <span class="batch-bar__count">{{ t('tasks.selectedCount', {count: selectedIds.length}) }}</span>
                    <div class="batch-bar__actions">
                        <CaomeiButton
                            size="sm"
                            variant="ghost"
                            @click="toggleSelectAll"
                        >
                            {{ allSelected ? t('tasks.unselectAll') : t('tasks.selectAll') }}
                        </CaomeiButton>
                        <CaomeiButton
                            size="sm"
                            variant="primary"
                            :disabled="!selectedIds.length"
                            @click="completeSelected"
                        >
                            {{ t('tasks.complete') }}
                        </CaomeiButton>
                        <CaomeiButton
                            size="sm"
                            variant="secondary"
                            :disabled="!selectedIds.length"
                            @click="openMoveDialog"
                        >
                            {{ t('tasks.move') }}
                        </CaomeiButton>
                        <CaomeiButton
                            size="sm"
                            variant="secondary"
                            :disabled="!selectedIds.length"
                            @click="openTagDialog"
                        >
                            {{ t('tasks.addTags') }}
                        </CaomeiButton>
                        <CaomeiButton
                            size="sm"
                            tone="danger"
                            :disabled="!selectedIds.length"
                            @click="requestBatchDelete"
                        >
                            {{ t('tasks.delete') }}
                        </CaomeiButton>
                    </div>
                </div>

                <p v-if="loading && tasks.length === 0" class="task-list-pane__state">
                    {{ t('tasks.loading') }}
                </p>

                <div
                    v-else
                    class="task-list"
                    role="list"
                >
                    <CaomeiDragSort
                        v-if="sortMode === 'manual' && !selectedTagId && !selectionMode && !userSettings.pinImportant && incompleteTasks.length"
                        :model-value="incompleteTasks"
                        :item-key="taskKey"
                        handle=".drag-handle"
                        @update:model-value="onReorder"
                    >
                        <template #default="{item}">
                            <TaskListItem
                                :task="item as TaskDto"
                                :readonly="isViewer"
                                draggable
                                :selectable="selectionMode"
                                :selected="selectedIds.includes((item as TaskDto).id)"
                                @select="toggleSelect((item as TaskDto).id)"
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
                            :readonly="isViewer"
                            :selectable="selectionMode"
                            :selected="selectedIds.includes(task.id)"
                            @select="toggleSelect(task.id)"
                            @toggle="toggleTask(task)"
                            @open="openTask(task.id)"
                            @toggle-important="toggleImportant(task)"
                        />
                    </template>
                    <p v-if="incompleteTasks.length === 0" class="task-list-pane__empty">
                        {{ t('tasks.emptyIncomplete') }}
                    </p>
                </div>

                <section v-if="completedTasks.length" class="completed-section">
                    <button
                        type="button"
                        class="completed-toggle"
                        :aria-expanded="!completedCollapsed"
                        @click="completedCollapsed = !completedCollapsed"
                    >
                        <span>{{ t('tasks.completedCount', {count: completedTasks.length}) }}</span>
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
                            :readonly="isViewer"
                            :selectable="selectionMode"
                            :selected="selectedIds.includes(task.id)"
                            @select="toggleSelect(task.id)"
                            @toggle="toggleTask(task)"
                            @open="openTask(task.id)"
                            @toggle-important="toggleImportant(task)"
                        />
                    </div>
                </section>
            </template>

            <p v-else-if="!refreshing" class="task-list-pane__state">
                {{ t('lists.notFound') + ' ' }}<NuxtLink to="/lists">{{ t('lists.backToLists') }}</NuxtLink>
            </p>
        </section>

        <TaskDetailView
            v-if="showDetail && selectedTaskId"
            :key="selectedTaskId"
            class="task-detail-pane"
            :task-id="selectedTaskId"
            :readonly="isViewer"
            @close="closeDetail"
            @updated="onTaskUpdated"
            @deleted="onTaskDeleted"
        />

        <button
            v-if="list && !isViewer"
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

        <CaomeiDialog
            :open="moveOpen"
            :title="t('tasks.moveTitle')"
            size="sm"
            @update:open="moveOpen = $event"
        >
            <label class="batch-dialog__field">
                <span>{{ t('tasks.targetList') }}</span>
                <CaomeiSelect v-model="moveTargetId" :options="moveOptions" />
            </label>
            <p class="batch-dialog__empty">
                {{ t('tasks.moveHint') }}
            </p>
            <template #footer>
                <div class="batch-dialog__actions">
                    <CaomeiButton variant="ghost" @click="moveOpen = false">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        variant="primary"
                        :disabled="!moveTargetId"
                        :loading="batchBusy"
                        @click="moveSelected"
                    >
                        {{ t('tasks.move') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>

        <CaomeiDialog
            :open="tagOpen"
            :title="t('tasks.addTagTitle')"
            size="sm"
            @update:open="tagOpen = $event"
        >
            <p v-if="!allTags.length" class="batch-dialog__empty">
                {{ t('tasks.noTagsCreate') }}
            </p>
            <label v-else class="batch-dialog__field">
                <span>{{ t('tasks.tagsFilter') }}</span>
                <CaomeiSelect v-model="batchTagId" :options="batchTagOptions" />
            </label>
            <template #footer>
                <div class="batch-dialog__actions">
                    <CaomeiButton variant="ghost" @click="tagOpen = false">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        variant="primary"
                        :disabled="!batchTagId"
                        :loading="batchBusy"
                        @click="tagSelected"
                    >
                        {{ t('tasks.add') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>

        <CaomeiDialog
            :open="batchDeleteOpen"
            :title="t('tasks.deleteTitle')"
            size="sm"
            @update:open="batchDeleteOpen = $event"
        >
            <p class="batch-dialog__empty">
                {{ t('tasks.deleteSelected', {count: selectedIds.length}) }}
            </p>
            <template #footer>
                <div class="batch-dialog__actions">
                    <CaomeiButton variant="ghost" @click="batchDeleteOpen = false">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        tone="danger"
                        :loading="batchBusy"
                        @click="deleteSelected"
                    >
                        {{ t('tasks.delete') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>

        <ListShareDialog
            v-if="list"
            v-model:open="shareOpen"
            :list="list"
        />

        <ListBackgroundDialog
            v-if="list"
            :open="backgroundOpen"
            :list="list"
            @update:open="backgroundOpen = $event"
            @changed="onBackgroundChanged"
        />

        <ListCopyDialog
            v-if="list"
            :open="copyOpen"
            :list="list"
            @update:open="copyOpen = $event"
            @copied="onListCopied"
        />
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { ListSortMode } from '~~/shared/types/lists'
import type { TaskDto } from '~~/shared/types/tasks'
import type { BatchTasksInput } from '~~/shared/validation/batch'
import { insertCreatedTask, pinImportantTasks } from '~~/shared/utils/task-order'

const route = useRoute()
const router = useRouter()
const { lists, refreshing, refresh, updateList } = useLists()
const { tags: allTags, refresh: refreshTags } = useTags()
const { refresh: refreshSmartCounts } = useSmartListCounts()
const { settings: userSettings, refresh: refreshPreferences } = useUserPreferences()
const { play: playCompletionSound } = useCompletionSound()
const { openTaskDetail, openTaskCreate } = useTaskNavigation()

await Promise.all([refresh(), refreshTags(), refreshPreferences()])

const listId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const list = computed(() => lists.value.find((item) => item.id === listId.value))

const { tasks, loading, error, load, update, toggle, batch, reorder, replace, removeLocal, applyLocal } = useTasks(listId)
const { revision } = useOfflineSync()

if (list.value) {
    await load()
}

const selectedTaskId = ref(typeof route.query.task === 'string' ? route.query.task : '')
const shareOpen = ref(false)
const backgroundOpen = ref(false)
const copyOpen = ref(false)
const isDesktop = ref(false)
const completedCollapsed = ref(true)
const actionError = ref('')
const addRow = ref<{ focus: () => void } | null>(null)

const selectedTagId = ref(typeof route.query.tag === 'string' ? route.query.tag : '')
const selectionMode = ref(false)
const selectedIds = ref<string[]>([])
const moveOpen = ref(false)
const moveTargetId = ref('')
const tagOpen = ref(false)
const batchTagId = ref('')
const batchDeleteOpen = ref(false)
const batchBusy = ref(false)
const allIncompleteTasks = computed(() => tasks.value
    .filter((task) => task.status !== 'done' && task.status !== 'cancelled'))
const allCompletedTasks = computed(() => tasks.value
    .filter((task) => task.status === 'done' || task.status === 'cancelled')
    .toSorted((left, right) => (right.completedAt ?? '').localeCompare(left.completedAt ?? '')))
const matchesTag = (task: TaskDto): boolean => !selectedTagId.value
    || task.tags.some((tag) => tag.id === selectedTagId.value)
const incompleteTasks = computed(() => pinImportantTasks(
    allIncompleteTasks.value.filter(matchesTag),
    userSettings.value.pinImportant,
))
const completedTasks = computed(() => allCompletedTasks.value.filter(matchesTag))
const sortMode = computed<ListSortMode>(() => list.value?.sortMode ?? 'manual')
const tagOptions = computed(() => [
    { label: t('tasks.allTags'), value: 'all' },
    ...allTags.value.map((tag) => ({ label: tag.name, value: tag.id })),
])
const batchTagOptions = computed(() => allTags.value.map((tag) => ({ label: tag.name, value: tag.id })))
const moveOptions = computed(() => lists.value
    .filter((item) => item.id !== list.value?.id)
    .map((item) => ({ label: item.name, value: item.id })))
const selectableTasks = computed(() => [...incompleteTasks.value, ...completedTasks.value])
const allSelected = computed(() => selectableTasks.value.length > 0
    && selectableTasks.value.every((task) => selectedIds.value.includes(task.id)))
const sortOptions = computed(() => [
    { label: t('tasks.sortManual'), value: 'manual' },
    { label: t('tasks.sortDue'), value: 'due' },
    { label: t('tasks.sortImportance'), value: 'importance' },
    { label: t('tasks.sortAlpha'), value: 'alpha' },
    { label: t('tasks.sortCreated'), value: 'created' },
])

const dragHint = computed(() => {
    if (sortMode.value !== 'manual' || selectedTagId.value) {
        return t('tasks.dragHintSort')
    }
    return userSettings.value.pinImportant ? t('tasks.dragHintPinned') : t('tasks.dragHintManual')
})
const isViewer = computed(() => list.value?.role === 'viewer')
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

watch(revision, () => {
    void Promise.all([refresh(), load()])
})

watch(() => route.query.task, (value) => {
    selectedTaskId.value = typeof value === 'string' ? value : ''
})

watch(() => route.query.tag, (value) => {
    selectedTagId.value = typeof value === 'string' ? value : ''
})

function taskKey(task: unknown): string {
    return (task as TaskDto).id
}

function toggleSelection(): void {
    selectionMode.value = !selectionMode.value
    selectedIds.value = []
}

function toggleSelect(taskId: string): void {
    selectedIds.value = selectedIds.value.includes(taskId)
        ? selectedIds.value.filter((id) => id !== taskId)
        : [...selectedIds.value, taskId]
}

function toggleSelectAll(): void {
    selectedIds.value = allSelected.value
        ? []
        : selectableTasks.value.map((task) => task.id)
}

async function runBatch(input: Omit<BatchTasksInput, 'taskIds'>): Promise<boolean> {
    if (!selectedIds.value.length || batchBusy.value) {
        return false
    }
    batchBusy.value = true
    actionError.value = ''
    try {
        await batch({ ...input, taskIds: selectedIds.value })
        selectionMode.value = false
        selectedIds.value = []
        await refreshTags(true)
        return true
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
        return false
    } finally {
        batchBusy.value = false
    }
}

async function completeSelected(): Promise<void> {
    const completing = incompleteTasks.value.some((task) => selectedIds.value.includes(task.id))
    if (await runBatch({ action: 'complete' }) && completing) {
        playCompletionSound()
    }
}

function openMoveDialog(): void {
    moveTargetId.value = moveOptions.value[0]?.value ?? ''
    moveOpen.value = true
}

async function moveSelected(): Promise<void> {
    if (!moveTargetId.value) {
        return
    }
    if (await runBatch({ action: 'move', listId: moveTargetId.value })) {
        moveOpen.value = false
    }
}

function openTagDialog(): void {
    batchTagId.value = batchTagOptions.value[0]?.value ?? ''
    tagOpen.value = true
}

async function tagSelected(): Promise<void> {
    if (!batchTagId.value) {
        return
    }
    if (await runBatch({ action: 'addTags', tagIds: [batchTagId.value] })) {
        tagOpen.value = false
    }
}

function requestBatchDelete(): void {
    if (userSettings.value.confirmDelete) {
        batchDeleteOpen.value = true
        return
    }
    void deleteSelected()
}

async function deleteSelected(): Promise<void> {
    if (await runBatch({ action: 'delete' })) {
        batchDeleteOpen.value = false
    }
}

function changeTagFilter(value: string | number | null | undefined): void {
    const nextTag = typeof value === 'string' && value !== 'all' ? value : ''
    selectedTagId.value = nextTag
    const query = { ...route.query }
    if (nextTag) {
        query.tag = nextTag
    } else {
        delete query.tag
    }
    void router.replace({ query })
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
    if (sortMode.value === 'manual') {
        applyLocal(insertCreatedTask(tasks.value, task, userSettings.value.addToTop))
        return
    }
    // 非手动排序由服务端决定位置，重新拉取避免即时位置与刷新后不一致。
    void load()
}

function onTaskUpdated(task: TaskDto): void {
    replace(task)
    void refreshSmartCounts()
}

function onTaskDeleted(): void {
    if (selectedTaskId.value) {
        removeLocal(selectedTaskId.value)
    }
    closeDetail()
}

async function onBackgroundChanged(): Promise<void> {
    await refresh(true)
}

async function onListCopied(listId: string): Promise<void> {
    await refresh(true)
    await navigateTo(`/lists/${listId}`)
}

async function toggleTask(task: TaskDto): Promise<void> {
    actionError.value = ''
    const completing = task.status !== 'done'
    try {
        await toggle(task)
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
        return
    }
    // 重复任务完成一次 occurrence 后状态仍可能是 todo，按动作前状态判定一次完成。
    if (completing) {
        playCompletionSound()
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
    void openTaskDetail(taskId)
}

async function openCreateTask(): Promise<void> {
    await openTaskCreate({ listId: list.value?.id })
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

.batch-bar {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 4px 0;
    padding: 8px 12px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
}

.batch-bar__count {
    font-size: 14px;
    font-weight: 600;
}

.batch-bar__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}

.batch-dialog__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 500;
}

.batch-dialog__empty {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.batch-dialog__actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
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

.task-create-entry {
    display: none;
    margin-left: auto;
}

@media (width >= 768px) {
    .task-create-entry {
        display: inline-flex;
    }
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
