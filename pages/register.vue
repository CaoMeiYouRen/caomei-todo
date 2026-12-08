<template>
    <div class="login-page">
        <form
            v-if="allowRegistration"
            class="login-card"
            @submit.prevent="submit"
        >
            <div class="login-heading">
                <img
                    src="/brand/mark-128.png"
                    srcset="/brand/mark-128.png 2x, /brand/mark-192.png 3x"
                    alt=""
                    class="login-logo"
                    width="64"
                    height="64"
                >
                <h1>创建账号</h1>
                <p>注册后即可开始使用 caomei-todo。</p>
            </div>

            <label class="login-field" for="name">
                <span>显示名称</span>
                <CaomeiInput
                    id="name"
                    v-model="name"
                    name="name"
                    autocomplete="name"
                    autofocus
                    required
                />
            </label>

            <label class="login-field" for="email">
                <span>邮箱</span>
                <CaomeiInput
                    id="email"
                    v-model="email"
                    type="email"
                    name="email"
                    autocomplete="email"
                    required
                />
            </label>

            <label class="login-field" for="password">
                <span>密码（至少 8 位）</span>
                <CaomeiInput
                    id="password"
                    v-model="password"
                    type="password"
                    name="password"
                    autocomplete="new-password"
                    minlength="8"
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
                注册
            </CaomeiButton>

            <p class="login-switch">
                已有账号？
                <NuxtLink to="/login">返回登录</NuxtLink>
            </p>
        </form>

        <div v-else class="login-card">
            <div class="login-heading">
                <h1>注册已关闭</h1>
                <p>当前实例只允许管理员创建账号，请联系维护者。</p>
            </div>
            <NuxtLink to="/login" class="login-link-button">返回登录</NuxtLink>
        </div>
    </div>
</template>

<script setup lang="ts">
definePageMeta({
    layout: 'auth',
})

useHead({ title: '注册 · caomei-todo' })

const name = ref('')
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const { register } = useAuth()
const { data: setupStatus } = await useFetch('/api/setup-status', { key: 'setup-status' })
const allowRegistration = computed(() => setupStatus.value?.allowRegistration === true)

async function submit(): Promise<void> {
    if (loading.value) {
        return
    }
    error.value = ''
    loading.value = true
    try {
        await register(name.value, email.value, password.value)
        await navigateTo('/', { replace: true })
    } catch (caught) {
        error.value = caught instanceof Error ? caught.message : '注册失败，请稍后重试'
    } finally {
        loading.value = false
    }
}
</script>
