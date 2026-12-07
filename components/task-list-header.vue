<template>
    <header class="task-list-header" :class="{'task-list-header--desktop-only': hideOnMobile}">
        <div class="task-list-header__main">
            <span class="task-list-header__emoji" aria-hidden="true">{{ emoji }}</span>
            <div class="task-list-header__text">
                <h1>{{ title }}</h1>
                <p>{{ count }} 个任务</p>
            </div>
        </div>
        <div v-if="showActions" class="task-list-header__actions">
            <button type="button" class="header-action">
                共享
            </button>
            <button
                type="button"
                class="header-action"
                aria-label="列表更多操作"
            >
                ⋯
            </button>
        </div>
    </header>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    title: string
    emoji?: string
    count?: number
    hideOnMobile?: boolean
    showActions?: boolean
}>(), {
    emoji: '🍓',
    count: 0,
    hideOnMobile: true,
    showActions: true,
})
</script>

<style scoped lang="scss">
.task-list-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 64px;
    padding: 8px 12px 12px;
    border-bottom: 1px solid var(--caomei-color-border);
}

.task-list-header__main {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 12px;
}

.task-list-header__emoji {
    font-size: 24px;
    line-height: 1;
}

.task-list-header__text {
    min-width: 0;
}

.task-list-header__text h1 {
    overflow: hidden;
    margin: 0;
    font-size: 20px;
    line-height: 1.4;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.task-list-header__text p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    line-height: 18px;
}

.task-list-header__actions {
    display: flex;
    flex: 0 0 auto;
    gap: 8px;
}

.header-action {
    min-width: 36px;
    min-height: 36px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
}

.header-action:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
}

@media (width <= 767px) {
    .header-action {
        min-width: 44px;
        min-height: 44px;
    }
}

@media (width <= 1023px) {
    .task-list-header--desktop-only {
        display: none;
    }
}
</style>
