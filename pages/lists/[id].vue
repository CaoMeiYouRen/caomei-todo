<template>
    <div class="list-detail-page page-shell">
        <TaskListHeader
            v-if="list"
            :title="list.name"
            :emoji="list.icon || '📋'"
            :count="list.totalTasks"
            :hide-on-mobile="false"
        />

        <section
            v-if="list"
            class="list-detail__body"
            aria-label="列表任务"
        >
            <p class="list-detail__empty">
                这个列表还没有任务。任务捕获与详情将在下一步接入。
            </p>
        </section>

        <section v-else-if="!refreshing" class="list-detail__body">
            <p class="list-detail__empty">
                列表不存在或已删除。
            </p>
            <NuxtLink to="/lists">返回列表</NuxtLink>
        </section>
    </div>
</template>

<script setup lang="ts">
const route = useRoute()
const { lists, refreshing, refresh } = useLists()

await refresh()

const listId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const list = computed(() => lists.value.find((item) => item.id === listId.value))

useHead(() => ({
    title: list.value ? `${list.value.name} · caomei-todo` : '列表 · caomei-todo',
}))
</script>

<style scoped lang="scss">
.list-detail-page {
    max-width: 760px;
}

.list-detail__body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px 12px;
}

.list-detail__empty {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}
</style>
