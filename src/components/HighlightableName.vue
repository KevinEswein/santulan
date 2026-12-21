<script setup lang="ts">
defineProps<{ id: string; name: string; selected: boolean }>()
const emit = defineEmits<{ toggle: [id: string] }>()
</script>

<!--
  inline-block + py-2: der vertikale Abstand der Spielzeile steckt im Namen selbst (die Zeile hat
  kein py), damit die Markierung über die ganze Zeilenhöhe reicht.
-->
<template>
  <span
    class="inline-block cursor-pointer px-0.5 py-2"
    :class="selected ? 'bg-yellow-200 text-slate-900' : 'hover:bg-slate-100'"
    @click.stop="emit('toggle', id)"
  >{{ name }}</span>
</template>
