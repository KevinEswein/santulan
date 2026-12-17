<script setup lang="ts">
defineProps<{ id: string; name: string; selected: boolean }>()
const emit = defineEmits<{ toggle: [id: string] }>()
</script>

<template>
  <span
    class="cursor-pointer rounded px-0.5"
    :class="selected ? 'bg-yellow-200' : 'hover:bg-slate-100'"
    @click.stop="emit('toggle', id)"
  >{{ name }}</span>
</template>
