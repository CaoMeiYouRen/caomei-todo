<template>
    <div class="offline-page">
        <div class="offline-card">
            <h1>当前离线</h1>
            <p>网络不可用。已经打开的应用可以继续查看本地数据；恢复网络后会自动同步。</p>
            <CaomeiButton
                variant="primary"
                block
                @click="reload"
            >
                重试
            </CaomeiButton>
        </div>
    </div>
</template>

<script setup lang="ts">
definePageMeta({
    layout: 'auth',
})

useHead({ title: '离线 · caomei-todo' })

function reload(): void {
    window.location.reload()
}
</script>

<style scoped lang="scss">
.offline-page {
    display: flex;
    width: 100%;
    justify-content: center;
}

.offline-card {
    width: 100%;
    max-width: 420px;
    padding: 28px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.offline-card h1 {
    margin: 0 0 8px;
    font-size: 24px;
    line-height: 1.33;
}

.offline-card p {
    margin: 0 0 20px;
    color: var(--caomei-color-text-muted);
    font-size: 16px;
    line-height: 1.6;
}
</style>
