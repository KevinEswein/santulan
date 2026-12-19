<script setup lang="ts">
/**
 * Auswahl der "doofen Felder": je Feldnummer ein Knopf zum An-/Abwählen. Keine Auswahl = kein
 * doofes Feld, die Einteilung läuft dann wie gewohnt.
 */
defineProps<{ fieldCount: number; selected: number[] }>()
const emit = defineEmits<{ toggle: [fieldNumber: number] }>()
</script>

<template>
  <div class="flex flex-wrap gap-2" data-testid="annoying-field-picker">
    <button
      v-for="n in fieldCount"
      :key="n"
      type="button"
      class="h-12 min-w-12 rounded-lg border px-2 font-medium"
      :class="
        selected.includes(n)
          ? 'border-red-800 bg-red-800 text-white'
          : 'border-slate-300 bg-white text-slate-700'
      "
      :aria-pressed="selected.includes(n)"
      :aria-label="`Feld ${n} ${selected.includes(n) ? 'ist doof' : 'als doof markieren'}`"
      @click="emit('toggle', n)"
    >
      {{ n }}
    </button>
  </div>
</template>
