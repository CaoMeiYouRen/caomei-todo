<template>
    <div class="login-page">
        <form class="login-card" @submit.prevent="submit">
            <div class="login-heading">
                <img
                    src="/brand/mark-128.png"
                    srcset="/brand/mark-128.png 2x, /brand/mark-192.png 3x"
                    alt=""
                    class="login-logo"
                    width="64"
                    height="64"
                >
                <h1>caomei-todo</h1>
                <p>登录后继续管理你的任务。</p>
            </div>

            <label class="login-field" for="email">
                <span>邮箱</span>
                <CaomeiInput
                    id="email"
                    v-model="email"
                    type="email"
                    name="email"
                    autocomplete="email"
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

            <p v-if="allowRegistration" class="login-switch">
                首次使用？
                <NuxtLink to="/register">创建账号</NuxtLink>
            </p>
        </form>
    </div>
</template>

<script setup lang="ts">
definePageMeta({
    layout: 'auth',
})

useHead({ title: '登录 · caomei-todo' })

const route = useRoute()
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const { login } = useAuth()
const { data: setupStatus } = await useFetch('/api/setup-status', { key: 'setup-status' })
const allowRegistration = computed(() => setupStatus.value?.allowRegistration === true)

async function submit(): Promise<void> {
    if (loading.value) {
        return
    }
    error.value = ''
    loading.value = true
    try {
        await login(email.value, password.value)
        const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
        const target = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/'
        await navigateTo(target, { replace: true })
    } catch (caught) {
        error.value = caught instanceof Error ? caught.message : '登录失败，请检查邮箱或密码'
    } finally {
        loading.value = false
    }
}
</script>
