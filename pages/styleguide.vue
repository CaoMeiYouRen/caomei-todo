<template>
    <div class="page-shell styleguide">
        <h1>{{ t('styleguide.title') }}</h1>
        <p>{{ t('styleguide.desc') }}</p>

        <section class="styleguide-section">
            <h2>{{ t('styleguide.listHeader') }}</h2>
            <TaskListHeader
                :title="t('styleguide.listHeader')"
                emoji="☀️"
                :count="3"
                :hide-on-mobile="false"
            />
        </section>

        <section class="styleguide-section">
            <h2>{{ t('styleguide.taskRow') }}</h2>
            <div class="styleguide-surface">
                <TaskRow
                    :title="t('styleguide.demoTask1')"
                    steps="2/5"
                    :due="t('dates.today')"
                    important
                />
                <TaskRow
                    :title="t('styleguide.demoTask2')"
                    completed
                />
            </div>
        </section>

        <section class="styleguide-section styleguide-section--detail">
            <h2>{{ t('styleguide.taskDetail') }}</h2>
            <TaskDetailPanel />
        </section>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped lang="scss">
.styleguide {
    max-width: 760px;
}

.styleguide-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 24px;
}

.styleguide-section h2 {
    margin: 0;
    font-size: 18px;
    line-height: 1.4;
}

.styleguide-surface {
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.styleguide-section--detail {
    max-width: 420px;
}
</style>
