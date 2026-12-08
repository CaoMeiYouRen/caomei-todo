<template>
    <button
        type="button"
        class="calendar-event"
        :class="[
            `calendar-event--${event.kind}`,
            {
                'calendar-event--done': event.status === 'done',
                'calendar-event--overdue': event.overdue,
                'calendar-event--compact': compact
            }
        ]"
        :aria-label="ariaLabel"
        @click="emit('open', event.taskId)"
    >
        <span class="calendar-event__time">{{ timeLabel }}</span>
        <span class="calendar-event__text">
            <span v-if="event.kind === 'marker'" class="calendar-event__badge">AI</span>
            {{ event.title }}
        </span>
    </button>
</template>

<script setup lang="ts">
const { t, locale } = useI18n({ useScope: 'global' })
import type { CalendarEventDto } from '~~/shared/types/calendar'

const props = defineProps<{
    event: CalendarEventDto
    compact?: boolean
}>()

const emit = defineEmits<{
    open: [taskId: string]
}>()

const timeLabel = computed(() => {
    if (props.event.kind === 'marker' && props.event.allDay) {
        return 'AI'
    }
    if (props.event.allDay) {
        return t('calendar.allDay')
    }
    const start = new Date(props.event.start)
    const startLabel = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`
    if (props.event.kind !== 'scheduled' || !props.event.end || props.event.end === props.event.start) {
        return startLabel
    }
    const end = new Date(props.event.end)
    return `${startLabel}–${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`
})

const ariaLabel = computed(() => {
    const parts = [timeLabel.value, props.event.title, props.event.listName]
    if (props.event.kind === 'marker') {
        parts.push(t('calendar.aiMarker'))
    }
    if (props.event.status === 'done') {
        parts.push(t('calendar.done'))
    }
    if (props.event.overdue) {
        parts.push(t('calendar.overdue'))
    }
    return parts.filter(Boolean).join(locale.value === 'zh-CN' ? '，' : ', ')
})
</script>

<style scoped lang="scss">
.calendar-event {
    display: flex;
    width: 100%;
    min-width: 0;
    align-items: baseline;
    gap: 6px;
    padding: 3px 6px;
    border: 1px solid transparent;
    border-left: 3px solid var(--caomei-color-primary);
    border-radius: var(--caomei-radius-sm);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
    cursor: pointer;
    font: inherit;
    font-size: 12px;
    text-align: left;
}

.calendar-event:hover {
    border-color: var(--caomei-color-primary);
}

.calendar-event:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 1px;
}

.calendar-event__time {
    flex: 0 0 auto;
    color: var(--caomei-color-text-muted);
    font-size: 11px;
}

.calendar-event__text {
    min-width: 0;
    overflow: hidden;
    line-height: 1.4;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.calendar-event--scheduled {
    border-left-style: double;
    background: color-mix(in srgb, var(--caomei-color-primary) 12%, var(--caomei-color-bg));
}

.calendar-event--marker {
    border-left-style: dashed;
    border-left-color: var(--caomei-color-text-muted);
    background: transparent;
    color: var(--caomei-color-text-muted);
}

.calendar-event__badge {
    padding: 0 4px;
    border: 1px solid currentcolor;
    border-radius: 999px;
    font-size: 10px;
}

.calendar-event--done {
    opacity: 0.65;
}

.calendar-event--done .calendar-event__text {
    text-decoration: line-through;
}

.calendar-event--overdue {
    border-left-color: var(--caomei-color-danger);
}

.calendar-event--overdue .calendar-event__time {
    color: var(--caomei-color-danger);
}

.calendar-event--compact {
    padding: 2px 4px;
    border-left-width: 2px;
    font-size: 11px;
}

.calendar-event--compact .calendar-event__time {
    display: none;
}

@media (width <= 767px) {
    .calendar-event--compact {
        display: inline-block;
        width: 7px;
        height: 7px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: var(--caomei-color-primary);
    }

    .calendar-event--compact .calendar-event__text,
    .calendar-event--compact .calendar-event__time {
        display: none;
    }

    .calendar-event--compact.calendar-event--marker {
        background: transparent;
        box-shadow: inset 0 0 0 1px var(--caomei-color-text-muted);
    }

    .calendar-event--compact.calendar-event--done {
        opacity: 0.4;
    }
}
</style>
