<template>
    <div class="lists-page page-shell">
        <header class="lists-page__header">
            <div class="lists-page__intro">
                <h1>{{ t('lists.title') }}</h1>
                <p>{{ t('lists.subtitle') }}</p>
            </div>
            <div class="lists-page__actions">
                <CaomeiButton variant="secondary" @click="openGroupCreate">
                    {{ t('lists.newGroup') }}
                </CaomeiButton>
                <CaomeiButton variant="primary" @click="openListCreate">
                    {{ t('lists.newList') }}
                </CaomeiButton>
            </div>
        </header>

        <p
            v-if="error"
            class="lists-page__error"
            role="alert"
        >
            {{ error }}
        </p>

        <section
            v-for="group in groupedLists"
            :key="group.id"
            class="list-group"
            :aria-label="group.name"
        >
            <header class="list-group__header">
                <div class="list-group__title">
                    <h2>{{ group.name }}</h2>
                    <span>{{ t('lists.groupLists', {count: group.lists.length}) }}</span>
                </div>
                <div class="list-group__actions">
                    <CaomeiButton
                        size="sm"
                        variant="ghost"
                        @click="openGroupRename(group)"
                    >
                        {{ t('lists.rename') }}
                    </CaomeiButton>
                    <CaomeiButton
                        size="sm"
                        variant="ghost"
                        tone="danger"
                        @click="askDeleteGroup(group)"
                    >
                        {{ t('lists.delete') }}
                    </CaomeiButton>
                </div>
            </header>

            <ul v-if="group.lists.length" class="list-grid">
                <li
                    v-for="list in group.lists"
                    :key="list.id"
                    class="list-card"
                >
                    <NuxtLink :to="`/lists/${list.id}`" class="list-card__link">
                        <span
                            class="list-card__icon"
                            :style="list.color ? {background: list.color} : undefined"
                            aria-hidden="true"
                        >{{ list.icon || '📋' }}</span>
                        <span class="list-card__body">
                            <span class="list-card__name">{{ list.name }}</span>
                            <span class="list-card__meta">
                                {{ t('lists.listMeta', {incomplete: list.incompleteTasks, total: list.totalTasks}) }}
                            </span>
                        </span>
                    </NuxtLink>
                    <div class="list-card__actions">
                        <CaomeiButton
                            size="sm"
                            variant="ghost"
                            @click="openListEdit(list)"
                        >
                            {{ t('lists.edit') }}
                        </CaomeiButton>
                        <CaomeiButton
                            size="sm"
                            variant="ghost"
                            tone="danger"
                            @click="askDeleteList(list)"
                        >
                            {{ t('lists.delete') }}
                        </CaomeiButton>
                    </div>
                </li>
            </ul>
            <p v-else class="list-group__empty">
                {{ t('lists.emptyGroup') }}
            </p>
        </section>

        <section class="list-group" :aria-label="t('lists.ungrouped')">
            <header class="list-group__header">
                <div class="list-group__title">
                    <h2>{{ t('lists.ungrouped') }}</h2>
                    <span>{{ t('lists.groupLists', {count: ungroupedLists.length}) }}</span>
                </div>
            </header>

            <ul v-if="ungroupedLists.length" class="list-grid">
                <li
                    v-for="list in ungroupedLists"
                    :key="list.id"
                    class="list-card"
                >
                    <NuxtLink :to="`/lists/${list.id}`" class="list-card__link">
                        <span
                            class="list-card__icon"
                            :style="list.color ? {background: list.color} : undefined"
                            aria-hidden="true"
                        >{{ list.icon || '📋' }}</span>
                        <span class="list-card__body">
                            <span class="list-card__name">{{ list.name }}</span>
                            <span class="list-card__meta">
                                {{ t('lists.listMeta', {incomplete: list.incompleteTasks, total: list.totalTasks}) }}
                            </span>
                        </span>
                    </NuxtLink>
                    <div class="list-card__actions">
                        <CaomeiButton
                            size="sm"
                            variant="ghost"
                            @click="openListEdit(list)"
                        >
                            {{ t('lists.edit') }}
                        </CaomeiButton>
                        <CaomeiButton
                            size="sm"
                            variant="ghost"
                            tone="danger"
                            @click="askDeleteList(list)"
                        >
                            {{ t('lists.delete') }}
                        </CaomeiButton>
                    </div>
                </li>
            </ul>
            <p v-else class="list-group__empty">
                {{ t('lists.emptyUngrouped') }}
            </p>
        </section>

        <ListFormDialog
            v-model:open="listDialogOpen"
            :list="editingList"
            :groups="groups"
            @saved="onListSaved"
        />
        <GroupFormDialog
            v-model:open="groupDialogOpen"
            :group="editingGroup"
            @saved="onGroupSaved"
        />

        <CaomeiDialog
            :open="pendingDelete !== null"
            :title="deleteTitle"
            size="sm"
            @update:open="closeDeleteDialog"
        >
            <p class="delete-copy">
                {{ deleteDescription }}
            </p>
            <p
                v-if="deleteError"
                class="delete-error"
                role="alert"
            >
                {{ deleteError }}
            </p>
            <template #footer>
                <div class="delete-actions">
                    <CaomeiButton variant="ghost" @click="closeDeleteDialog(false)">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        tone="danger"
                        :loading="deleting"
                        @click="confirmDelete"
                    >
                        {{ t('lists.delete') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { TodoListGroup, TodoListSummary } from '~~/shared/types/lists'

interface PendingDelete {
    kind: 'list' | 'group'
    id: string
    name: string
}

const { groups, lists, error, refresh, deleteList, deleteGroup } = useLists()

await refresh()

const listDialogOpen = ref(false)
const groupDialogOpen = ref(false)
const editingList = ref<TodoListSummary | null>(null)
const editingGroup = ref<TodoListGroup | null>(null)
const pendingDelete = ref<PendingDelete | null>(null)
const deleting = ref(false)
const deleteError = ref('')

const ungroupedLists = computed(() => lists.value.filter((list) => !list.groupId))

const groupedLists = computed(() => groups.value.map((group) => ({
    ...group,
    lists: lists.value.filter((list) => list.groupId === group.id),
})))

const deleteTitle = computed(() => pendingDelete.value?.kind === 'group' ? t('lists.deleteGroupTitle') : t('lists.deleteListTitle'))

const deleteDescription = computed(() => {
    const target = pendingDelete.value
    if (!target) {
        return ''
    }
    if (target.kind === 'group') {
        return t('lists.deleteGroupDesc', { name: target.name })
    }
    return t('lists.deleteListDesc', { name: target.name })
})

function openListCreate(): void {
    editingList.value = null
    listDialogOpen.value = true
}

function openListEdit(list: TodoListSummary): void {
    editingList.value = list
    listDialogOpen.value = true
}

function openGroupCreate(): void {
    editingGroup.value = null
    groupDialogOpen.value = true
}

function openGroupRename(group: TodoListGroup): void {
    editingGroup.value = group
    groupDialogOpen.value = true
}

function onListSaved(): void {
    listDialogOpen.value = false
}

function onGroupSaved(): void {
    groupDialogOpen.value = false
}

function askDeleteList(list: TodoListSummary): void {
    deleteError.value = ''
    pendingDelete.value = { kind: 'list', id: list.id, name: list.name }
}

function askDeleteGroup(group: TodoListGroup): void {
    deleteError.value = ''
    pendingDelete.value = { kind: 'group', id: group.id, name: group.name }
}

function closeDeleteDialog(open = false): void {
    if (!open && !deleting.value) {
        pendingDelete.value = null
        deleteError.value = ''
    }
}

async function confirmDelete(): Promise<void> {
    const target = pendingDelete.value
    if (!target || deleting.value) {
        return
    }
    deleting.value = true
    deleteError.value = ''
    try {
        if (target.kind === 'group') {
            await deleteGroup(target.id)
        } else {
            await deleteList(target.id)
        }
        pendingDelete.value = null
    } catch (cause) {
        deleteError.value = apiErrorMessage(cause)
    } finally {
        deleting.value = false
    }
}
</script>

<style scoped lang="scss">
.lists-page {
    display: flex;
    max-width: 960px;
    flex-direction: column;
    gap: 24px;
}

.lists-page__header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
}

.lists-page__intro p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.lists-page__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.lists-page__error {
    margin: 0;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.list-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.list-group__header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.list-group__title {
    display: flex;
    align-items: baseline;
    gap: 8px;
}

.list-group__title h2 {
    margin: 0;
    font-size: 16px;
    line-height: 1.5;
}

.list-group__title span {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.list-group__actions {
    display: flex;
    gap: 4px;
}

.list-group__empty {
    margin: 0;
    padding: 12px;
    border: 1px dashed var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.list-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.list-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 12px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
}

.list-card__link {
    display: flex;
    min-height: 44px;
    align-items: center;
    gap: 12px;
    color: var(--caomei-color-text);
    text-decoration: none;
}

.list-card__icon {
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

.list-card__body {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
}

.list-card__name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.list-card__meta {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.list-card__actions {
    display: flex;
    justify-content: flex-end;
    gap: 4px;
}

.delete-copy {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.delete-error {
    margin: 8px 0 0;
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.delete-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}

@media (width <= 767px) {
    .lists-page {
        gap: 16px;
        padding: 0 16px 16px;
    }

    .lists-page__intro h1 {
        display: none;
    }
}
</style>
