<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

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

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('cancel')
}

// Seite dahinter nicht scrollen lassen: Auf dem Handy blendet Scrollen die Browserleiste ein/aus
// und verschiebt damit die Unterkante des sichtbaren Bereichs, während der Dialog offen ist.
let previousOverflow = ''

onMounted(() => {
  cancelButton.value?.focus()
  window.addEventListener('keydown', onKeydown)
  previousOverflow = document.documentElement.style.overflow
  document.documentElement.style.overflow = 'hidden'
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.documentElement.style.overflow = previousOverflow
})
</script>

<template>
  <div data-testid="confirm-dialog">
    <!--
      Abdunklung bewusst mit h-lvh (größte Viewport-Höhe) statt inset-0: inset-0 endet auf
      Mobilbrowsern an der Unterkante des *kleinen* Viewports, sodass unten ein Streifen frei
      bleibt, sobald die Browserleiste eingefahren ist.
    -->
    <div
      class="fixed inset-x-0 top-0 z-20 h-lvh bg-slate-900/50"
      aria-hidden="true"
      @click="emit('cancel')"
    ></div>
    <div class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-5">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-message"
        class="pointer-events-auto w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-lg"
      >
        <p id="confirm-dialog-message" class="mb-6 text-lg font-semibold">{{ message }}</p>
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
      </div>
    </div>
  </div>
</template>
