<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'
import AttendanceList from '@/components/AttendanceList.vue'
import PauseSinglesPicker from '@/components/PauseSinglesPicker.vue'
import RoundProposal from '@/components/RoundProposal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import AnnoyingFieldPicker from '@/components/AnnoyingFieldPicker.vue'
import StrengthOrderCheckDialog from '@/components/StrengthOrderCheckDialog.vue'

const members = useMembersStore()
/** Nach "Runde bestätigen" wechselt App.vue zum Reiter "Spiele". */
const emit = defineEmits<{ roundConfirmed: [] }>()
const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()

const newDate = ref(new Date().toISOString().slice(0, 10))
const newFieldCount = ref(3)
const newAnnoyingFields = ref<number[]>([])
const startError = ref('')
const actionError = ref('')
const confirmingFinish = ref(false)

/*
 * Am Anfang eines Trainingstags steht unter der Spielerliste nur "Weiter": Manche wissen sonst
 * nicht, dass sie die Spieler erst nach Stärke sortieren müssen. Erst nach "Ja" in der Rückfrage
 * erscheint die Einteilung. Bewusst nicht gespeichert (wie roundDraft): Ein Neuladen vor der
 * ersten Runde fragt erneut, sobald es bestätigte Runden gibt, nie wieder.
 */
const orderCheckedDayId = ref<string | null>(null)
const checkingOrder = ref(false)
const orderChecked = computed(() => {
  const day = trainingDay.current
  return day !== null && (orderCheckedDayId.value === day.id || day.rounds.length > 0)
})
const orderNames = computed(() =>
  (trainingDay.current?.strengthOrder ?? []).map((id) => members.byId(id)?.name ?? '?'),
)

async function editOrder() {
  checkingOrder.value = false
  await nextTick()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

async function confirmOrder() {
  checkingOrder.value = false
  orderCheckedDayId.value = trainingDay.current?.id ?? null
  // Erst nach dem Rendern der Einteilung (und dem Schließen des Dialogs, der das Scrollen
  // sperrt) ist das Seitenende dort, wo es hin soll.
  await nextTick()
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
}

// Ändert sich die Anwesenheit (oder die Felderzahl), passt die Pause-/Einzel-Auswahl evtl. nicht
// mehr, z. B. bei 5 -> 4 Anwesenden ist keine Pause mehr nötig. Dann sofort zurücksetzen.
watch(
  () => roundDraft.attendanceSplit,
  () => roundDraft.fitSelectionToSplit(),
)

// Weniger Felder: doofe Felder, die es nicht mehr gibt, abwählen.
watch(newFieldCount, (count) => {
  newAnnoyingFields.value = newAnnoyingFields.value.filter((n) => n <= count)
})

function toggleNewAnnoyingField(fieldNumber: number) {
  const current = newAnnoyingFields.value
  newAnnoyingFields.value = current.includes(fieldNumber)
    ? current.filter((n) => n !== fieldNumber)
    : [...current, fieldNumber]
}

function toggleAnnoyingField(fieldNumber: number) {
  actionError.value = ''
  try {
    trainingDay.toggleAnnoyingField(fieldNumber)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : String(error)
  }
}

function startDay() {
  startError.value = ''
  try {
    trainingDay.startDay(newDate.value, newFieldCount.value, newAnnoyingFields.value)
  } catch (error) {
    startError.value = error instanceof Error ? error.message : String(error)
  }
}

function finishDay() {
  confirmingFinish.value = false
  actionError.value = ''
  try {
    trainingDay.finishDay()
    roundDraft.reset()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : String(error)
  }
}

function onFieldCountChange(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value) || value <= 0) return
  actionError.value = ''
  try {
    trainingDay.setFieldCount(value)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : String(error)
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6 p-5 sm:p-6">
    <!--
      Startbildschirm: keine Kachel (App.vue färbt den Hintergrund dafür weiß). Auf dem Handy
      vertikal mittig, damit der Daumen die Bedienelemente erreicht. Die untere Navigation ist
      hier ausgeblendet (App.vue), daher nur 100dvh minus das p-5 dieses Containers.
    -->
    <section
      v-if="!trainingDay.current"
      class="flex min-h-[calc(100dvh-2.5rem)] flex-col items-center justify-center gap-6 text-center sm:min-h-0 sm:items-start sm:text-left"
    >
      <h2 class="text-xl font-semibold">Neuer Trainingstag</h2>
      <!--
        Handy: 2×3-Raster, links die Beschriftungen, rechts die Bedienelemente; die Felderzahl als
        Text zwischen − und + statt Zahlenfeld (Knöpfe so groß wie die Doofes-Feld-Knöpfe). Ab sm
        die bisherige Zeile mit Beschriftungen über den Feldern: Die Wrapper sind auf dem Handy
        "display: contents", damit ihre Kinder direkt im Raster landen.
        Bei + / − darf sich nichts verschieben: Stepper und Doofes-Feld-Knöpfe sind genau drei
        Knöpfe breit (w-40 = 3 × 3rem + 2 × 0.5rem), ein 4. Feld bricht also unter die 1 um. Die
        Knopffläche hält Platz für zwei Reihen frei (min-h-26), damit "Trainingstag starten" (und
        der vertikal zentrierte Rest) bei einer zweiten Reihe stehen bleibt.
      -->
      <form
        class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-5 text-left sm:flex sm:flex-row sm:items-end sm:gap-4"
        @submit.prevent="startDay"
      >
        <div class="contents sm:flex sm:gap-3">
          <label class="contents text-sm font-medium text-slate-600 sm:flex sm:flex-col sm:gap-1">
            Datum
            <input
              v-model="newDate"
              type="date"
              class="h-12 rounded-lg border border-slate-300 bg-white px-3 text-slate-900"
            />
          </label>
          <div class="contents sm:flex sm:flex-col sm:gap-1">
            <label for="new-field-count" class="text-sm font-medium text-slate-600">Felder</label>
            <input
              id="new-field-count"
              v-model.number="newFieldCount"
              type="number"
              min="1"
              class="hidden h-12 w-20 rounded-lg border border-slate-300 bg-white px-3 text-slate-900 sm:block"
            />
            <div
              class="flex w-40 items-center justify-between sm:hidden"
              data-testid="field-count-stepper"
            >
              <button
                type="button"
                :disabled="newFieldCount <= 1"
                class="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-300 bg-slate-100 text-slate-700 disabled:opacity-40"
                aria-label="Ein Feld weniger"
                @click="newFieldCount = Math.max(1, Math.floor(newFieldCount || 0) - 1)"
              >
                <!-- SVG statt "+"/"−"-Zeichen: Schriftzeichen sitzen je nach Font zu tief. -->
                <svg viewBox="0 0 20 20" class="h-5 w-5" aria-hidden="true">
                  <path d="M3 10h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                </svg>
              </button>
              <span class="w-12 text-center text-lg font-semibold text-slate-900">
                {{ newFieldCount }}
              </span>
              <button
                type="button"
                class="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-300 bg-slate-100 text-slate-700"
                aria-label="Ein Feld mehr"
                @click="newFieldCount = Math.max(1, Math.floor(newFieldCount || 0)) + 1"
              >
                <svg viewBox="0 0 20 20" class="h-5 w-5" aria-hidden="true">
                  <path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
        <div class="contents sm:flex sm:flex-col sm:items-start sm:gap-1">
          <!-- Oben bündig mit der ersten Knopfreihe, damit sie bei einer zweiten nicht wandert. -->
          <p
            class="flex h-12 items-center self-start text-sm font-medium text-slate-600 sm:block sm:h-auto"
          >
            <span>Doofes<br class="sm:hidden" /> Feld</span>
          </p>
          <AnnoyingFieldPicker
            class="min-h-26 w-40 content-start sm:min-h-0 sm:w-auto"
            unselected-bg="bg-slate-100 sm:bg-white"
            :field-count="Math.max(0, Math.floor(newFieldCount || 0))"
            :selected="newAnnoyingFields"
            @toggle="toggleNewAnnoyingField"
          />
        </div>
        <button
          type="submit"
          class="col-span-2 mt-3 justify-self-center rounded-lg bg-emerald-600 px-6 py-3 text-lg font-medium text-white hover:bg-emerald-700 sm:mt-0 sm:h-12 sm:py-0 sm:text-base"
        >
          Trainingstag<br class="sm:hidden" />
          starten
        </button>
      </form>
      <p v-if="startError" class="text-red-600">{{ startError }}</p>
    </section>

    <template v-else>
      <section
        class="-mx-5 -mt-5 grid grid-cols-[1fr_auto] items-center gap-3 border-b border-slate-300 bg-white px-5 py-4 sm:m-0 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:rounded-xl sm:border sm:p-4"
      >
        <div>
          <p class="font-semibold">Trainingstag {{ trainingDay.current.date }}</p>
        </div>
        <label class="flex items-center gap-2 text-md">
          Felder
          <input
            :value="trainingDay.current.fieldCount"
            type="number"
            min="1"
            class="w-10 h-10 rounded-lg border border-slate-300 px-2 py-1"
            @change="onFieldCountChange"
          />
        </label>
        <div class="col-span-2 flex flex-wrap items-center gap-2 sm:order-last sm:w-full">
          <span>Doofes Feld</span>
          <AnnoyingFieldPicker
            :field-count="trainingDay.current.fieldCount"
            :selected="trainingDay.current.annoyingFields ?? []"
            @toggle="toggleAnnoyingField"
          />
        </div>
        <div class="col-start-2 row-span-2 row-start-1 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            class="rounded-lg bg-red-800 px-3 py-3 text-sm text-white hover:bg-red-900"
            @click="confirmingFinish = true"
          >
            Trainingstag<br class="sm:hidden" />
            beenden
          </button>
        </div>
      </section>
      <p v-if="actionError" class="text-red-600">{{ actionError }}</p>
      <ConfirmDialog
        v-if="confirmingFinish"
        message="Trainingstag wirklich beenden?"
        @confirm="finishDay"
        @cancel="confirmingFinish = false"
      />

      <AttendanceList />

      <RoundProposal v-if="roundDraft.doublesCourts !== null" @confirmed="emit('roundConfirmed')" />
      <PauseSinglesPicker v-else-if="orderChecked" />
      <button
        v-else
        type="button"
        :disabled="orderNames.length === 0"
        class="w-full rounded-lg bg-indigo-600 px-4 py-3 font-medium text-white disabled:opacity-40 sm:w-auto"
        @click="checkingOrder = true"
      >
        Weiter
      </button>
      <StrengthOrderCheckDialog
        v-if="checkingOrder"
        :names="orderNames"
        @edit="editOrder"
        @confirm="confirmOrder"
        @cancel="checkingOrder = false"
      />
    </template>
  </div>
</template>
