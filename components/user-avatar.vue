<template>
    <CaomeiAvatar
        :src="image || undefined"
        :alt="alt"
        :fallback="fallback"
        :size="size"
        shape="circle"
    />
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
    name?: string | null
    email?: string | null
    image?: string | null
    size?: 'sm' | 'md' | 'lg' | 'xlarge'
}>(), {
    name: null,
    email: null,
    image: null,
    size: 'md',
})

const alt = computed(() => props.name?.trim() || props.email?.trim() || '')
const fallback = computed(() => {
    const source = props.name?.trim() || props.email?.trim() || ''
    return source.charAt(0).toUpperCase() || '?'
})
</script>
