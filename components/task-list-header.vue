<template>
    <header
        class="task-list-header"
        :class="{
            'task-list-header--desktop-only': hideOnMobile && !hasBackground,
            'task-list-header--with-bg': hasBackground
        }"
    >
        <div
            v-if="hasBackground"
            class="task-list-header__bg"
            :style="{backgroundImage: `url('${backgroundUrl}')`}"
            aria-hidden="true"
        />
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
                v-if="role !== 'viewer'"
                type="button"
                class="header-action"
                @click="emit('background')"
            >
                {{ t('background.action') }}
            </button>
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
import { listBackgroundUrl } from '~~/shared/utils/list-background'

const props = withDefaults(defineProps<{
    title: string
    emoji?: string
    count?: number
    hideOnMobile?: boolean
    showActions?: boolean
    role?: ListRole
    memberCount?: number
    listId?: string
    backgroundKey?: string | null
    backgroundVersion?: string | number
}>(), {
    emoji: '🍓',
    count: 0,
    hideOnMobile: true,
    showActions: false,
    role: 'owner',
    memberCount: 1,
    listId: '',
    backgroundKey: null,
    backgroundVersion: 0,
})

const emit = defineEmits<{
    share: []
    background: []
}>()

const backgroundUrl = computed(() => props.listId
    ? listBackgroundUrl(props.backgroundKey, props.listId, props.backgroundVersion)
    : null)
const backgroundFailed = ref(false)
const hasBackground = computed(() => Boolean(backgroundUrl.value) && !backgroundFailed.value)

// 图片加载失败（文件缺失 / 离线）时回退纯色头部，并避免每次渲染重复请求。
watch(backgroundUrl, (url) => {
    backgroundFailed.value = false
    if (!url || !import.meta.client) {
        return
    }
    const probe = new Image()
    probe.onerror = () => {
        backgroundFailed.value = true
    }
    probe.src = url
}, { immediate: true })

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
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 64px;
    overflow: hidden;
    padding: 8px 12px 12px;
    border-bottom: 1px solid var(--caomei-color-border);
}

.task-list-header--with-bg {
    min-height: 96px;
    align-items: flex-end;
    padding: 16px 16px 14px;
    border-bottom-color: transparent;
    color: #fff;
}

.task-list-header__bg {
    position: absolute;
    inset: 0;
    background-position: center;
    background-size: cover;
    z-index: 0;
}

.task-list-header--with-bg::after {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgb(0 0 0 / 0.58), rgb(0 0 0 / 0.68));
    content: '';
    z-index: 0;
}

.task-list-header--with-bg .task-list-header__main,
.task-list-header--with-bg .task-list-header__actions {
    position: relative;
    z-index: 1;
}

.task-list-header--with-bg .task-list-header__text h1,
.task-list-header--with-bg .task-list-header__text p,
.task-list-header--with-bg .task-list-header__shared,
.task-list-header--with-bg .task-list-header__count,
.task-list-header--with-bg .header-action {
    color: #fff;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.45);
}

.task-list-header--with-bg .task-list-header__text h1 {
    overflow: visible;
    text-overflow: clip;
    white-space: normal;
    overflow-wrap: anywhere;
}

@media (width <= 1023px) {
    /* 导航栏在 ≤1023px 已显示列表名，背景头只保留计数与操作，避免重复标题。 */
    .task-list-header--with-bg {
        min-height: 64px;
        align-items: stretch;
        flex-direction: column;
        gap: 8px;
    }

    .task-list-header--with-bg .task-list-header__text h1 {
        display: none;
    }

    .task-list-header--with-bg .task-list-header__actions {
        justify-content: flex-end;
    }
}

.task-list-header--with-bg .header-action {
    border: 1px solid rgb(255 255 255 / 0.45);
    background: rgb(0 0 0 / 0.55);
}

.task-list-header--with-bg .task-list-header__count {
    background: rgb(0 0 0 / 0.55);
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
