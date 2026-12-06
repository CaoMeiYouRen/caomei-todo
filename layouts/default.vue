<template>
    <div class="app-shell">
        <header class="app-header">
            <NuxtLink to="/" class="app-brand">caomei-todo</NuxtLink>
            <div class="app-actions">
                <span v-if="user" class="app-user">{{ user.username }}</span>
                <CaomeiButton
                    size="sm"
                    variant="ghost"
                    @click="cycleMode"
                >
                    主题：{{ labels[mode] }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="user"
                    size="sm"
                    variant="ghost"
                    @click="logout"
                >
                    退出
                </CaomeiButton>
            </div>
        </header>
        <main class="app-main">
            <slot />
        </main>
    </div>
</template>

<script setup lang="ts">
const { mode, labels, cycleMode } = useAppTheme()
const { user, logout } = useAuth()
</script>
