<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import ModalShell from '@/components/ModalShell.vue'

/**
 * Spieler umbenennen oder entfernen. "Entfernen" fragt im selben Dialog noch einmal nach, weil
 * es sich nicht rückgängig machen lässt. Ist Entfernen gerade nicht möglich (Spieler steckt in
 * einer offenen Einteilung), steht statt des Buttons `removeBlockedHint`.
 */
const props = defineProps<{ name: string; removeBlockedHint?: string }>()
const emit = defineEmits<{ save: [name: string]; remove: []; cancel: [] }>()

const draft = ref(props.name)
const confirmingRemove = ref(false)
const input = ref<HTMLInputElement | null>(null)
const canSave = computed(() => draft.value.trim().length > 0)

function save() {
  if (canSave.value) emit('save', draft.value.trim())
}

onMounted(async () => {
  await nextTick()
  input.value?.focus()
  input.value?.select()
})
</script>

<template>
  <ModalShell data-testid="member-edit-dialog" labelled-by="member-edit-title" @close="emit('cancel')">
    <template v-if="!confirmingRemove">
      <p id="member-edit-title" class="mb-4 text-lg font-semibold">Spieler bearbeiten</p>
      <form @submit.prevent="save">
        <input
          ref="input"
          v-model="draft"
          type="text"
          aria-label="Name"
          class="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-left"
        />
        <div class="inline-grid grid-cols-2 gap-3">
          <button
            type="button"
            class="rounded-lg bg-slate-200 px-6 py-3 text-slate-800 hover:bg-slate-300"
            @click="emit('cancel')"
          >
            Abbrechen
          </button>
          <button
            type="submit"
            :disabled="!canSave"
            class="rounded-lg bg-emerald-600 px-6 py-3 text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Speichern
          </button>
        </div>
      </form>
      <p v-if="removeBlockedHint" class="mt-5 text-sm text-slate-500">{{ removeBlockedHint }}</p>
      <button
        v-else
        type="button"
        class="mt-5 text-sm font-medium text-red-800 underline-offset-2 hover:underline"
        @click="confirmingRemove = true"
      >
        Spieler entfernen
      </button>
    </template>

    <template v-else>
      <p id="member-edit-title" class="mb-6 text-lg font-semibold">„{{ name }}“ wirklich entfernen?</p>
      <div class="inline-grid grid-cols-2 gap-3">
        <button
          type="button"
          class="rounded-lg bg-slate-200 px-6 py-3 text-slate-800 hover:bg-slate-300"
          @click="confirmingRemove = false"
        >
          Abbrechen
        </button>
        <button
          type="button"
          class="rounded-lg bg-red-800 px-6 py-3 text-white hover:bg-red-900"
          @click="emit('remove')"
        >
          Entfernen
        </button>
      </div>
    </template>
  </ModalShell>
</template>
