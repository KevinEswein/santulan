<script setup lang="ts">
import { onMounted, ref } from 'vue'
import ModalShell from '@/components/ModalShell.vue'

/**
 * Gestaltbarer Bestätigungsdialog (statt window.confirm, das sich nicht ans Design anpassen
 * lässt). Wird vom Aufrufer per v-if ein-/ausgeblendet. Escape und ein Tipp auf den
 * abgedunkelten Hintergrund brechen ab; der Fokus startet auf "Abbrechen", damit ein
 * versehentliches Enter nichts Unwiderrufliches auslöst.
 */
withDefaults(
  defineProps<{ message: string; confirmLabel?: string; cancelLabel?: string }>(),
  { confirmLabel: 'Ja', cancelLabel: 'Abbrechen' },
)
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const cancelButton = ref<HTMLButtonElement | null>(null)

onMounted(() => cancelButton.value?.focus())
</script>

<template>
  <ModalShell
    data-testid="confirm-dialog"
    labelled-by="confirm-dialog-message"
    role="alertdialog"
    @close="emit('cancel')"
  >
    <p id="confirm-dialog-message" class="mb-6 text-lg font-semibold">{{ message }}</p>
    <!-- inline-grid mit zwei 1fr-Spalten: beide Buttons werden so breit wie der breitere. -->
    <div class="inline-grid grid-cols-2 gap-3">
      <button
        ref="cancelButton"
        type="button"
        class="rounded-lg bg-slate-200 px-6 py-3 text-slate-800 hover:bg-slate-300"
        @click="emit('cancel')"
      >
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="rounded-lg bg-red-800 px-6 py-3 text-white hover:bg-red-900"
        @click="emit('confirm')"
      >
        {{ confirmLabel }}
      </button>
    </div>
  </ModalShell>
</template>
