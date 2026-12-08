<template>
    <article
        class="task-item"
        :class="{
            'task-item--completed': completed,
            'task-item--draggable': draggable,
            'task-item--selected': selected,
            'task-item--selectable': selectable
        }"
    >
        <button
            v-if="selectable"
            type="button"
            class="task-item__select"
            :aria-label="selected ? t('tasks.unselectTask') : t('tasks.selectTask')"
            :aria-pressed="selected"
            @click="emit('select')"
        >
            <span class="task-item__select-box">
                <svg
                    v-if="selected"
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    aria-hidden="true"
                >
                    <path
                        d="M5 12.5 10 17l9-10"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    />
                </svg>
            </span>
        </button>

        <button
            v-if="draggable && !selectable"
            type="button"
            class="drag-handle task-item__drag"
            :aria-label="t('tasks.dragSort')"
            tabindex="-1"
        >
            <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
            >
                <path
                    d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                />
            </svg>
        </button>

        <button
            v-if="!selectable && !readonly"
            type="button"
            class="task-item__check"
            :aria-label="completed ? t('tasks.markIncomplete') : t('tasks.complete')"
            :aria-pressed="completed"
            @click="emit('toggle')"
        >
            <span class="task-item__check-dot">
                <svg
                    v-if="completed"
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    aria-hidden="true"
                >
                    <path
                        d="M5 12.5 10 17l9-10"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    />
                </svg>
            </span>
        </button>

        <button
            type="button"
            class="task-item__main"
            :title="task.title"
            @click="selectable ? emit('select') : emit('open')"
        >
            <span class="task-item__title">{{ task.title }}</span>
            <span v-if="stepsLabel || dueLabel || hasNotes || listName || task.tags.length || task.rrule || task.assigneeType === 'user'" class="task-item__meta">
                <span v-if="listName" class="task-item__list">{{ listName }}</span>
                <span v-if="task.assigneeType === 'user'" class="task-item__assignee">{{ t('tasks.assigned') }}</span>
                <span
                    v-for="tag in task.tags.slice(0, 2)"
                    :key="tag.id"
                    class="task-item__tag"
                >#{{ tag.name }}</span>
                <span v-if="stepsLabel" class="task-item__chip">
                    <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        aria-hidden="true"
                    >
                        <path
                            d="M5 7h14M5 12h14M5 17h9"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                        />
                    </svg>
                    {{ stepsLabel }}
                </span>
                <span
                    v-if="dueLabel"
                    class="task-item__due"
                    :class="{'task-item__due--overdue': overdue}"
                >
                    {{ dueLabel }}
                </span>
                <span
                    v-if="task.rrule"
                    class="task-item__repeat"
                    :aria-label="t('tasks.repeatBadge')"
                >↻</span>
                <span
                    v-if="hasNotes"
                    class="task-item__note"
                    :aria-label="t('tasks.hasNotes')"
                >
                    <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        aria-hidden="true"
                    >
                        <path
                            d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linejoin="round"
                        />
                    </svg>
                </span>
            </span>
        </button>

        <button
            v-if="!selectable && !readonly"
            type="button"
            class="task-item__star"
            :class="{'task-item__star--active': task.importance > 0}"
            :aria-label="task.importance > 0 ? t('tasks.unstar') : t('tasks.star')"
            :aria-pressed="task.importance > 0"
            @click="emit('toggle-important')"
        >
            <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
            >
                <path
                    d="m12 3.5 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5Z"
                    :fill="task.importance > 0 ? 'currentColor' : 'none'"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linejoin="round"
                />
            </svg>
        </button>
    </article>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { TaskDto } from '~~/shared/types/tasks'
import { isOverdue } from '~~/shared/utils/dates'
import { useAppDate } from '~/composables/use-app-date'

const props = defineProps<{
    task: TaskDto
    listName?: string
    draggable?: boolean
    selectable?: boolean
    selected?: boolean
    readonly?: boolean
}>()

const emit = defineEmits<{
    toggle: []
    open: []
    'toggle-important': []
    select: []
}>()

const completed = computed(() => props.task.status === 'done')
const stepsDone = computed(() => props.task.steps.filter((step) => step.done).length)
const stepsLabel = computed(() => props.task.steps.length ? `${stepsDone.value}/${props.task.steps.length}` : '')
const { dueLabel: formatDue } = useAppDate()
const dueLabel = computed(() => formatDue(props.task.dueAt))
const overdue = computed(() => isOverdue(props.task.dueAt) && !completed.value)
const hasNotes = computed(() => Boolean(props.task.notes?.trim()))
</script>

<style scoped lang="scss">
.task-item {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    min-height: 52px;
    padding: 4px 4px 4px 0;
    border-radius: var(--caomei-radius-md);
}

.task-item--draggable {
    padding-left: 2px;
}

.task-item:hover {
    background: var(--caomei-color-bg-elevated);
}

.task-item__drag {
    display: inline-flex;
    touch-action: manipulation;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: grab;
}

.task-item__drag:active {
    cursor: grabbing;
}

.task-item__check {
    display: inline-flex;
    touch-action: manipulation;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
}

.task-item__check-dot {
    display: inline-flex;
    width: 22px;
    height: 22px;
    align-items: center;
    justify-content: center;
    border: 2px solid var(--caomei-color-control-border);
    border-radius: 50%;
    background: transparent;
    color: var(--caomei-color-bg);
    transition: background-color var(--caomei-motion-duration-base) var(--caomei-motion-ease-standard);
}

.task-item__check:hover .task-item__check-dot {
    border-color: var(--caomei-color-primary);
}

.task-item--completed .task-item__check-dot {
    border-color: var(--caomei-color-primary);
    background: var(--caomei-color-primary);
}

.task-item__main {
    display: flex;
    touch-action: manipulation;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    padding: 8px 0;
    border: 0;
    background: transparent;
    color: var(--caomei-color-text);
    cursor: pointer;
    font: inherit;
    text-align: left;
}

.task-item__title {
    overflow: hidden;
    font-size: 16px;
    line-height: 1.5;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.task-item--completed .task-item__title {
    color: var(--caomei-color-text-muted);
    text-decoration: line-through;
}

.task-item__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    line-height: 20px;
}

.task-item__chip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
}

.task-item__select {
    display: inline-flex;
    touch-action: manipulation;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--caomei-color-bg);
    cursor: pointer;
}

.task-item__select-box {
    display: inline-flex;
    width: 22px;
    height: 22px;
    align-items: center;
    justify-content: center;
    border: 2px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-sm);
}

.task-item--selected .task-item__select-box {
    border-color: var(--caomei-color-primary);
    background: var(--caomei-color-primary);
}

.task-item--selected {
    background: var(--caomei-color-bg-elevated);
}

.task-item__tag {
    max-width: 100px;
    overflow: hidden;
    color: var(--caomei-color-primary);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.task-item__assignee {
    padding: 0 5px;
    border-radius: 999px;
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text-muted);
    font-size: 11px;
    line-height: 18px;
}

.task-item__list {
    max-width: 140px;
    overflow: hidden;
    padding: 0 6px;
    border-radius: var(--caomei-radius-sm);
    background: var(--caomei-color-bg-elevated);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.task-item__due--overdue {
    color: var(--caomei-color-danger);
}

.task-item__note {
    display: inline-flex;
    align-items: center;
}

.task-item__star {
    display: inline-flex;
    touch-action: manipulation;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
}

.task-item__star:hover,
.task-item__star--active {
    color: #d97706;
}

@media (width <= 767px) {
    .task-item__main {
        padding: 6px 0;
    }

    .task-item__title {
        font-size: 15px;
    }
}
</style>
