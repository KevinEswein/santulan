<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'

const members = useMembersStore()
const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()
const emit = defineEmits<{ confirmed: [] }>()

const selected = ref<string | null>(null)
const confirmError = ref('')

function onConfirm() {
  confirmError.value = ''
  try {
    roundDraft.confirm()
    emit('confirmed')
  } catch (e) {
    confirmError.value = e instanceof Error ? e.message : String(e)
  }
}

function nameFor(id: string): string {
  return members.byId(id)?.name ?? '?'
}

function strengthOf(id: string): number {
  const order = trainingDay.current?.strengthOrder ?? []
  const index = order.indexOf(id)
  return index === -1 ? 0 : order.length - index
}

function teamStrength(team: [string, string]): number {
  return strengthOf(team[0]) + strengthOf(team[1])
}

/**
 * Doppel und Einzel in Feld-Reihenfolge: mit doofem Feld liegt das Einzel nicht mehr zwingend
 * auf dem letzten Feld.
 */
const matches = computed(() => {
  const courts = roundDraft.doublesCourts ?? []
  const list: (
    | { kind: 'doubles'; courtIndex: number; fieldNumber: number }
    | { kind: 'singles'; fieldNumber: number }
  )[] = courts.map((_, courtIndex) => ({
    kind: 'doubles',
    courtIndex,
    fieldNumber: roundDraft.courtFieldNumbers[courtIndex],
  }))
  if (roundDraft.singlesIds.length === 2 && roundDraft.singlesFieldNumber !== null) {
    list.push({ kind: 'singles', fieldNumber: roundDraft.singlesFieldNumber })
  }
  return list.sort((a, b) => a.fieldNumber - b.fieldNumber)
})

function courtAt(index: number) {
  return roundDraft.doublesCourts![index]
}

function fieldLabelClass(fieldNumber: number): string {
  return roundDraft.proposalAnnoyingFields.includes(fieldNumber) ? 'text-red-800' : 'text-slate-500'
}

function isSelected(id: string): boolean {
  return selected.value === id
}

function onPlayerClick(id: string) {
  if (selected.value === null) {
    selected.value = id
    return
  }
  if (selected.value === id) {
    selected.value = null
    return
  }
  roundDraft.swap(selected.value, id)
  selected.value = null
}
</script>

<template>
  <section v-if="roundDraft.doublesCourts">
    <h2 class="mb-2 text-lg font-semibold">Einteilung</h2>
    <p class="mb-3 text-sm text-slate-500">
      Zum Tauschen zwei Spieler antippen.
    </p>

    <div class="grid gap-3 sm:grid-cols-2">
      <template v-for="match in matches" :key="match.fieldNumber">
        <div
          v-if="match.kind === 'doubles'"
          class="rounded-xl border border-slate-300 bg-white p-3"
        >
          <p class="mb-2 text-sm font-semibold" :class="fieldLabelClass(match.fieldNumber)">
            Feld {{ match.fieldNumber }}
          </p>
          <div class="flex items-center justify-between gap-2 overflow-x-auto">
            <div class="flex shrink-0 gap-1">
              <button
                v-for="id in courtAt(match.courtIndex).teamA"
                :key="id"
                type="button"
                class="rounded-lg px-3 py-2 text-sm"
                :class="isSelected(id) ? 'bg-indigo-600 text-white' : 'bg-slate-100'"
                @click="onPlayerClick(id)"
              >
                {{ nameFor(id) }}
              </button>
            </div>
            <span class="shrink-0 text-xs text-slate-400">
              {{ teamStrength(courtAt(match.courtIndex).teamA) }} :
              {{ teamStrength(courtAt(match.courtIndex).teamB) }}
            </span>
            <div class="flex shrink-0 gap-1">
              <button
                v-for="id in courtAt(match.courtIndex).teamB"
                :key="id"
                type="button"
                class="rounded-lg px-3 py-2 text-sm"
                :class="isSelected(id) ? 'bg-indigo-600 text-white' : 'bg-slate-100'"
                @click="onPlayerClick(id)"
              >
                {{ nameFor(id) }}
              </button>
            </div>
          </div>
        </div>

        <div v-else class="rounded-xl border border-slate-300 bg-white p-3">
          <p class="mb-2 text-sm font-semibold" :class="fieldLabelClass(match.fieldNumber)">
            Feld {{ match.fieldNumber }} (Einzel)
          </p>
          <div class="flex flex-wrap items-center justify-center gap-3">
            <button
              v-for="id in roundDraft.singlesIds"
              :key="id"
              type="button"
              class="rounded-lg px-3 py-2 text-sm"
              :class="isSelected(id) ? 'bg-indigo-600 text-white' : 'bg-slate-100'"
              @click="onPlayerClick(id)"
            >
              {{ nameFor(id) }}
            </button>
          </div>
        </div>
      </template>

      <div
        v-if="roundDraft.pausedIds.length > 0"
        class="rounded-xl border border-dashed border-slate-300 p-3"
      >
        <p class="mb-2 text-sm font-semibold text-slate-500">Pause</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="id in roundDraft.pausedIds"
            :key="id"
            type="button"
            class="rounded-lg px-3 py-2 text-sm"
            :class="isSelected(id) ? 'bg-indigo-600 text-white' : 'bg-slate-100'"
            @click="onPlayerClick(id)"
          >
            {{ nameFor(id) }}
          </button>
        </div>
      </div>
    </div>

    <div class="mt-4 flex items-stretch gap-2 sm:max-w-md">
      <button
        type="button"
        class="flex-1 rounded-lg bg-slate-200 px-3 py-3 text-slate-800 hover:bg-slate-300"
        @click="roundDraft.cancelProposal()"
      >
        Abbrechen
      </button>
      <button
        type="button"
        class="flex shrink-0 items-center justify-center rounded-lg bg-slate-700 px-6 text-white hover:bg-slate-800"
        aria-label="Neue Einteilung"
        title="Neue Einteilung"
        @click="roundDraft.retry()"
      >
        <svg
          class="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </svg>
      </button>
      <button
        type="button"
        class="flex-1 rounded-lg bg-emerald-600 px-3 py-3 text-white hover:bg-emerald-700"
        @click="onConfirm"
      >
        Runde bestätigen
      </button>
    </div>
    <p v-if="confirmError" class="mt-2 text-red-600">{{ confirmError }}</p>
  </section>
</template>
