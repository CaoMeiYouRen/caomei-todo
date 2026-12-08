<template>
    <SmartTaskListPage :view="view" />
</template>

<script setup lang="ts">
import type { SmartListKey } from '~~/shared/types/smart-lists'

const route = useRoute()

const keys: SmartListKey[] = ['my-day', 'important', 'planned', 'assigned', 'all', 'completed']

const view = computed<SmartListKey>(() => {
    const key = typeof route.params.key === 'string' ? route.params.key : ''
    if (!keys.includes(key as SmartListKey)) {
        throw createError({ statusCode: 404, statusMessage: '智能清单不存在' })
    }
    return key as SmartListKey
})
</script>
