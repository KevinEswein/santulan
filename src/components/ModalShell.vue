<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

/**
 * Gemeinsamer Rahmen aller Dialoge: abgedunkelter Hintergrund, mittige weiße Karte, Escape und
 * ein Tipp auf den Hintergrund schließen (`close`). Der Inhalt kommt über den Slot. Wird vom
 * Aufrufer per v-if ein-/ausgeblendet.
 */
defineProps<{ labelledBy: string; role?: 'dialog' | 'alertdialog' }>()
const emit = defineEmits<{ close: [] }>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

// Seite dahinter nicht scrollen lassen: Auf dem Handy blendet Scrollen die Browserleiste ein/aus
// und verschiebt damit die Unterkante des sichtbaren Bereichs, während der Dialog offen ist.
let previousOverflow = ''

onMounted(() => {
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
  <div>
    <!--
      Abdunklung bewusst mit h-lvh (größte Viewport-Höhe) statt inset-0: inset-0 endet auf
      Mobilbrowsern an der Unterkante des *kleinen* Viewports, sodass unten ein Streifen frei
      bleibt, sobald die Browserleiste eingefahren ist.
    -->
    <div
      class="fixed inset-x-0 top-0 z-20 h-lvh bg-slate-900/50"
      aria-hidden="true"
      @click="emit('close')"
    ></div>
    <div class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-5">
      <div
        :role="role ?? 'dialog'"
        aria-modal="true"
        :aria-labelledby="labelledBy"
        class="pointer-events-auto w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-lg"
      >
        <slot />
      </div>
    </div>
  </div>
</template>
