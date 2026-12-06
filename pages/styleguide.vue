<template>
    <div class="page-shell styleguide">
        <h1>视觉基线</h1>
        <p>供 Playwright 截图使用的组件预览页；不参与业务导航。</p>

        <section class="styleguide-section">
            <h2>列表头</h2>
            <TaskListHeader
                title="我的一天"
                emoji="☀️"
                :count="3"
                :hide-on-mobile="false"
            />
        </section>

        <section class="styleguide-section">
            <h2>任务行</h2>
            <div class="styleguide-surface">
                <TaskRow
                    title="整理 M0 验收清单"
                    steps="2/5"
                    due="今天"
                    important
                />
                <TaskRow
                    title="补充移动端视觉基线"
                    completed
                />
            </div>
        </section>

        <section class="styleguide-section styleguide-section--detail">
            <h2>任务详情</h2>
            <TaskDetailPanel />
        </section>
    </div>
</template>

<script setup lang="ts">
useHead({ title: '视觉基线 · caomei-todo' })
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
