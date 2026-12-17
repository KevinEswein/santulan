<script setup lang="ts">
import { computed, ref } from 'vue'
import draggable from 'vuedraggable'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'

const members = useMembersStore()
const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()

const locked = computed(() => roundDraft.doublesCourts !== null)
const error = ref('')

function reportError(e: unknown) {
  error.value = e instanceof Error ? e.message : String(e)
}

const order = computed<string[]>({
  get: () => trainingDay.current?.strengthOrder ?? [],
  set: (value) => {
    error.value = ''
    try {
      trainingDay.reorderStrengthOrder(value)
    } catch (e) {
      reportError(e)
    }
  },
})

function nameFor(id: string): string {
  return members.byId(id)?.name ?? '?'
}

function remove(id: string) {
  if (locked.value) return
  error.value = ''
  try {
    trainingDay.removeFromStrengthOrder(id)
  } catch (e) {
    reportError(e)
  }
}
</script>

<template>
  <section>
    <h2 class="mb-2 text-lg font-semibold">Stärken-Reihenfolge</h2>
    <p v-if="order.length === 0" class="text-slate-500">Noch keine Spieler ausgewählt.</p>
    <draggable
      v-else
      v-model="order"
      :item-key="(id: string) => id"
      :disabled="locked"
      class="flex flex-col gap-1"
    >
      <template #item="{ element, index }">
        <div
          class="relative flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
        >
          <span class="w-8 text-right font-mono text-slate-500">{{ index + 1 }}.</span>
          <span class="flex-1">{{ nameFor(element) }}</span>
          <svg
            class="pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-slate-300 sm:hidden"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <line x1="3" y1="7" x2="17" y2="7" />
            <line x1="3" y1="13" x2="17" y2="13" />
          </svg>
          <button
            type="button"
            :disabled="locked"
            class="text-slate-400 hover:text-red-600 disabled:opacity-30"
            aria-label="Entfernen"
            @click="remove(element)"
          >
            ✕
          </button>
        </div>
      </template>
    </draggable>
    <p v-if="error" class="mt-2 text-red-600">{{ error }}</p>
  </section>
</template>
