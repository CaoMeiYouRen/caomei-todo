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
                <h1>{{ t('auth.registerTitle') }}</h1>
                <p>{{ t('auth.registerSubtitle') }}</p>
            </div>

            <label class="login-field" for="name">
                <span>{{ t('auth.displayName') }}</span>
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
                <span>{{ t('auth.email') }}</span>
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
                <span>{{ t('auth.passwordMin') }}</span>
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
                {{ t('auth.register') }}
            </CaomeiButton>

            <p class="login-switch">
                {{ t('auth.haveAccount') }}
                <NuxtLink to="/login">{{ t('auth.backToLogin') }}</NuxtLink>
            </p>
        </form>

        <div v-else class="login-card">
            <div class="login-heading">
                <h1>{{ t('auth.registerClosed') }}</h1>
                <p>{{ t('auth.registerClosedDesc') }}</p>
            </div>
            <NuxtLink to="/login" class="login-link-button">{{ t('auth.backToLogin') }}</NuxtLink>
        </div>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
definePageMeta({
    layout: 'auth',
})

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
        error.value = caught instanceof Error ? caught.message : t('auth.registerFailed')
    } finally {
        loading.value = false
    }
}
</script>
