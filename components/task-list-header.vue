<template>
    <header class="task-list-header" :class="{'task-list-header--desktop-only': hideOnMobile}">
        <div class="task-list-header__main">
            <span class="task-list-header__emoji" aria-hidden="true">{{ emoji }}</span>
            <div class="task-list-header__text">
                <h1>{{ title }}</h1>
                <p>
                    {{ t('tasks.count', {count}) }}
                    <span v-if="sharedLabel" class="task-list-header__shared">{{ sharedLabel }}</span>
                </p>
            </div>
        </div>
        <div v-if="showActions" class="task-list-header__actions">
            <button
                type="button"
                class="header-action"
                @click="emit('share')"
            >
                {{ t('tasks.share') }}
                <span v-if="memberCount > 1" class="task-list-header__count">{{ memberCount }}</span>
            </button>
            <button
                type="button"
                class="header-action"
                :aria-label="t('tasks.moreAria')"
            >
                ⋯
            </button>
        </div>
    </header>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { ListRole } from '~~/shared/types/lists'

const props = withDefaults(defineProps<{
    title: string
    emoji?: string
    count?: number
    hideOnMobile?: boolean
    showActions?: boolean
    role?: ListRole
    memberCount?: number
}>(), {
    emoji: '🍓',
    count: 0,
    hideOnMobile: true,
    showActions: false,
    role: 'owner',
    memberCount: 1,
})

const emit = defineEmits<{
    share: []
}>()

const sharedLabel = computed(() => {
    if (props.role === 'owner' && props.memberCount <= 1) {
        return ''
    }
    const role = props.role === 'owner'
        ? t('tasks.roleOwner')
        : props.role === 'editor'
            ? t('tasks.roleEditor')
            : t('tasks.roleViewer')
    return t('tasks.sharedLabel', { role })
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

.task-list-header__shared {
    color: var(--caomei-color-text-muted);
}

.task-list-header__count {
    margin-left: 4px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--caomei-color-bg-elevated);
    font-size: 11px;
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
