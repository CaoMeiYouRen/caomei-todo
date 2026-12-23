<template>
    <div class="search-page">
        <header class="search-page__header">
            <h1>{{ t('search.title') }}</h1>
            <p>{{ t('search.subtitle') }}</p>
        </header>

        <form
            class="search-form"
            role="search"
            @submit.prevent="runSearch"
        >
            <input
                v-model="query"
                class="search-form__input"
                type="search"
                :placeholder="t('search.placeholder')"
                :aria-label="t('search.keywordAria')"
                maxlength="200"
            >
            <CaomeiButton
                type="submit"
                variant="primary"
                :loading="loading"
            >
                {{ t('search.button') }}
            </CaomeiButton>
        </form>

        <label class="search-filter">
            <input v-model="includeCompleted" type="checkbox">
            <span>{{ t('search.includeCompleted') }}</span>
        </label>

        <p
            v-if="error"
            class="search-page__error"
            role="alert"
        >
            {{ error }}
        </p>

        <p v-if="!query.trim()" class="search-page__state">
            {{ t('search.emptyStart') }}
        </p>

        <template v-else>
            <section
                v-if="result.lists.length"
                class="search-section"
                :aria-label="t('search.matchListsAria')"
            >
                <h2>{{ t('search.listsTitle') }} <span>{{ result.lists.length }}</span></h2>
                <ul class="search-lists">
                    <li v-for="list in result.lists" :key="list.id">
                        <NuxtLink :to="`/lists/${list.id}`" class="search-list">
                            <span class="search-list__icon" aria-hidden="true">{{ list.icon || '📋' }}</span>
                            <span class="search-list__body">
                                <span class="search-list__name">{{ list.name }}</span>
                                <span class="search-list__meta">{{ t('search.listMeta', {incomplete: list.incompleteTasks, total: list.totalTasks}) }}</span>
                            </span>
                        </NuxtLink>
                    </li>
                </ul>
            </section>

            <section
                v-if="result.tasks.length"
                class="search-section"
                aria-label="匹配的任务"
            >
                <h2>任务 <span>{{ result.tasks.length }}</span></h2>
                <div class="task-list" role="list">
                    <TaskListItem
                        v-for="task in result.tasks"
                        :key="task.id"
                        :task="task"
                        :list-name="task.listName"
                        @toggle="toggleTask(task)"
                        @open="openTask(task.id)"
                        @toggle-important="toggleImportant(task)"
                    />
                </div>
            </section>

            <p v-if="!loading && !result.tasks.length && !result.lists.length" class="search-page__state">
                没有匹配「{{ query.trim() }}」的结果。
            </p>
        </template>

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
const { t } = useI18n({ useScope: 'global' })
import type { SearchResponse } from '~~/shared/types/search'
import type { SmartTaskDto } from '~~/shared/types/smart-lists'

const route = useRoute()
const router = useRouter()
const { openTaskDetail } = useTaskNavigation()
const query = ref(typeof route.query.q === 'string' ? route.query.q : '')
const includeCompleted = ref(route.query.includeCompleted === 'true')
const loading = ref(false)
const error = ref('')
const result = ref<SearchResponse>({ tasks: [], lists: [] })
const selectedTaskId = ref('')
const isDesktop = ref(false)
const requestFetch = useRequestFetch()
const { refresh: refreshLists } = useLists()
const { refresh: refreshCounts } = useSmartListCounts()
const { refresh: refreshPreferences } = useUserPreferences()
const { play: playCompletionSound } = useCompletionSound()

await refreshPreferences()

const detailOpen = computed({
    get: () => Boolean(selectedTaskId.value),
    set: (value: boolean) => {
        if (!value) {
            selectedTaskId.value = ''
        }
    },
})

let mediaQuery: MediaQueryList | null = null
let searchTimer: ReturnType<typeof setTimeout> | null = null

function onViewportChange(event: MediaQueryListEvent | MediaQueryList): void {
    isDesktop.value = event.matches
}

onMounted(() => {
    mediaQuery = window.matchMedia('(min-width: 1024px)')
    onViewportChange(mediaQuery)
    mediaQuery.addEventListener('change', onViewportChange)
    if (query.value.trim()) {
        void runSearch()
    }
})

onBeforeUnmount(() => {
    mediaQuery?.removeEventListener('change', onViewportChange)
    if (searchTimer) {
        clearTimeout(searchTimer)
    }
})

watch(query, () => {
    if (searchTimer) {
        clearTimeout(searchTimer)
    }
    searchTimer = setTimeout(() => {
        void runSearch()
    }, 300)
})

watch(includeCompleted, () => {
    if (query.value.trim()) {
        void runSearch()
    }
})

async function syncSearchQuery(keyword: string): Promise<void> {
    const currentQ = typeof route.query.q === 'string' ? route.query.q : ''
    const currentInclude = route.query.includeCompleted === 'true'
    if (currentQ === keyword && currentInclude === includeCompleted.value) {
        return
    }
    const nextQuery = { ...route.query }
    if (keyword) {
        nextQuery.q = keyword
    } else {
        delete nextQuery.q
    }
    if (includeCompleted.value) {
        nextQuery.includeCompleted = 'true'
    } else {
        delete nextQuery.includeCompleted
    }
    await router.replace({ query: nextQuery })
}

async function runSearch(): Promise<void> {
    const keyword = query.value.trim()
    await syncSearchQuery(keyword)
    if (!keyword) {
        result.value = { tasks: [], lists: [] }
        return
    }
    loading.value = true
    error.value = ''
    try {
        result.value = await requestFetch<SearchResponse>('/api/search', {
            query: {
                q: keyword,
                includeCompleted: includeCompleted.value ? 'true' : 'false',
            },
        })
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    } finally {
        loading.value = false
    }
}

async function refreshAfterChange(): Promise<void> {
    await Promise.all([runSearch(), refreshLists(true), refreshCounts()])
}

async function patchTask(taskId: string, patch: Record<string, unknown>): Promise<boolean> {
    error.value = ''
    try {
        await requestFetch(`/api/tasks/${taskId}`, { method: 'PUT', body: patch })
        await refreshAfterChange()
        return true
    } catch (cause) {
        error.value = apiErrorMessage(cause)
        return false
    }
}

async function toggleTask(task: SmartTaskDto): Promise<void> {
    const completing = task.status !== 'done'
    if (await patchTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' }) && completing) {
        playCompletionSound()
    }
}

async function toggleImportant(task: SmartTaskDto): Promise<void> {
    await patchTask(task.id, { importance: task.importance > 0 ? 0 : 1 })
}

function openTask(taskId: string): void {
    if (isDesktop.value) {
        selectedTaskId.value = taskId
        return
    }
    void openTaskDetail(taskId)
}

async function onDetailUpdated(): Promise<void> {
    await refreshAfterChange()
    if (selectedTaskId.value && !result.value.tasks.some((task) => task.id === selectedTaskId.value)) {
        selectedTaskId.value = ''
    }
}

async function onDetailDeleted(): Promise<void> {
    selectedTaskId.value = ''
    await refreshAfterChange()
}
</script>

<style scoped lang="scss">
.search-page {
    display: flex;
    width: 100%;
    max-width: 860px;
    flex-direction: column;
    gap: 16px;
    margin: 0 auto;
    padding: 24px;
}

.search-page__header h1 {
    margin: 0 0 4px;
    font-size: 24px;
    line-height: 1.33;
}

.search-page__header p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.search-form {
    display: flex;
    align-items: center;
    gap: 8px;
}

.search-form__input {
    min-width: 0;
    min-height: 36px;
    flex: 1;
    padding: 8px 12px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    font: inherit;
}

.search-form__input:focus {
    border-color: var(--caomei-color-primary);
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.search-filter {
    display: inline-flex;
    min-height: 36px;
    align-items: center;
    gap: 8px;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 14px;
}

.search-filter input {
    width: 18px;
    height: 18px;
}

.search-page__error {
    margin: 0;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.search-page__state {
    margin: 0;
    padding: 12px;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.search-section {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.search-section h2 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0;
    padding: 0 12px;
    font-size: 14px;
    line-height: 1.5;
}

.search-section h2 span {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    font-weight: 400;
}

.search-lists {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.search-list {
    display: flex;
    min-height: 52px;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    color: var(--caomei-color-text);
    text-decoration: none;
}

.search-list:hover {
    background: var(--caomei-color-bg-elevated);
}

.search-list__icon {
    display: inline-flex;
    width: 36px;
    height: 36px;
    flex: 0 0 36px;
    align-items: center;
    justify-content: center;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    font-size: 18px;
}

.search-list__body {
    display: flex;
    min-width: 0;
    flex-direction: column;
}

.search-list__name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.search-list__meta {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.task-list {
    display: flex;
    flex-direction: column;
    padding: 4px 0;
}

@media (width <= 1023px) {
    .search-page {
        padding: 16px;
    }
}

@media (width <= 767px) {
    .search-page {
        gap: 12px;
        padding: 8px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .search-page__header h1 {
        display: none;
    }

    .search-form {
        flex-wrap: wrap;
    }
}

@media (width <= 767px) {
    .search-form__input,
    .search-filter {
        min-height: 44px;
    }

    .search-form :deep(.caomei-button) {
        min-height: 44px;
    }
}
</style>
