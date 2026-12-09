<template>
    <div class="task-page">
        <NuxtLink to="/lists" class="task-page__back">
            <span aria-hidden="true">←</span>
            {{ t('tasks.backToList') }}
        </NuxtLink>
        <TaskDetailView
            v-if="taskId"
            :task-id="taskId"
            standalone
            @deleted="onDeleted"
        />
        <p v-else class="task-page__state">
            {{ t('tasks.notFound') + ' ' }}<NuxtLink to="/lists">{{ t('tasks.backToList') }}</NuxtLink>
        </p>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
const route = useRoute()
const { refresh: refreshPreferences } = useUserPreferences()

await refreshPreferences()

const taskId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')

async function onDeleted(): Promise<void> {
    await navigateTo('/lists')
}
</script>

<style scoped lang="scss">
.task-page {
    display: flex;
    width: 100%;
    max-width: 760px;
    flex-direction: column;
    gap: 8px;
    margin: 0 auto;
    padding: 16px;
}

.task-page__back {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
    text-decoration: none;
}

.task-page__back:hover {
    color: var(--caomei-color-text);
}

.task-page__state {
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}
</style>
