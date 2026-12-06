<template>
    <div class="login-page">
        <form class="login-card" @submit.prevent="submit">
            <div class="login-heading">
                <h1>caomei-todo</h1>
                <p>登录后继续管理你的任务。</p>
            </div>

            <label class="login-field" for="username">
                <span>用户名</span>
                <CaomeiInput
                    id="username"
                    v-model="username"
                    name="username"
                    autocomplete="username"
                    autofocus
                    required
                />
            </label>

            <label class="login-field" for="password">
                <span>密码</span>
                <CaomeiInput
                    id="password"
                    v-model="password"
                    type="password"
                    name="password"
                    autocomplete="current-password"
                    required
                />
            </label>

            <p
                v-if="error"
                class="login-error"
                role="alert"
            >
                {{ error }}
            </p>

            <CaomeiButton
                type="button"
                variant="primary"
                block
                :loading="loading"
                @click="submit"
            >
                登录
            </CaomeiButton>
        </form>
    </div>
</template>

<script setup lang="ts">
definePageMeta({
    layout: 'auth',
})

useHead({ title: '登录 · caomei-todo' })

const route = useRoute()
const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const { refreshSession } = useAuth()

async function submit(): Promise<void> {
    if (loading.value) {
        return
    }
    error.value = ''
    loading.value = true
    try {
        await $fetch('/api/auth/login', {
            method: 'POST',
            body: {
                username: username.value,
                password: password.value,
            },
        })
        await refreshSession()
        const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
        const target = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/'
        await navigateTo(target, { replace: true })
    } catch (caught) {
        const data = (caught as { data?: { message?: string, statusMessage?: string } }).data
        error.value = data?.message ?? data?.statusMessage ?? '登录失败，请检查用户名或密码'
    } finally {
        loading.value = false
    }
}
</script>
