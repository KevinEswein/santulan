<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'
import { buildPairCounts, partnersOf, opponentsOf } from '@/scheduler/history'
import { buildAnnoyingFieldCounts } from '@/scheduler/annoyingFields'
import HighlightableName from '@/components/HighlightableName.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

/**
 * `flashRoundId`: App.vue setzt hier die Runde, die gerade bestätigt wurde (danach wechselt sie
 * hierher). Deren Kachel fliegt in 0,5 Sekunden von links herein, ist 2 Sekunden grün wie die
 * Spieler-Kacheln der Einteilung und blendet danach in 1 Sekunde zurück zu Weiß.
 */
const props = defineProps<{ flashRoundId?: string | null }>()

const members = useMembersStore()
const trainingDay = useTrainingDayStore()

const FLASH_MS = 2000
const FADE_MS = 1000
// 'fading': Übergänge nur während des Zurückblendens, sonst würde z. B. das Hover-Grau der Namen
// danach dauerhaft eine Sekunde zum Einblenden brauchen.
const flash = ref<{ roundId: string; phase: 'on' | 'fading' } | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | undefined

watch(
  () => props.flashRoundId,
  (roundId) => {
    if (!roundId) return
    clearTimeout(flashTimer)
    flash.value = { roundId, phase: 'on' }
    flashTimer = setTimeout(() => {
      flash.value = { roundId, phase: 'fading' }
      flashTimer = setTimeout(() => (flash.value = null), FADE_MS)
    }, FLASH_MS)
  },
)
onUnmounted(() => clearTimeout(flashTimer))

function isFlashing(roundId: string): boolean {
  return flash.value?.roundId === roundId && flash.value.phase === 'on'
}

/** Textfarbe einer Runde: normal auf Weiß, `flashed` auf dem grünen Hervorheben. */
function tone(roundId: string, normal: string, flashed: string): string {
  return isFlashing(roundId) ? flashed : normal
}

function cardClass(roundId: string): string {
  // Fliegt beim Erscheinen von links herein (bei "Bewegung reduzieren" nicht).
  if (isFlashing(roundId)) return 'bg-emerald-600 text-white animate-fly-in-left motion-reduce:animate-none'
  const fading = flash.value?.roundId === roundId && flash.value.phase === 'fading'
  // **: alle Nachkommen, damit Texte und Trennlinien mit der Kachel zurückblenden.
  return fading
    ? 'bg-white transition-colors duration-1000 **:transition-colors **:duration-1000'
    : 'bg-white'
}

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

/** Spalte "Doofes Feld" nur an Tagen, an denen es eines gibt oder gab. */
const hasAnnoyingFields = computed(() => {
  const current = day.value
  if (!current) return false
  return (
    (current.annoyingFields ?? []).length > 0 ||
    current.rounds.some((round) => (round.annoyingFields ?? []).length > 0)
  )
})

const rows = computed(() => {
  const current = day.value
  if (!current) return []
  const counts = buildPairCounts(current.rounds)
  const annoyingCounts = buildAnnoyingFieldCounts(current.rounds)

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
      annoying: annoyingCounts.get(id) ?? 0,
      partners: partnersOf(counts, id).map(toPlayer).sort((a, b) => a.name.localeCompare(b.name)),
      opponents: opponentsOf(counts, id).map(toPlayer).sort((a, b) => a.name.localeCompare(b.name)),
    }
  })
})

type MatchSummary =
  | {
      kind: 'doubles'
      fieldNumber: number
      annoying: boolean
      teamA: { id: string; name: string }[]
      teamB: { id: string; name: string }[]
      strengthA: number
      strengthB: number
    }
  | {
      kind: 'singles'
      fieldNumber: number
      annoying: boolean
      playerA: { id: string; name: string }
      playerB: { id: string; name: string }
    }

const roundSummaries = computed(() => {
  const current = day.value
  if (!current) return []

  return current.rounds.map((round, index) => {
    const annoying = new Set(round.annoyingFields ?? [])
    const matches: MatchSummary[] = round.courts.map((court) => ({
      kind: 'doubles',
      fieldNumber: court.fieldNumber,
      annoying: annoying.has(court.fieldNumber),
      teamA: court.teamA.map(toPlayer),
      teamB: court.teamB.map(toPlayer),
      strengthA: teamStrength(court.teamA),
      strengthB: teamStrength(court.teamB),
    }))
    if (round.singles) {
      matches.push({
        kind: 'singles',
        fieldNumber: round.singles.fieldNumber,
        annoying: annoying.has(round.singles.fieldNumber),
        playerA: toPlayer(round.singles.playerA),
        playerB: toPlayer(round.singles.playerB),
      })
    }
    // Feld-Reihenfolge: mit doofem Feld liegt das Einzel nicht mehr zwingend auf dem letzten.
    matches.sort((a, b) => a.fieldNumber - b.fieldNumber)

    return {
      id: round.id,
      number: index + 1,
      matches,
      pausedPlayers: round.pausedPlayerIds.map(toPlayer),
    }
  })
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
        <!-- Neueste Runde oben und mit dickerem Rahmen hervorgehoben. -->
        <section
          v-for="(summary, index) in [...roundSummaries].reverse()"
          :key="summary.id"
          data-testid="round-summary"
        >
          <h3 class="mb-2 text-sm font-semibold text-slate-500">Runde {{ summary.number }}</h3>
          <!-- Grün nach dem Bestätigen: ohne Übergang hinein, mit Übergang zurück zu Weiß -->
          <div
            class="overflow-x-auto rounded-xl"
            :class="[
              index === 0 ? 'border-2' : 'border',
              tone(summary.id, index === 0 ? 'border-slate-500' : 'border-slate-300', 'border-white'),
              cardClass(summary.id),
            ]"
            data-testid="round-card"
          >
            <!-- Trennlinien während des Grüns in Kachelfarbe (unsichtbar), danach zurück. -->
            <div
              class="divide-y"
              :class="tone(summary.id, 'divide-slate-100', 'divide-emerald-600')"
              data-testid="round-rows"
            >
              <template v-for="match in summary.matches" :key="match.fieldNumber">
                <div
                  v-if="match.kind === 'doubles'"
                  class="flex items-center gap-2 whitespace-nowrap px-2 text-sm sm:gap-3 sm:px-3"
                >
                  <span
                    class="min-w-12 shrink-0 text-xs font-semibold sm:w-14"
                    :class="
                      match.annoying
                        ? tone(summary.id, 'text-red-800', 'text-red-200')
                        : tone(summary.id, 'text-slate-500', 'text-emerald-100')
                    "
                  >
                    Feld {{ match.fieldNumber }}
                  </span>
                  <span class="flex-1 text-right"
                    ><template v-for="(p, i) in match.teamA" :key="p.id"
                      ><HighlightableName
                        :id="p.id"
                        :name="p.name"
                        :selected="selectedId === p.id"
                        @toggle="toggleSelect"
                      />{{ i < match.teamA.length - 1 ? ', ' : '' }}</template
                    ></span
                  >
                  <span
                    class="shrink-0 text-xs"
                    :class="tone(summary.id, 'text-slate-400', 'text-emerald-200')"
                  >
                    {{ match.strengthA }} : {{ match.strengthB }}
                  </span>
                  <span class="flex-1"
                    ><template v-for="(p, i) in match.teamB" :key="p.id"
                      ><HighlightableName
                        :id="p.id"
                        :name="p.name"
                        :selected="selectedId === p.id"
                        @toggle="toggleSelect"
                      />{{ i < match.teamB.length - 1 ? ', ' : '' }}</template
                    ></span
                  >
                </div>

                <div v-else class="flex items-center gap-2 whitespace-nowrap px-2 text-sm sm:gap-3 sm:px-3">
                  <span
                    class="min-w-12 shrink-0 text-xs font-semibold sm:w-14"
                    :class="
                      match.annoying
                        ? tone(summary.id, 'text-red-800', 'text-red-200')
                        : tone(summary.id, 'text-slate-500', 'text-emerald-100')
                    "
                  >
                    Feld {{ match.fieldNumber }}
                  </span>
                  <span class="flex-1 text-right">
                    <HighlightableName
                      :id="match.playerA.id"
                      :name="match.playerA.name"
                      :selected="selectedId === match.playerA.id"
                      @toggle="toggleSelect"
                    />
                  </span>
                  <span
                    class="shrink-0 text-xs"
                    :class="tone(summary.id, 'text-slate-400', 'text-emerald-200')"
                    >Einzel</span
                  >
                  <span class="flex-1">
                    <HighlightableName
                      :id="match.playerB.id"
                      :name="match.playerB.name"
                      :selected="selectedId === match.playerB.id"
                      @toggle="toggleSelect"
                    />
                  </span>
                </div>
              </template>

              <div
                v-if="summary.pausedPlayers.length > 0"
                class="flex items-center gap-2 whitespace-nowrap px-2 text-sm sm:gap-3 sm:px-3"
                :class="tone(summary.id, 'text-slate-500', 'text-emerald-100')"
              >
                <span class="min-w-12 shrink-0 text-xs font-semibold sm:w-14">Pause</span>
                <span
                  class="flex-1 text-center"
                  :class="tone(summary.id, 'text-slate-400', 'text-emerald-200')"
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

      <h2 class="pt-10 text-lg font-semibold">Übersicht</h2>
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
              <th v-if="hasAnnoyingFields" class="px-3 py-2 text-red-800">
                <span class="sm:hidden">DF</span
                ><span class="hidden sm:inline">Doofes Feld</span>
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
              <td v-if="hasAnnoyingFields" class="px-3 py-2">{{ row.annoying }}</td>
              <td class="px-3 py-2">{{ row.partners.map((p) => p.name).join(', ') || '–' }}</td>
              <td class="px-3 py-2">{{ row.opponents.map((p) => p.name).join(', ') || '–' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-xs text-slate-500 sm:hidden">
        D = Doppel, E = Einzel, P = Pause<template v-if="hasAnnoyingFields"
          >, DF = Doofes Feld</template
        >
      </p>
    </template>
  </div>
</template>
