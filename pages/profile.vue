<template>
    <div class="profile-page">
        <header class="profile-page__header">
            <NuxtLink to="/settings" class="profile-back">
                ← {{ t('profile.backToSettings') }}
            </NuxtLink>
            <h1>{{ t('profile.title') }}</h1>
            <p>{{ t('profile.subtitle') }}</p>
        </header>

        <section class="profile-card" :aria-label="t('profile.basic')">
            <h2>{{ t('profile.basic') }}</h2>
            <p>{{ t('profile.basicDesc') }}</p>

            <div class="profile-avatar">
                <span class="profile-avatar__image">
                    <UserAvatar
                        :image="user?.image"
                        :name="user?.name"
                        :email="user?.email"
                        size="xlarge"
                    />
                </span>
                <div class="profile-avatar__actions">
                    <CaomeiFileUpload
                        ref="avatarUploadRef"
                        mode="basic"
                        accept="image/jpeg,image/png,image/webp"
                        :max-file-size="avatarMaxFileSize"
                        :auto="true"
                        :disabled="avatarUploading || removingAvatar"
                        custom-upload
                        :choose-label="avatarUploading ? t('profile.avatarUploading') : t('profile.chooseAvatar')"
                        @uploader="onAvatarUpload"
                    />
                    <CaomeiButton
                        v-if="user?.image"
                        variant="ghost"
                        tone="danger"
                        size="sm"
                        :loading="removingAvatar"
                        :disabled="avatarUploading"
                        @click="removeAvatar"
                    >
                        {{ t('profile.removeAvatar') }}
                    </CaomeiButton>
                </div>
                <p class="profile-hint">
                    {{ t('profile.avatarHint', {size: avatarMaxSizeMb}) }}
                </p>
            </div>
            <p
                v-if="avatarError"
                class="profile-error"
                role="alert"
            >
                {{ avatarError }}
            </p>
            <p
                v-if="avatarMessage"
                class="profile-success"
                role="status"
            >
                {{ avatarMessage }}
            </p>

            <form class="profile-form" @submit.prevent="saveName">
                <label class="profile-field" for="profile-name">
                    <span>{{ t('profile.name') }}</span>
                    <CaomeiInput
                        id="profile-name"
                        v-model="name"
                        autocomplete="nickname"
                        :maxlength="PROFILE_NAME_MAX"
                        :disabled="savingName"
                    />
                </label>
                <p class="profile-hint">
                    {{ t('profile.nameHint') }}
                </p>
                <p
                    v-if="nameError"
                    class="profile-error"
                    role="alert"
                >
                    {{ nameError }}
                </p>
                <p
                    v-if="nameMessage"
                    class="profile-success"
                    role="status"
                >
                    {{ nameMessage }}
                </p>
                <div class="profile-actions">
                    <CaomeiButton
                        type="submit"
                        variant="primary"
                        :loading="savingName"
                        :disabled="!nameDirty || savingName"
                    >
                        {{ t('profile.save') }}
                    </CaomeiButton>
                </div>
            </form>

            <dl class="profile-meta">
                <div>
                    <dt>{{ t('profile.email') }}</dt>
                    <dd>
                        <span class="profile-meta__value">{{ user?.email ?? t('settings.notLoggedIn') }}</span>
                        <span
                            class="profile-badge"
                            :class="user?.emailVerified ? 'profile-badge--verified' : 'profile-badge--unverified'"
                        >
                            {{ user?.emailVerified ? t('profile.emailVerified') : t('profile.emailUnverified') }}
                        </span>
                    </dd>
                </div>
            </dl>
            <p class="profile-hint">
                {{ t('profile.emailVerifyHint') }}
            </p>
        </section>

        <section class="profile-card" :aria-label="t('profile.password')">
            <h2>{{ t('profile.password') }}</h2>
            <p>{{ t('profile.passwordDesc') }}</p>
            <form class="profile-form" @submit.prevent="changePassword">
                <label class="profile-field" for="current-password">
                    <span>{{ t('profile.currentPassword') }}</span>
                    <CaomeiPassword
                        id="current-password"
                        v-model="passwordForm.currentPassword"
                        :label="t('profile.currentPassword')"
                        autocomplete="current-password"
                        :feedback="false"
                        :disabled="changingPassword"
                    />
                </label>
                <label class="profile-field" for="new-password">
                    <span>{{ t('profile.newPassword') }}</span>
                    <CaomeiPassword
                        id="new-password"
                        v-model="passwordForm.newPassword"
                        :label="t('profile.newPassword')"
                        autocomplete="new-password"
                        :feedback="true"
                        :disabled="changingPassword"
                    />
                </label>
                <label class="profile-field" for="confirm-password">
                    <span>{{ t('profile.confirmPassword') }}</span>
                    <CaomeiPassword
                        id="confirm-password"
                        v-model="passwordForm.confirmPassword"
                        :label="t('profile.confirmPassword')"
                        autocomplete="new-password"
                        :feedback="false"
                        :disabled="changingPassword"
                    />
                </label>
                <label class="profile-check">
                    <CaomeiCheckbox
                        v-model="revokeOtherSessions"
                        :text="t('profile.revokeOtherSessions')"
                        :disabled="changingPassword"
                    />
                </label>
                <p
                    v-if="passwordError"
                    class="profile-error"
                    role="alert"
                >
                    {{ passwordError }}
                </p>
                <p
                    v-if="passwordMessage"
                    class="profile-success"
                    role="status"
                >
                    {{ passwordMessage }}
                </p>
                <div class="profile-actions">
                    <CaomeiButton
                        type="submit"
                        variant="primary"
                        :loading="changingPassword"
                        :disabled="changingPassword"
                    >
                        {{ t('profile.changePassword') }}
                    </CaomeiButton>
                </div>
            </form>
            <p class="profile-hint">
                {{ t('profile.forgotPasswordHint') }}
            </p>
        </section>

        <section class="profile-card" :aria-label="t('profile.session')">
            <h2>{{ t('profile.session') }}</h2>
            <p>{{ t('profile.sessionDesc') }}</p>
            <div class="profile-actions">
                <CaomeiButton
                    variant="ghost"
                    tone="danger"
                    @click="logout"
                >
                    {{ t('profile.logout') }}
                </CaomeiButton>
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import {
    AVATAR_MAX_SIZE_MB_DEFAULT,
    changePasswordSchema,
    profileNameSchema,
    PROFILE_NAME_MAX,
} from '~~/shared/validation/profile'
import { authClient } from '~/lib/auth-client'

const { user, refreshSession, logout } = useAuth()
const { t } = useI18n({ useScope: 'global' })
const requestFetch = useRequestFetch()

if (!user.value) {
    await refreshSession()
}

const avatarConfig = await requestFetch<{ maxSizeBytes: number, maxSizeMb: number }>('/api/profile/avatar-config')
    .catch(() => null)
const avatarMaxSizeMb = avatarConfig?.maxSizeMb ?? AVATAR_MAX_SIZE_MB_DEFAULT
const avatarMaxFileSize = avatarConfig?.maxSizeBytes ?? avatarMaxSizeMb * 1024 * 1024

const name = ref(user.value?.name ?? '')
const savingName = ref(false)
const nameError = ref('')
const nameMessage = ref('')

const avatarUploadRef = ref<{ clear: () => void } | null>(null)
const avatarUploading = ref(false)
const removingAvatar = ref(false)
const avatarError = ref('')
const avatarMessage = ref('')

const passwordForm = reactive({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
})
const revokeOtherSessions = ref(true)
const changingPassword = ref(false)
const passwordError = ref('')
const passwordMessage = ref('')

const nameDirty = computed(() => name.value.trim() !== (user.value?.name ?? ''))

function setAvatarResult(message: string, error = ''): void {
    avatarMessage.value = message
    avatarError.value = error
}

async function onAvatarUpload(payload: { files: File[] }): Promise<void> {
    const file = payload.files[0]
    if (!file || avatarUploading.value) {
        return
    }
    avatarUploading.value = true
    setAvatarResult('')
    try {
        const form = new FormData()
        form.append('file', file)
        await requestFetch('/api/profile/avatar', {
            method: 'POST',
            body: form,
        })
        await refreshSession()
        avatarUploadRef.value?.clear()
        setAvatarResult(t('profile.avatarUpdated'))
    } catch (cause) {
        setAvatarResult('', apiErrorMessage(cause))
    } finally {
        avatarUploading.value = false
    }
}

async function removeAvatar(): Promise<void> {
    if (removingAvatar.value) {
        return
    }
    removingAvatar.value = true
    setAvatarResult('')
    try {
        await requestFetch('/api/profile/avatar', { method: 'DELETE' })
        await refreshSession()
        setAvatarResult(t('profile.avatarRemoved'))
    } catch (cause) {
        setAvatarResult('', apiErrorMessage(cause))
    } finally {
        removingAvatar.value = false
    }
}

async function saveName(): Promise<void> {
    if (savingName.value) {
        return
    }
    const parsed = profileNameSchema.safeParse(name.value)
    if (!parsed.success) {
        nameMessage.value = ''
        nameError.value = parsed.error.issues[0]?.message ?? t('profile.saveFailed')
        return
    }
    savingName.value = true
    nameError.value = ''
    nameMessage.value = ''
    try {
        const { error } = await authClient.updateUser({ name: parsed.data })
        if (error) {
            nameError.value = apiErrorMessage(error)
            return
        }
        await refreshSession()
        name.value = user.value?.name ?? parsed.data
        nameMessage.value = t('profile.nameUpdated')
    } catch (cause) {
        nameError.value = apiErrorMessage(cause)
    } finally {
        savingName.value = false
    }
}

function passwordErrorMessage(error: { code?: string, message?: string }): string {
    const message = error.message ?? ''
    if (error.code === 'INVALID_PASSWORD' || /invalid password/i.test(message)) {
        return t('profile.currentPasswordInvalid')
    }
    if (error.code === 'PASSWORD_TOO_SHORT' || /too short/i.test(message)) {
        return t('profile.newPasswordTooShort')
    }
    if (error.code === 'CREDENTIAL_ACCOUNT_NOT_FOUND') {
        return t('profile.passwordUnavailable')
    }
    return message || t('profile.passwordFailed')
}

async function changePassword(): Promise<void> {
    if (changingPassword.value) {
        return
    }
    const parsed = changePasswordSchema.safeParse(passwordForm)
    if (!parsed.success) {
        passwordMessage.value = ''
        passwordError.value = parsed.error.issues[0]?.message ?? t('profile.passwordFailed')
        return
    }
    changingPassword.value = true
    passwordError.value = ''
    passwordMessage.value = ''
    try {
        const { error } = await authClient.changePassword({
            currentPassword: parsed.data.currentPassword,
            newPassword: parsed.data.newPassword,
            revokeOtherSessions: revokeOtherSessions.value,
        })
        if (error) {
            passwordError.value = passwordErrorMessage(error as { code?: string, message?: string })
            return
        }
        passwordForm.currentPassword = ''
        passwordForm.newPassword = ''
        passwordForm.confirmPassword = ''
        passwordMessage.value = t('profile.passwordUpdated')
    } catch (cause) {
        passwordError.value = apiErrorMessage(cause)
    } finally {
        changingPassword.value = false
    }
}
</script>

<style scoped lang="scss">
.profile-page {
    display: flex;
    width: 100%;
    max-width: 760px;
    flex-direction: column;
    gap: 16px;
    margin: 0 auto;
    padding: 24px;
}

.profile-page__header {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.profile-back {
    align-self: flex-start;
    min-height: 32px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    line-height: 32px;
    text-decoration: none;
}

.profile-back:hover {
    color: var(--caomei-color-text);
}

.profile-page__header h1 {
    margin: 0;
    font-size: 24px;
    line-height: 1.33;
}

.profile-page__header p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.profile-card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.profile-card h2 {
    margin: 0;
    font-size: 16px;
    line-height: 1.5;
}

.profile-card p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
    line-height: 1.5;
}

.profile-avatar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
}

.profile-avatar__image {
    display: inline-flex;
    flex: 0 0 auto;
}

.profile-avatar__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.profile-avatar .profile-hint {
    flex: 1 1 200px;
}

.profile-form {
    display: flex;
    max-width: 360px;
    flex-direction: column;
    gap: 8px;
}

.profile-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--caomei-color-text);
    font-size: 14px;
}

.profile-field > span {
    font-weight: 500;
}

.profile-check {
    display: inline-flex;
    align-items: center;
    min-height: 36px;
    color: var(--caomei-color-text);
    font-size: 14px;
}

.profile-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.profile-actions :deep(.caomei-button) {
    padding: 0 16px;
    font-size: 14px;
}

.profile-card .profile-hint {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    line-height: 1.5;
}

.profile-error {
    color: var(--caomei-color-danger) !important;
}

.profile-success {
    color: var(--caomei-color-success) !important;
}

.profile-meta {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    font-size: 14px;
}

.profile-meta div {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
}

.profile-meta dt {
    color: var(--caomei-color-text);
    font-weight: 500;
}

.profile-meta dd {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 0;
    overflow-wrap: anywhere;
}

.profile-meta__value {
    color: var(--caomei-color-text);
}

.profile-badge {
    display: inline-flex;
    min-height: 22px;
    align-items: center;
    padding: 0 8px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    line-height: 22px;
}

.profile-badge--verified {
    background: color-mix(in srgb, var(--caomei-color-success) 14%, transparent);
    color: var(--caomei-color-success);
}

.profile-badge--unverified {
    background: color-mix(in srgb, var(--caomei-color-warning) 16%, transparent);
    color: var(--caomei-color-text);
}

@media (width <= 767px) {
    .profile-page {
        padding: 8px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .profile-page__header h1 {
        display: none;
    }

    .profile-avatar {
        align-items: flex-start;
    }

    .profile-back {
        min-height: 44px;
        line-height: 44px;
    }

    .profile-avatar__actions,
    .profile-actions :deep(.caomei-button),
    .profile-check {
        min-height: 44px;
    }

    .profile-form {
        max-width: none;
    }
}
</style>
