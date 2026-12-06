<template>
    <div class="app-shell">
        <header class="app-header">
            <NuxtLink to="/" class="app-brand">caomei-todo</NuxtLink>
            <CaomeiButton
                size="sm"
                variant="ghost"
                @click="cycleMode"
            >
                主题：{{ labels[mode] }}
            </CaomeiButton>
        </header>
        <main class="app-main">
            <slot />
        </main>
    </div>
</template>

<script setup lang="ts">
const { mode, labels, cycleMode } = useAppTheme()
</script>
