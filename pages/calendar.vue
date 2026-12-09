<template>
    <CalendarView />
</template>

<script setup lang="ts">
const { refresh: refreshPreferences } = useUserPreferences()

await refreshPreferences()
</script>
