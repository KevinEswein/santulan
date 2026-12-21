<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useTrainingDayStore } from '@/stores/trainingDay'
import TrainingView from '@/views/TrainingView.vue'
import OverviewView from '@/views/OverviewView.vue'
import DataView from '@/views/DataView.vue'

type Tab = 'training' | 'overview' | 'data'

const tabs: { id: Tab; label: string }[] = [
  { id: 'training', label: 'Einteilung' },
  { id: 'overview', label: 'Spiele' },
  { id: 'data', label: 'Daten' },
]

const tab = ref<Tab>('training')
const trainingDay = useTrainingDayStore()

// Auf dem Handy gibt es die untere Navigation erst, wenn ein Trainingstag läuft (am Desktop
// bleibt die obere Leiste immer sichtbar).
const hasRunningDay = computed(() => trainingDay.current !== null)

// Endet der Tag (oder ersetzt ein Import ihn durch keinen laufenden), wäre man auf dem Handy
// ohne Navigation in einem anderen Reiter gefangen: dann zurück zum Startbildschirm.
watch(hasRunningDay, (running) => {
  const desktop = window.matchMedia('(min-width: 40rem)').matches
  if (!running && !desktop) tab.value = 'training'
})

// Nach jeder bestätigten Runde direkt die Spiele zeigen, die neue Runde kurz grün hervorgehoben.
// Die neueste Runde steht dort oben, man kommt aber vom Seitenende der Einteilung: daher nach oben.
const flashRoundId = ref<string | null>(null)

async function showGames() {
  flashRoundId.value = trainingDay.current?.rounds.at(-1)?.id ?? null
  tab.value = 'overview'
  await nextTick()
  window.scrollTo({ top: 0 })
}

function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const datePart = date.toLocaleDateString('de-DE')
  const weekdayPart = date.toLocaleDateString('de-DE', { weekday: 'long' })
  return `${datePart} (${weekdayPart})`
}
</script>

<template>
  <div
    class="min-h-screen text-slate-900 sm:pb-0"
    :class="[
      hasRunningDay ? 'pb-24' : 'pb-0',
      tab === 'training' && !hasRunningDay ? 'bg-white' : 'bg-slate-100',
    ]"
  >
    <nav
      class="fixed inset-x-0 bottom-0 z-10 border-t border-slate-300 bg-white sm:static sm:items-center sm:justify-between sm:gap-x-2 sm:border-b sm:border-t-0 sm:px-4 sm:py-2"
      :class="hasRunningDay ? 'flex' : 'hidden sm:flex'"
    >
      <div class="flex w-full sm:w-auto sm:flex-wrap sm:gap-2">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          class="flex-1 px-3 pb-[max(1.125rem,env(safe-area-inset-bottom))] pt-[1.125rem] text-base font-medium sm:flex-none sm:rounded-lg sm:px-4 sm:py-2 sm:text-lg"
          :class="tab === t.id ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'"
          @click="tab = t.id"
        >
          {{ t.label }}
        </button>
      </div>
      <p v-if="trainingDay.current" class="hidden text-sm text-slate-500 sm:block">
        {{ formatDate(trainingDay.current.date) }} ({{ trainingDay.current.fieldCount }} Felder)
      </p>
    </nav>

    <TrainingView v-show="tab === 'training'" @round-confirmed="showGames" />
    <OverviewView v-show="tab === 'overview'" :flash-round-id="flashRoundId" />
    <DataView v-show="tab === 'data'" />
  </div>
</template>
