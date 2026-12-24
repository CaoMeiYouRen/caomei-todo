<template>
    <div
        v-if="updateReady || showInstall"
        class="pwa-prompts"
        aria-live="polite"
    >
        <div
            v-if="updateReady"
            class="pwa-prompt"
            role="status"
        >
            <div class="pwa-prompt__body">
                <strong>{{ t('pwa.updateTitle') }}</strong>
                <span>{{ t('pwa.updateDesc') }}</span>
            </div>
            <div class="pwa-prompt__actions">
                <CaomeiButton
                    size="sm"
                    variant="primary"
                    @click="applyUpdate"
                >
                    {{ t('pwa.reload') }}
                </CaomeiButton>
                <CaomeiButton
                    size="sm"
                    variant="ghost"
                    @click="dismissUpdate"
                >
                    {{ t('common.cancel') }}
                </CaomeiButton>
            </div>
        </div>
        <div
            v-if="showInstall"
            class="pwa-prompt"
            role="status"
        >
            <div class="pwa-prompt__body">
                <strong>{{ t('pwa.installTitle') }}</strong>
                <span>{{ t('pwa.installDesc') }}</span>
            </div>
            <div class="pwa-prompt__actions">
                <CaomeiButton
                    size="sm"
                    variant="primary"
                    @click="install"
                >
                    {{ t('pwa.install') }}
                </CaomeiButton>
                <CaomeiButton
                    size="sm"
                    variant="ghost"
                    @click="dismissInstall"
                >
                    {{ t('pwa.dismiss') }}
                </CaomeiButton>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
const {
    installReady,
    installDismissed,
    updateReady,
    bind,
    install,
    dismissInstall,
    applyUpdate,
    dismissUpdate,
} = usePwa()

const showInstall = computed(() => installReady.value && !installDismissed.value)

onMounted(() => {
    bind()
})
</script>

<style scoped lang="scss">
.pwa-prompts {
    position: fixed;
    right: 16px;
    bottom: calc(16px + var(--caomei-safe-area-bottom));
    z-index: 900;
    display: flex;
    width: min(360px, calc(100vw - 32px));
    max-width: calc(100vw - 32px);
    flex-direction: column;
    gap: 8px;
    pointer-events: none;
}

.pwa-prompt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.16);
    color: var(--caomei-color-text);
    pointer-events: auto;
}

.pwa-prompt__body {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
    font-size: 13px;
    line-height: 1.5;
}

.pwa-prompt__body span {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.pwa-prompt__actions {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 6px;
}

@media (width <= 767px) {
    .pwa-prompts {
        right: 12px;
        bottom: calc(76px + var(--caomei-safe-area-bottom));
        left: 12px;
        width: auto;
        max-width: none;
    }

    .pwa-prompt {
        flex-wrap: wrap;
    }
}
</style>
