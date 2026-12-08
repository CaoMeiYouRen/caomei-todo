<template>
    <div class="trash-page">
        <header class="trash-page__header">
            <div>
                <h1>{{ t('trash.title') }}</h1>
                <p>{{ t('trash.subtitle') }}</p>
            </div>
            <CaomeiButton
                v-if="data.totalTasks || data.totalLists"
                tone="danger"
                variant="secondary"
                @click="clearOpen = true"
            >
                {{ t('trash.clear') }}
            </CaomeiButton>
        </header>

        <p
            v-if="error"
            class="trash-page__error"
            role="alert"
        >
            {{ error }}
        </p>

        <p v-if="loading && !data.totalTasks && !data.totalLists" class="trash-page__state">
            {{ t('trash.loading') }}
        </p>

        <template v-else>
            <section
                v-if="data.lists.length"
                class="trash-section"
                :aria-label="t('trash.listsAria')"
            >
                <h2>{{ t('trash.lists') }} <span>{{ data.totalLists }}</span></h2>
                <ul class="trash-list">
                    <li
                        v-for="list in data.lists"
                        :key="list.id"
                        class="trash-item"
                    >
                        <span class="trash-item__icon" aria-hidden="true">{{ list.icon || '📋' }}</span>
                        <span class="trash-item__body">
                            <span class="trash-item__title">{{ list.name }}</span>
                            <span class="trash-item__meta">
                                {{ t('trash.listMeta', {count: list.taskCount, time: formatDateTime(list.deletedAt)}) }}
                            </span>
                        </span>
                        <CaomeiButton
                            size="sm"
                            variant="secondary"
                            @click="restoreList(list.id)"
                        >
                            {{ t('trash.restore') }}
                        </CaomeiButton>
                    </li>
                </ul>
            </section>

            <section
                v-if="data.tasks.length"
                class="trash-section"
                :aria-label="t('trash.tasksAria')"
            >
                <h2>{{ t('trash.tasks') }} <span>{{ data.totalTasks }}</span></h2>
                <ul class="trash-list">
                    <li
                        v-for="task in data.tasks"
                        :key="task.id"
                        class="trash-item"
                    >
                        <span class="trash-item__icon" aria-hidden="true">✓</span>
                        <span class="trash-item__body">
                            <span class="trash-item__title">{{ task.title }}</span>
                            <span class="trash-item__meta">
                                {{ t('trash.taskMeta', {list: task.listName, time: formatDateTime(task.deletedAt)}) }}
                            </span>
                        </span>
                        <CaomeiButton
                            size="sm"
                            variant="secondary"
                            :disabled="task.listDeleted"
                            :title="task.listDeleted ? t('trash.restoreListFirst') : undefined"
                            @click="restoreTask(task.id)"
                        >
                            {{ task.listDeleted ? t('trash.restoreFirst') : t('trash.restore') }}
                        </CaomeiButton>
                    </li>
                </ul>
            </section>

            <p v-if="!data.totalTasks && !data.totalLists" class="trash-page__state">
                {{ t('trash.empty') }}
            </p>

            <div v-if="pageCount > 1" class="trash-pagination">
                <CaomeiButton
                    size="sm"
                    variant="ghost"
                    :disabled="page <= 1"
                    @click="load((page - 2) * 20)"
                >
                    {{ t('trash.prev') }}
                </CaomeiButton>
                <span>{{ page }} / {{ pageCount }}</span>
                <CaomeiButton
                    size="sm"
                    variant="ghost"
                    :disabled="page >= pageCount"
                    @click="load((page) * 20)"
                >
                    {{ t('trash.next') }}
                </CaomeiButton>
            </div>
        </template>

        <CaomeiDialog
            :open="clearOpen"
            :title="t('trash.clearTitle')"
            size="sm"
            @update:open="clearOpen = $event"
        >
            <p class="trash-page__state">
                {{ t('trash.clearConfirm', {lists: data.totalLists, tasks: data.totalTasks}) }}
            </p>
            <p
                v-if="clearError"
                class="trash-page__error"
                role="alert"
            >
                {{ clearError }}
            </p>
            <template #footer>
                <div class="trash-page__dialog-actions">
                    <CaomeiButton variant="ghost" @click="clearOpen = false">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        tone="danger"
                        :loading="clearing"
                        @click="confirmClear"
                    >
                        {{ t('trash.deleteForever') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })

const { data, loading, error, page, pageCount, load, restoreTask, restoreList, clear } = useTrash()

await load()

const clearOpen = ref(false)
const clearing = ref(false)
const clearError = ref('')

async function confirmClear(): Promise<void> {
    if (clearing.value) {
        return
    }
    clearing.value = true
    clearError.value = ''
    try {
        await clear()
        clearOpen.value = false
    } catch (cause) {
        clearError.value = apiErrorMessage(cause)
    } finally {
        clearing.value = false
    }
}

const { dateTime } = useAppDate()

function formatDateTime(value: string): string {
    return dateTime(value)
}
</script>

<style scoped lang="scss">
.trash-page {
    display: flex;
    width: 100%;
    max-width: 860px;
    flex-direction: column;
    gap: 20px;
    margin: 0 auto;
    padding: 24px;
}

.trash-page__header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
}

.trash-page__header h1 {
    margin: 0 0 4px;
    font-size: 24px;
    line-height: 1.33;
}

.trash-page__header p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.trash-page__error {
    margin: 0;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.trash-page__state {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.trash-section {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.trash-section h2 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0;
    padding: 0 12px;
    font-size: 15px;
    line-height: 1.5;
}

.trash-section h2 span {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    font-weight: 400;
}

.trash-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.trash-item {
    display: flex;
    min-height: 56px;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
}

.trash-item:hover {
    background: var(--caomei-color-bg-elevated);
}

.trash-item__icon {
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

.trash-item__body {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
}

.trash-item__title {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.trash-item__meta {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.trash-pagination {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.trash-page__dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}

@media (width <= 767px) {
    .trash-page {
        padding: 8px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .trash-page__header h1 {
        display: none;
    }
}
</style>
