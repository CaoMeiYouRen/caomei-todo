<template>
    <aside class="task-detail" :aria-label="t('tasks.detail')">
        <div class="task-detail__head">
            <h2>{{ t('tasks.detail') }}</h2>
            <button
                type="button"
                class="icon-button"
                :aria-label="t('tasks.closeAria')"
            >
                ×
            </button>
        </div>

        <label class="detail-field" for="detail-title">
            <span>{{ t('styleguide.titleLabel') }}</span>
            <CaomeiInput id="detail-title" :model-value="t('styleguide.demoDetailTitle')" />
        </label>

        <section class="detail-section">
            <h3>{{ t('tasks.steps') }} <span class="detail-count">2/5</span></h3>
            <p>{{ t('styleguide.demoSteps') }}</p>
        </section>

        <label class="detail-field" for="detail-notes">
            <span>{{ t('tasks.notes') }}</span>
            <CaomeiTextarea
                id="detail-notes"
                :model-value="t('styleguide.demoNotes')"
                :rows="3"
            />
        </label>

        <section class="detail-section">
            <h3>{{ t('tasks.plan') }}</h3>
            <dl class="detail-list">
                <div>
                    <dt>{{ t('tasks.due') }}</dt>
                    <dd>{{ t('styleguide.demoDue') }}</dd>
                </div>
                <div>
                    <dt>{{ t('reminders.title') }}</dt>
                    <dd>{{ t('styleguide.demoReminder') }}</dd>
                </div>
                <div>
                    <dt>{{ t('tasks.repeat') }}</dt>
                    <dd>{{ t('tasks.repeatNone') }}</dd>
                </div>
            </dl>
        </section>

        <div class="task-detail__footer">
            <CaomeiButton variant="primary" block>
                {{ t('common.save') }}
            </CaomeiButton>
            <CaomeiButton variant="ghost" tone="danger">
                {{ t('common.delete') }}
            </CaomeiButton>
        </div>
    </aside>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped lang="scss">
.task-detail {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 20px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.task-detail__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.task-detail__head h2 {
    margin: 0;
    font-size: 18px;
    line-height: 1.4;
}

.icon-button {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 24px;
}

.detail-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 500;
}

.detail-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.detail-section h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
}

.detail-section p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.detail-count {
    color: var(--caomei-color-text-muted);
    font-weight: 400;
}

.detail-list {
    display: grid;
    gap: 8px;
    margin: 0;
}

.detail-list div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
}

.detail-list dt {
    color: var(--caomei-color-text-muted);
}

.detail-list dd {
    margin: 0;
}

.task-detail__footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: auto;
}

@media (width <= 767px) {
    .icon-button {
        width: 44px;
        height: 44px;
    }
}
</style>
