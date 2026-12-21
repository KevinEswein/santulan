<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'

const members = useMembersStore()
const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()

const order = computed(() => trainingDay.current?.strengthOrder ?? [])
const split = computed(() => roundDraft.attendanceSplit)

function nameFor(id: string): string {
  return members.byId(id)?.name ?? '?'
}

/** Zeile "x× Doofes Feld bisher" nur an Tagen, an denen es ein doofes Feld gibt oder gab. */
const showAnnoying = computed(() => {
  const day = trainingDay.current
  if (!day) return false
  return (
    (day.annoyingFields ?? []).length > 0 ||
    day.rounds.some((round) => (round.annoyingFields ?? []).length > 0)
  )
})

/**
 * Nach "Einteilung starten" ans Seitenende, damit "Runde bestätigen" sicher sichtbar ist. Erst
 * nach dem Rendern steht der Vorschlag (statt dieser Auswahl) auf der Seite.
 */
async function startProposal() {
  roundDraft.startProposal()
  await nextTick()
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
}

function pauseLabel(id: string): string {
  const count = roundDraft.pauseCountByPlayer(id)
  return `${count}× Pause`
}
</script>

<template>
  <section>
    <h2 class="mb-2 text-lg font-semibold">Einzel &amp; Pause</h2>

    <p v-if="!split.ok" class="rounded-lg bg-amber-100 px-4 py-3 text-amber-900">
      {{ split.message }}
    </p>

    <template v-else>
      <p class="mb-4 text-slate-600">
        Heute: {{ split.doublesCourtCount }} Doppel<template v-if="split.singlesCount"
          >, 1 Einzel</template
        ><template v-if="split.pauseCount">, {{ split.pauseCount }} Pause</template>
      </p>

      <div v-if="split.singlesCount > 0" class="mb-4">
        <h3 class="mb-2 text-sm font-semibold text-slate-500">
          Wer spielt Einzel? ({{ roundDraft.singlesIds.length }}/{{ split.singlesCount * 2 }})
        </h3>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          <button
            v-for="id in order"
            :key="id"
            type="button"
            class="rounded-xl px-3 py-3 text-left shadow"
            :class="
              roundDraft.singlesIds.includes(id)
                ? 'bg-sky-500 text-white'
                : 'border border-slate-300 bg-white text-slate-800'
            "
            @click="roundDraft.toggleSingles(id)"
          >
            <span class="block font-medium">{{ nameFor(id) }}</span>
            <span class="block text-xs opacity-80">
              {{ roundDraft.singlesCountByPlayer(id) }}× Einzel
            </span>
            <span v-if="showAnnoying" class="block text-xs opacity-80">
              {{ roundDraft.annoyingCountByPlayer(id) }}× Doofes Feld
            </span>
          </button>
        </div>
      </div>

      <div v-if="split.pauseCount > 0" class="mb-4">
        <h3 class="mb-2 text-sm font-semibold text-slate-500">
          Wer pausiert? ({{ roundDraft.pausedIds.length }}/{{ split.pauseCount }})
        </h3>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          <button
            v-for="id in order"
            :key="id"
            type="button"
            class="rounded-xl px-3 py-3 text-left shadow"
            :class="
              roundDraft.pausedIds.includes(id)
                ? 'bg-amber-500 text-white'
                : 'border border-slate-300 bg-white text-slate-800'
            "
            @click="roundDraft.togglePaused(id)"
          >
            <span class="block font-medium">{{ nameFor(id) }}</span>
            <span class="block text-xs opacity-80">
              {{ pauseLabel(id) }}
            </span>
            <span v-if="showAnnoying" class="block text-xs opacity-80">
              {{ roundDraft.annoyingCountByPlayer(id) }}× Doofes Feld
            </span>
          </button>
        </div>
      </div>

      <button
        type="button"
        :disabled="!roundDraft.canStartProposal"
        class="w-full rounded-lg bg-indigo-600 px-4 py-3 font-medium text-white disabled:opacity-40 sm:w-auto"
        @click="startProposal"
      >
        Einteilung starten
      </button>
    </template>
  </section>
</template>
