<template>
    <button
        v-if="visible"
        type="button"
        class="back-to-top"
        :aria-label="t('common.backToTop')"
        @click="scrollToTop"
    >
        <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            aria-hidden="true"
        >
            <path
                d="M12 19V5M6 11l6-6 6 6"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
            />
        </svg>
    </button>
</template>

<script setup lang="ts">
/**
 * 长页面返回顶部：滚动超过一定距离后出现，尊重「减少动效」偏好。
 */
const { t } = useI18n({ useScope: 'global' })
const visible = ref(false)

function onScroll(): void {
    visible.value = window.scrollY > 600
}

function scrollToTop(): void {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
}

onMounted(() => {
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll)
})
</script>

<style scoped lang="scss">
.back-to-top {
    position: fixed;
    right: 20px;
    bottom: calc(20px + env(safe-area-inset-bottom, 0px));
    z-index: 40;
    display: inline-flex;
    width: 44px;
    height: 44px;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: 50%;
    background: var(--caomei-color-bg-elevated);
    box-shadow: var(--caomei-shadow-md, 0 4px 12px rgb(0 0 0 / 0.12));
    color: var(--caomei-color-text);
    cursor: pointer;
}

.back-to-top:hover {
    background: var(--caomei-color-bg);
}

.back-to-top:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 2px;
}

@media (width <= 1023px) {
    .back-to-top {
        // 移动端让开底部导航。
        bottom: calc(76px + env(safe-area-inset-bottom, 0px));
    }
}
</style>
