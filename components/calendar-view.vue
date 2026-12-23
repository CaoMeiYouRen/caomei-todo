<template>
    <div
        class="calendar-page"
        tabindex="0"
        :aria-label="t('calendar.aria')"
        @keydown.left.prevent="shift(-1)"
        @keydown.right.prevent="shift(1)"
    >
        <header class="calendar-toolbar">
            <div class="calendar-toolbar__heading">
                <h1>{{ title }}</h1>
                <p>{{ t('calendar.subtitle') }}</p>
            </div>
            <div class="calendar-toolbar__actions">
                <CaomeiButton
                    variant="secondary"
                    @click="goToday"
                >
                    {{ t('calendar.today') }}
                </CaomeiButton>
                <CaomeiButton
                    variant="secondary"
                    :aria-label="t('calendar.prevRange')"
                    @click="shift(-1)"
                >
                    ‹
                </CaomeiButton>
                <CaomeiButton
                    variant="secondary"
                    :aria-label="t('calendar.nextRange')"
                    @click="shift(1)"
                >
                    ›
                </CaomeiButton>
                <div
                    class="calendar-switch"
                    role="group"
                    :aria-label="t('calendar.switch')"
                >
                    <button
                        type="button"
                        class="calendar-switch__button"
                        :aria-pressed="mode === 'week'"
                        @click="mode = 'week'"
                    >
                        {{ t('calendar.week') }}
                    </button>
                    <button
                        type="button"
                        class="calendar-switch__button"
                        :aria-pressed="mode === 'month'"
                        @click="mode = 'month'"
                    >
                        {{ t('calendar.month') }}
                    </button>
                </div>
            </div>
        </header>

        <p
            v-if="error"
            class="calendar-state calendar-state--error"
            role="alert"
        >
            {{ error }}
        </p>
        <p v-else-if="loading" class="calendar-state">
            {{ t('calendar.loading') }}
        </p>

        <section
            v-else-if="mode === 'week'"
            class="week-grid"
            :aria-label="t('calendar.weekView')"
        >
            <article
                v-for="day in days"
                :key="day"
                class="week-day"
                :class="{'week-day--today': day === todayKey}"
            >
                <header class="week-day__head">
                    <span class="week-day__weekday">{{ weekdayLabel(day) }}</span>
                    <span class="week-day__number">{{ dayNumber(day) }}</span>
                </header>
                <ul class="week-day__events">
                    <li
                        v-for="event in eventsByDay.get(day) ?? []"
                        :key="event.id"
                        class="week-day__item"
                    >
                        <CalendarEvent
                            :event="event"
                            @open="openTask"
                        />
                    </li>
                    <li
                        v-if="!(eventsByDay.get(day) ?? []).length"
                        class="week-day__empty"
                    >
                        {{ t('calendar.noPlan') }}
                    </li>
                </ul>
            </article>
        </section>

        <section
            v-else
            class="month-grid"
            :aria-label="t('calendar.monthView')"
        >
            <div
                v-for="day in days"
                :key="day"
                class="month-day"
                :class="{
                    'month-day--outside': !isSameMonth(day, anchorKey),
                    'month-day--today': day === todayKey
                }"
            >
                <span class="month-day__number">{{ dayNumber(day) }}</span>
                <ul class="month-day__events">
                    <li
                        v-for="event in (eventsByDay.get(day) ?? []).slice(0, 3)"
                        :key="event.id"
                        class="month-day__item"
                    >
                        <CalendarEvent
                            :event="event"
                            compact
                            @open="openTask"
                        />
                    </li>
                    <li
                        v-if="(eventsByDay.get(day) ?? []).length > 3"
                        class="month-day__more"
                    >
                        +{{ (eventsByDay.get(day) ?? []).length - 3 }}
                    </li>
                </ul>
            </div>
        </section>

        <p
            v-if="!loading && !error && events.length === 0"
            class="calendar-state calendar-state--empty"
        >
            {{ t('calendar.empty') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import type { CalendarEventDto, CalendarResponse } from '~~/shared/types/calendar'
import {
    addDaysKey,
    addMonthsKey,
    dayNumber,
    isSameMonth,
    monthGridDays,
    monthRange,
    weekDays,
    weekRange,
} from '~~/shared/calendar/grid'
import { currentTimeZone, localDateKey } from '~~/shared/utils/dates'
import { dateFromKey } from '~~/shared/calendar/grid'
import { weekTitleRange, weekdayIndex } from '~~/shared/calendar/labels'

const requestFetch = useRequestFetch()
const { settings: userSettings } = useUserPreferences()
const route = useRoute()
const router = useRouter()
const { openTaskDetail } = useTaskNavigation()
const todayKey = localDateKey()
const initialDate = typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date)
    ? route.query.date
    : todayKey
const anchorKey = ref(initialDate)
const mode = ref<'week' | 'month'>(route.query.view === 'month' ? 'month' : 'week')
const events = ref<CalendarEventDto[]>([])
const loading = ref(false)
const error = ref('')

const weekStart = computed(() => userSettings.value.weekStartsOn)
const days = computed(() => mode.value === 'week'
    ? weekDays(anchorKey.value, weekStart.value)
    : monthGridDays(anchorKey.value, weekStart.value))
const range = computed(() => mode.value === 'week'
    ? weekRange(anchorKey.value, weekStart.value)
    : monthRange(anchorKey.value, weekStart.value))
const { t, d } = useI18n({ useScope: 'global' })

const title = computed(() => {
    if (mode.value === 'month') {
        return d(dateFromKey(anchorKey.value), 'monthTitle')
    }
    const range = weekTitleRange(anchorKey.value, weekStart.value)
    return `${d(dateFromKey(range.from), 'dayMonth')} – ${d(dateFromKey(range.to), 'dayMonth')}`
})

const WEEKDAY_KEYS = ['calendar.weekdaySun', 'calendar.weekdayMon', 'calendar.weekdayTue', 'calendar.weekdayWed', 'calendar.weekdayThu', 'calendar.weekdayFri', 'calendar.weekdaySat']

function weekdayLabel(key: string): string {
    return t(WEEKDAY_KEYS[weekdayIndex(key)] ?? 'calendar.weekdaySun')
}

const eventsByDay = computed(() => {
    const grouped = new Map<string, CalendarEventDto[]>()
    for (const event of events.value) {
        const list = grouped.get(event.dateKey) ?? []
        list.push(event)
        grouped.set(event.dateKey, list)
    }
    for (const list of grouped.values()) {
        list.sort((left, right) => Date.parse(left.start) - Date.parse(right.start))
    }
    return grouped
})

function openTask(taskId: string): void {
    void openTaskDetail(taskId)
}

let loadSeq = 0

async function load(): Promise<void> {
    const seq = ++loadSeq
    loading.value = true
    error.value = ''
    try {
        const response = await requestFetch<CalendarResponse>('/api/calendar', {
            query: {
                from: range.value.from,
                to: range.value.to,
                tz: currentTimeZone(),
            },
        })
        if (seq !== loadSeq) {
            return
        }
        events.value = response.events
    } catch (cause) {
        if (seq !== loadSeq) {
            return
        }
        events.value = []
        error.value = apiErrorMessage(cause)
    } finally {
        if (seq === loadSeq) {
            loading.value = false
        }
    }
}

function shift(direction: number): void {
    anchorKey.value = mode.value === 'week'
        ? addDaysKey(anchorKey.value, direction * 7)
        : addMonthsKey(anchorKey.value, direction)
}

function goToday(): void {
    anchorKey.value = todayKey
}

await load()
watch([anchorKey, mode, weekStart], load)
watch([mode, anchorKey], () => {
    void router.replace({ query: { ...route.query, view: mode.value, date: anchorKey.value } })
})

</script>

<style scoped lang="scss">
.calendar-page {
    display: flex;
    width: 100%;
    max-width: 1200px;
    flex-direction: column;
    gap: 16px;
    margin: 0 auto;
    padding: 24px;
    outline: none;
}

.calendar-page:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: -2px;
}

.calendar-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
}

.calendar-toolbar__heading h1 {
    margin: 0;
    font-size: 24px;
    line-height: 1.3;
}

.calendar-toolbar__heading p {
    margin: 4px 0 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.calendar-toolbar__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
}

.calendar-toolbar__actions :deep(.caomei-button) {
    padding: 0 14px;
}

.calendar-switch {
    display: inline-flex;
    padding: 2px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.calendar-switch__button {
    min-width: 36px;
    min-height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--caomei-radius-sm);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
}

.calendar-switch__button[aria-pressed="true"] {
    background: var(--caomei-color-primary);
    color: var(--caomei-color-bg);
    font-weight: 600;
}

.calendar-state {
    margin: 0;
    padding: 12px 4px;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.calendar-state--error {
    color: var(--caomei-color-danger);
}

.calendar-state--empty {
    padding: 20px 12px;
    border: 1px dashed var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
    text-align: center;
}

.week-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 8px;
}

.week-day {
    display: flex;
    min-width: 0;
    min-height: 200px;
    flex-direction: column;
    gap: 8px;
    padding: 8px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.week-day--today {
    border-color: var(--caomei-color-primary);
}

.week-day__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px;
}

.week-day__weekday {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.week-day__number {
    font-size: 18px;
    font-weight: 600;
}

.week-day--today .week-day__number {
    color: var(--caomei-color-primary);
}

.week-day__events,
.month-day__events,
.month-day__item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.month-day__more {
    color: var(--caomei-color-text-muted);
    font-size: 11px;
}

.week-day__empty {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.month-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    border-top: 1px solid var(--caomei-color-border);
    border-left: 1px solid var(--caomei-color-border);
}

.month-day {
    display: flex;
    min-width: 0;
    min-height: 96px;
    flex-direction: column;
    gap: 4px;
    padding: 6px;
    border-right: 1px solid var(--caomei-color-border);
    border-bottom: 1px solid var(--caomei-color-border);
}

.month-day--outside {
    background: var(--caomei-color-bg-elevated);
    opacity: 0.6;
}

.month-day--today .month-day__number {
    color: var(--caomei-color-bg);
    background: var(--caomei-color-primary);
}

.month-day__number {
    align-self: flex-start;
    min-width: 22px;
    padding: 0 4px;
    border-radius: var(--caomei-radius-sm);
    font-size: 13px;
    text-align: center;
}

@media (width <= 767px) {
    .calendar-page {
        padding: 12px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .calendar-toolbar__heading h1 {
        font-size: 20px;
    }

    .calendar-toolbar__actions :deep(.caomei-button) {
        min-height: 44px;
    }

    .calendar-switch__button {
        min-width: 44px;
        min-height: 44px;
    }

    .week-grid {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .week-day {
        min-height: 0;
        flex-direction: row;
        align-items: flex-start;
        gap: 10px;
        padding: 6px 8px;
    }

    .week-day__head {
        min-width: 48px;
        flex-direction: column;
        align-items: center;
        gap: 0;
    }

    .week-day__events {
        min-width: 0;
        flex: 1;
    }

            .month-grid {
        grid-template-columns: repeat(7, minmax(0, 1fr));
    }

    .month-day {
        min-height: 64px;
        padding: 4px 2px;
    }

    .month-day__events {
        flex-flow: row wrap;
        gap: 3px;
    }
}
</style>
