<template>
    <article class="task-row" :class="{'task-row--completed': completed}">
        <button
            class="task-check"
            type="button"
            :aria-label="completed ? t('tasks.markIncomplete') : t('tasks.complete')"
            :aria-pressed="completed"
            @click="$emit('toggle')"
        >
            <span class="task-check__dot" />
        </button>

        <div class="task-main">
            <button
                class="task-title"
                type="button"
                :title="title"
                @click="$emit('open')"
            >
                {{ title }}
            </button>
            <div class="task-meta">
                <span v-if="steps" class="task-meta__item">{{ t('tasks.steps') }} {{ steps }}</span>
                <span
                    v-if="due"
                    class="task-meta__item"
                    :class="{'task-meta__item--overdue': overdue}"
                >
                    {{ due }}
                </span>
                <span
                    v-if="important"
                    class="task-star"
                    :aria-label="t('nav.important')"
                >★</span>
            </div>
        </div>
    </article>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
withDefaults(defineProps<{
    title: string
    completed?: boolean
    steps?: string
    due?: string
    overdue?: boolean
    important?: boolean
}>(), {
    completed: false,
    steps: '',
    due: '',
    overdue: false,
    important: false,
})

defineEmits<{
    toggle: []
    open: []
}>()
</script>

<style scoped lang="scss">
.task-row {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    min-height: 52px;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
}

.task-row:hover {
    background: var(--caomei-color-bg-elevated);
}

.task-check {
    display: inline-flex;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    margin: -8px 0 -8px -12px;
    border: 0;
    background: transparent;
    cursor: pointer;
}

.task-check__dot {
    width: 20px;
    height: 20px;
    border: 2px solid var(--caomei-color-control-border);
    border-radius: 50%;
}

.task-check:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -4px;
    border-radius: var(--caomei-radius-full);
}

.task-check[aria-pressed='true'] .task-check__dot {
    border-color: var(--caomei-color-success-solid);
    background: var(--caomei-color-success-solid);
}

.task-main {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 2px;
}

.task-title {
    display: -webkit-box;
    overflow: hidden;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--caomei-color-text);
    cursor: pointer;
    font: inherit;
    line-height: 1.5;
    text-align: left;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
}

.task-row--completed .task-title {
    color: var(--caomei-color-text-muted);
    text-decoration: line-through;
}

.task-meta {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    line-height: 18px;
}

.task-meta__item--overdue {
    color: var(--caomei-color-danger-text);
}

.task-star {
    color: var(--caomei-color-warning);
    line-height: 1;
}

@media (width <= 767px) {
    .task-row {
        min-height: 56px;
        padding-inline: 16px;
    }

    .task-check {
        margin-left: -16px;
    }
}
</style>
