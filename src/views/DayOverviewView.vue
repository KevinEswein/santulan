<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'
import { buildPairCounts, partnersOf, opponentsOf } from '@/scheduler/history'
import HighlightableName from '@/components/HighlightableName.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

const members = useMembersStore()
const trainingDay = useTrainingDayStore()

const roundDraft = useRoundDraftStore()

const day = computed(() => trainingDay.current)

// Nur wenn gerade keine Einteilung offen ist: der offene Vorschlag wurde gegen die bisherige
// Historie berechnet und würde durch das Entfernen einer Runde veralten.
const canUndo = computed(
  () => roundDraft.doublesCourts === null && (trainingDay.current?.rounds.length ?? 0) > 0,
)
const undoError = ref('')
const confirmingUndo = ref(false)

function undoLastRound() {
  confirmingUndo.value = false
  undoError.value = ''
  try {
    trainingDay.undoLastRound()
  } catch (error) {
    undoError.value = error instanceof Error ? error.message : String(error)
  }
}

const selectedId = ref<string | null>(null)

function toggleSelect(id: string) {
  selectedId.value = selectedId.value === id ? null : id
}

function nameFor(id: string): string {
  return members.byId(id)?.name ?? '?'
}

function strengthOf(id: string): number {
  const order = day.value?.strengthOrder ?? []
  const index = order.indexOf(id)
  return index === -1 ? 0 : order.length - index
}

function toPlayer(id: string) {
  return { id, name: nameFor(id) }
}

function teamStrength(ids: string[]): number {
  return ids.reduce((sum, id) => sum + strengthOf(id), 0)
}

const rows = computed(() => {
  const current = day.value
  if (!current) return []
  const counts = buildPairCounts(current.rounds)

  return current.strengthOrder.map((id) => {
    const doubles = current.rounds.filter((round) =>
      round.courts.some((c) => c.teamA.includes(id) || c.teamB.includes(id)),
    ).length
    const pauses = current.rounds.filter((round) => round.pausedPlayerIds.includes(id)).length
    const singles = current.rounds.filter(
      (round) => round.singles?.playerA === id || round.singles?.playerB === id,
    ).length

    return {
      id,
      name: nameFor(id),
      doubles,
      pauses,
      singles,
      partners: partnersOf(counts, id).map(toPlayer).sort((a, b) => a.name.localeCompare(b.name)),
      opponents: opponentsOf(counts, id).map(toPlayer).sort((a, b) => a.name.localeCompare(b.name)),
    }
  })
})

const roundSummaries = computed(() => {
  const current = day.value
  if (!current) return []

  return current.rounds.map((round, index) => ({
    id: round.id,
    number: index + 1,
    courts: round.courts.map((court) => ({
      fieldNumber: court.fieldNumber,
      teamA: court.teamA.map(toPlayer),
      teamB: court.teamB.map(toPlayer),
      strengthA: teamStrength(court.teamA),
      strengthB: teamStrength(court.teamB),
    })),
    singlesFieldNumber: round.courts.length + 1,
    singles: round.singles
      ? {
          fieldNumber: round.singles.fieldNumber,
          playerA: toPlayer(round.singles.playerA),
          playerB: toPlayer(round.singles.playerB),
        }
      : null,
    pausedPlayers: round.pausedPlayerIds.map(toPlayer),
  }))
})
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-4 p-5 sm:p-6" @click="selectedId = null">
    <template v-if="!day">
      <h2 class="text-lg font-semibold">Übersicht</h2>
      <p class="text-slate-500">Es läuft aktuell kein Trainingstag.</p>
    </template>
    <template v-else>
      <div class="space-y-6">
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-lg font-semibold">Spiele</h2>
          <button
            v-if="canUndo"
            type="button"
            class="rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm"
            @click.stop="confirmingUndo = true"
          >
            Letzte Runde rückgängig
          </button>
        </div>
        <p v-if="undoError" class="text-red-600">{{ undoError }}</p>
        <ConfirmDialog
          v-if="confirmingUndo"
          message="Letzte Runde wirklich rückgängig machen?"
          @confirm="undoLastRound"
          @cancel="confirmingUndo = false"
        />
        <p v-if="roundSummaries.length === 0" class="text-slate-500">
          Noch keine Runde bestätigt.
        </p>
        <section v-for="summary in roundSummaries" :key="summary.id">
          <h3 class="mb-2 text-sm font-semibold text-slate-500">Runde {{ summary.number }}</h3>
          <div class="overflow-x-auto rounded-xl border border-slate-300 bg-white">
            <div class="divide-y divide-slate-100">
              <div
                v-for="court in summary.courts"
                :key="court.fieldNumber"
                class="flex items-center gap-3 whitespace-nowrap px-3 py-2 text-sm"
              >
                <span class="w-14 shrink-0 text-xs font-semibold text-slate-500">
                  Feld {{ court.fieldNumber }}
                </span>
                <span class="flex-1 text-right"
                  ><template v-for="(p, i) in court.teamA" :key="p.id"
                    ><HighlightableName
                      :id="p.id"
                      :name="p.name"
                      :selected="selectedId === p.id"
                      @toggle="toggleSelect"
                    />{{ i < court.teamA.length - 1 ? ', ' : '' }}</template
                  ></span
                >
                <span class="shrink-0 text-xs text-slate-400">
                  {{ court.strengthA }} : {{ court.strengthB }}
                </span>
                <span class="flex-1"
                  ><template v-for="(p, i) in court.teamB" :key="p.id"
                    ><HighlightableName
                      :id="p.id"
                      :name="p.name"
                      :selected="selectedId === p.id"
                      @toggle="toggleSelect"
                    />{{ i < court.teamB.length - 1 ? ', ' : '' }}</template
                  ></span
                >
              </div>

              <div
                v-if="summary.singles"
                class="flex items-center gap-3 whitespace-nowrap px-3 py-2 text-sm"
              >
                <span class="w-14 shrink-0 text-xs font-semibold text-slate-500">
                  Feld {{ summary.singles.fieldNumber }}
                </span>
                <span class="flex-1 text-right">
                  <HighlightableName
                    :id="summary.singles.playerA.id"
                    :name="summary.singles.playerA.name"
                    :selected="selectedId === summary.singles.playerA.id"
                    @toggle="toggleSelect"
                  />
                </span>
                <span class="shrink-0 text-xs text-slate-400">Einzel</span>
                <span class="flex-1">
                  <HighlightableName
                    :id="summary.singles.playerB.id"
                    :name="summary.singles.playerB.name"
                    :selected="selectedId === summary.singles.playerB.id"
                    @toggle="toggleSelect"
                  />
                </span>
              </div>

              <div
                v-if="summary.pausedPlayers.length > 0"
                class="flex items-center gap-3 whitespace-nowrap px-3 py-2 text-sm text-slate-500"
              >
                <span class="w-14 shrink-0 text-xs font-semibold">Pause</span>
                <span class="flex-1 text-center text-slate-400"
                  ><template v-for="(p, i) in summary.pausedPlayers" :key="p.id"
                    ><HighlightableName
                      :id="p.id"
                      :name="p.name"
                      :selected="selectedId === p.id"
                      @toggle="toggleSelect"
                    />{{ i < summary.pausedPlayers.length - 1 ? ', ' : '' }}</template
                  ></span
                >
              </div>
            </div>
          </div>
        </section>
      </div>

      <h2 class="pt-4 text-lg font-semibold">Übersicht</h2>
      <div class="overflow-x-auto rounded-xl border border-slate-300 bg-white">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="border-b border-slate-300 text-left">
              <th class="px-3 py-2">Spieler</th>
              <th class="px-3 py-2">
                <span class="sm:hidden">D</span><span class="hidden sm:inline">Doppel</span>
              </th>
              <th class="px-3 py-2">
                <span class="sm:hidden">E</span><span class="hidden sm:inline">Einzel</span>
              </th>
              <th class="px-3 py-2">
                <span class="sm:hidden">P</span><span class="hidden sm:inline">Pause</span>
              </th>
              <th class="px-3 py-2">Partner</th>
              <th class="px-3 py-2">Gegner</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.id"
              class="cursor-pointer border-b border-slate-100 align-top"
              :class="selectedId === row.id ? 'bg-yellow-100' : ''"
              @click.stop="toggleSelect(row.id)"
            >
              <td class="px-3 py-2 font-medium">{{ row.name }}</td>
              <td class="px-3 py-2">{{ row.doubles }}</td>
              <td class="px-3 py-2">{{ row.singles }}</td>
              <td class="px-3 py-2">{{ row.pauses }}</td>
              <td class="px-3 py-2">{{ row.partners.map((p) => p.name).join(', ') || '–' }}</td>
              <td class="px-3 py-2">{{ row.opponents.map((p) => p.name).join(', ') || '–' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-xs text-slate-500 sm:hidden">D = Doppel, E = Einzel, P = Pause</p>
    </template>
  </div>
</template>
