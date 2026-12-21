<script setup lang="ts">
import { onMounted, ref } from 'vue'
import ModalShell from '@/components/ModalShell.vue'

/**
 * Rückfrage nach "Weiter" am Anfang eines Trainingstags: Ist die Reihenfolge wirklich nach
 * Stärke sortiert? Zeigt die Reihenfolge zum Abgleichen. "Bearbeiten" führt zurück zur Liste,
 * "Ja" weiter zur Einteilung; Escape oder ein Tipp auf den Hintergrund schließen nur.
 */
defineProps<{ names: string[] }>()
const emit = defineEmits<{ edit: []; confirm: []; cancel: [] }>()

const confirmButton = ref<HTMLButtonElement | null>(null)

onMounted(() => confirmButton.value?.focus())
</script>

<template>
  <ModalShell
    data-testid="strength-order-check-dialog"
    labelled-by="strength-order-check-title"
    @close="emit('cancel')"
  >
    <p id="strength-order-check-title" class="mb-4 text-lg font-semibold">
      Sind die Spieler<br />der Stärke nach sortiert?<br />
      <span class="text-base font-normal text-slate-500">(1. = stärkste:r Spieler:in)</span>
    </p>
    <!-- Schlichter Text statt grüner Kacheln, damit niemand versucht, hier zu verschieben.
         Lange Listen scrollen innerhalb des Dialogs, die Buttons bleiben sichtbar. -->
    <ol class="mb-6 max-h-[50dvh] overflow-y-auto text-left">
      <li v-for="(name, index) in names" :key="index" class="flex gap-3 py-0.5">
        <span class="w-8 shrink-0 text-right text-slate-500">{{ index + 1 }}.</span>
        <span>{{ name }}</span>
      </li>
    </ol>
    <div class="inline-grid grid-cols-2 gap-3">
      <button
        type="button"
        class="rounded-lg bg-slate-200 px-6 py-3 text-slate-800 hover:bg-slate-300"
        @click="emit('edit')"
      >
        Bearbeiten
      </button>
      <button
        ref="confirmButton"
        type="button"
        class="rounded-lg bg-emerald-600 px-6 py-3 text-white hover:bg-emerald-700"
        @click="emit('confirm')"
      >
        Ja
      </button>
    </div>
  </ModalShell>
</template>
