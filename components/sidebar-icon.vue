<template>
    <svg
        class="sidebar-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentcolor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
    >
        <path
            v-for="(path, index) in paths"
            :key="index"
            :d="path"
        />
    </svg>
</template>

<script setup lang="ts">
import type { SidebarIconName } from '~~/shared/types/sidebar'

const props = defineProps<{
    name: SidebarIconName
}>()

const ICONS: Record<SidebarIconName, string[]> = {
    sun: [
        'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
        'M12 2v2',
        'M12 20v2',
        'M4.93 4.93l1.41 1.41',
        'M17.66 17.66l1.41 1.41',
        'M2 12h2',
        'M20 12h2',
        'M6.34 17.66l-1.41 1.41',
        'M19.07 4.93l-1.41 1.41',
    ],
    star: [
        'M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96L12 2.5z',
    ],
    calendar: [
        'M8 2v4',
        'M16 2v4',
        'M3 10h18',
        'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    ],
    'user-check': [
        'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
        'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
        'M16 11l2 2 4-4',
    ],
    'list-checks': [
        'M3 17l2 2 4-4',
        'M3 7l2 2 4-4',
        'M13 6h8',
        'M13 12h8',
        'M13 18h8',
    ],
    'circle-check': [
        'M22 11.08V12a10 10 0 1 1-5.93-9.14',
        'M9 11l3 3L22 4',
    ],
    sparkles: [
        'M12 3l-1.9 5.8L4 10.7l6.1 1.9L12 18.4l1.9-5.8 6.1-1.9-6.1-1.9L12 3z',
        'M5 3v4',
        'M3 5h4',
        'M19 17v4',
        'M17 19h4',
    ],
    list: [
        'M8 6h13',
        'M8 12h13',
        'M8 18h13',
        'M3 6h.01',
        'M3 12h.01',
        'M3 18h.01',
    ],
    search: [
        'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
        'M21 21l-4.35-4.35',
    ],
    trash: [
        'M3 6h18',
        'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
        'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
        'M10 11v6',
        'M14 11v6',
    ],
    user: [
        'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2',
        'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    ],
    settings: [
        'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
        'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    ],
    plus: [
        'M12 5v14',
        'M5 12h14',
    ],
    'chevron-down': [
        'M6 9l6 6 6-6',
    ],
}

const paths = computed(() => ICONS[props.name])
</script>

<style scoped lang="scss">
.sidebar-icon {
    display: block;
    width: 100%;
    height: 100%;
    flex: 0 0 auto;
}
</style>
