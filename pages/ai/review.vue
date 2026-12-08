<template>
    <div class="review-page">
        <header class="review-page__header">
            <div>
                <h1>{{ t('ai.title') }}</h1>
                <p>{{ t('ai.subtitle') }}</p>
            </div>
            <span v-if="items.length" class="review-page__count">{{ t('ai.count', {count: items.length}) }}</span>
        </header>

        <p
            v-if="error"
            class="review-page__error"
            role="alert"
        >
            {{ error }}
        </p>
        <p
            v-else-if="actionError"
            class="review-page__error"
            role="alert"
        >
            {{ actionError }}
        </p>

        <p v-if="loading && items.length === 0" class="review-page__state">
            {{ t('ai.loading') }}
        </p>

        <p v-else-if="items.length === 0" class="review-page__state">
            {{ t('ai.empty') }}
        </p>

        <ul v-else class="review-list">
            <li
                v-for="item in items"
                :key="item.taskId"
                class="review-card"
            >
                <header class="review-card__head">
                    <div class="review-card__heading">
                        <h2 class="review-card__title">
                            {{ item.title }}
                        </h2>
                        <div class="review-card__meta">
                            <span class="review-card__badge">agent：{{ item.agentName }}</span>
                            <span class="review-card__badge">{{ t('ai.attempt', {count: item.attempt}) }}</span>
                            <span class="review-card__badge">{{ t('ai.cost', {cost: formatCost(item.costUsd)}) }}</span>
                        </div>
                    </div>
                </header>

                <p v-if="item.notes" class="review-card__notes">
                    {{ item.notes }}
                </p>

                <section
                    v-if="item.snapshot.acceptance.length"
                    class="review-card__section"
                    :aria-label="t('ai.criteria')"
                >
                    <h3>{{ t('ai.criteria') }}</h3>
                    <ul class="review-card__acceptance">
                        <li v-for="(criterion, index) in item.snapshot.acceptance" :key="index">
                            <a
                                v-if="criterion.type === 'url'"
                                :href="criterion.value"
                                target="_blank"
                                rel="noopener noreferrer"
                            >{{ criterion.value }}</a>
                            <span v-else>{{ criterion.value }}</span>
                        </li>
                    </ul>
                </section>

                <section
                    v-if="item.artifacts.length"
                    class="review-card__section"
                    :aria-label="t('ai.artifacts')"
                >
                    <h3>{{ t('ai.artifacts') }}</h3>
                    <ul class="review-card__artifacts">
                        <li
                            v-for="artifact in item.artifacts"
                            :key="artifact.id"
                            class="review-artifact"
                        >
                            <a
                                v-if="artifact.kind === 'url'"
                                class="review-artifact__link"
                                :href="artifact.location"
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {{ artifact.label }} ↗
                            </a>
                            <a
                                v-else-if="artifact.kind === 'file'"
                                class="review-artifact__link"
                                :href="`/api/tasks/${item.taskId}/artifacts/${artifact.id}`"
                                download
                            >
                                {{ artifact.label }} ↓
                            </a>
                            <details v-else class="review-artifact__details">
                                <summary>{{ artifact.label }}</summary>
                                <pre class="review-artifact__content">{{ artifact.location }}</pre>
                            </details>
                        </li>
                    </ul>
                </section>

                <p
                    v-if="item.lastError"
                    class="review-card__error"
                    role="status"
                >
                    {{ t('ai.lastError', {error: item.lastError}) }}
                </p>

                <footer class="review-card__actions">
                    <CaomeiButton
                        variant="primary"
                        :loading="busyTaskId === item.taskId"
                        :disabled="Boolean(busyTaskId)"
                        @click="confirm(item.taskId)"
                    >
                        {{ t('ai.confirm') }}
                    </CaomeiButton>
                    <CaomeiButton
                        variant="secondary"
                        tone="danger"
                        :disabled="Boolean(busyTaskId)"
                        @click="openReject(item)"
                    >
                        {{ t('ai.reject') }}
                    </CaomeiButton>
                </footer>
            </li>
        </ul>

        <CaomeiDialog
            :open="rejectTarget !== null"
            :title="t('ai.rejectTitle')"
            size="sm"
            @update:open="closeReject"
        >
            <label class="review-dialog__field">
                <span>{{ t('ai.rejectReason') }}</span>
                <CaomeiTextarea
                    v-model="rejectReason"
                    :rows="3"
                    maxlength="2000"
                    :placeholder="t('ai.rejectPlaceholder')"
                />
            </label>
            <p
                v-if="rejectError"
                class="review-page__error"
                role="alert"
            >
                {{ rejectError }}
            </p>
            <template #footer>
                <div class="review-dialog__actions">
                    <CaomeiButton variant="ghost" @click="closeReject(false)">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        tone="danger"
                        :loading="rejecting"
                        :disabled="!rejectReason.trim()"
                        @click="submitReject"
                    >
                        {{ t('ai.confirmReject') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { AiReviewItem } from '~~/shared/types/ai'

const { items, loading, error, actionError, busyTaskId, load, confirm, reject } = useAiReview()

await load()

const rejectTarget = ref<AiReviewItem | null>(null)
const rejectReason = ref('')
const rejectError = ref('')
const rejecting = ref(false)

function formatCost(value: number): string {
    return `$${value.toFixed(2)}`
}

function openReject(item: AiReviewItem): void {
    rejectTarget.value = item
    rejectReason.value = ''
    rejectError.value = ''
}

function closeReject(open: boolean): void {
    if (!open) {
        rejectTarget.value = null
        rejectReason.value = ''
        rejectError.value = ''
    }
}

async function submitReject(): Promise<void> {
    const target = rejectTarget.value
    const reason = rejectReason.value.trim()
    if (!target || !reason || rejecting.value) {
        return
    }
    rejecting.value = true
    rejectError.value = ''
    try {
        const ok = await reject(target.taskId, reason)
        if (ok) {
            closeReject(false)
        } else {
            rejectError.value = actionError.value || t('ai.rejectFailed')
        }
    } finally {
        rejecting.value = false
    }
}
</script>

<style scoped lang="scss">
.review-page {
    display: flex;
    width: 100%;
    max-width: 920px;
    flex-direction: column;
    gap: 20px;
    margin: 0 auto;
    padding: 24px;
}

.review-page__header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
}

.review-page__header h1 {
    margin: 0 0 4px;
    font-size: 24px;
    line-height: 1.33;
}

.review-page__header p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.review-page__count {
    padding: 4px 10px;
    border-radius: var(--caomei-radius-full);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.review-page__state {
    margin: 0;
    padding: 24px;
    border: 1px dashed var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-lg);
    color: var(--caomei-color-text-muted);
    text-align: center;
}

.review-page__error {
    margin: 0;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-danger-bg, #fef2f2);
    color: var(--caomei-color-danger, #b91c1c);
    font-size: 14px;
}

.review-list {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.review-card {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 14px;
    padding: 20px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.review-card__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
}

.review-card__heading {
    min-width: 0;
}

.review-card__title {
    margin: 0 0 8px;
    font-size: 18px;
    line-height: 1.4;
    overflow-wrap: anywhere;
}

.review-card__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.review-card__badge {
    padding: 2px 8px;
    border-radius: var(--caomei-radius-full);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    line-height: 20px;
}

.review-card__notes {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
}

.review-card__section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}

.review-card__section h3 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
}

.review-card__acceptance,
.review-card__artifacts {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding-left: 20px;
    font-size: 14px;
}

.review-card__acceptance li {
    overflow-wrap: anywhere;
}

.review-card__acceptance a {
    color: var(--caomei-color-primary);
}

.review-artifact__link {
    display: inline-flex;
    min-height: 32px;
    align-items: center;
    color: var(--caomei-color-primary);
    overflow-wrap: anywhere;
}

.review-artifact__details {
    font-size: 14px;
}

.review-artifact__details summary {
    min-height: 32px;
    cursor: pointer;
    color: var(--caomei-color-primary);
    line-height: 32px;
}

.review-artifact__content {
    max-width: 100%;
    margin: 6px 0 0;
    padding: 10px;
    overflow-x: auto;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    font-family: var(--caomei-font-mono, monospace);
    font-size: 12px;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.review-card__error {
    margin: 0;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-warning-bg, #fffbeb);
    color: var(--caomei-color-warning, #92400e);
    font-size: 13px;
    overflow-wrap: anywhere;
}

.review-card__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 4px;
}

.review-dialog__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 500;
}

.review-dialog__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
}

@media (width <= 640px) {
    .review-page {
        padding: 16px;
    }

    .review-card {
        padding: 16px;
    }

    .review-card__actions > * {
        flex: 1 1 auto;
    }
}
</style>
