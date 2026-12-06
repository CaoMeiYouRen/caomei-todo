<template>
    <div class="task-page">
        <NuxtLink to="/lists" class="task-page__back">
            <span aria-hidden="true">←</span>
            返回列表
        </NuxtLink>
        <TaskDetailView
            v-if="taskId"
            :task-id="taskId"
            standalone
            @deleted="onDeleted"
        />
        <p v-else class="task-page__state">
            任务不存在。<NuxtLink to="/lists">返回列表</NuxtLink>
        </p>
    </div>
</template>

<script setup lang="ts">
const route = useRoute()

const taskId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')

useHead({ title: '任务详情 · caomei-todo' })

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
