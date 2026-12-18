<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'
import AttendanceList from '@/components/AttendanceList.vue'
import PauseSinglesPicker from '@/components/PauseSinglesPicker.vue'
import RoundProposal from '@/components/RoundProposal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()

const newDate = ref(new Date().toISOString().slice(0, 10))
const newFieldCount = ref(3)
const startError = ref('')
const actionError = ref('')
const confirmingFinish = ref(false)

function startDay() {
  startError.value = ''
  try {
    trainingDay.startDay(newDate.value, newFieldCount.value)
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

function undoLastRound() {
  actionError.value = ''
  try {
    trainingDay.undoLastRound()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : String(error)
  }
}

const canUndo = computed(
  () => roundDraft.doublesCourts === null && (trainingDay.current?.rounds.length ?? 0) > 0,
)
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6 p-5 sm:p-6">
    <!--
      Startbildschirm: keine Kachel (App.vue färbt den Hintergrund dafür weiß). Auf dem Handy
      vertikal mittig im Bereich über der unteren Navigation, damit der Daumen die Bedienelemente
      erreicht: 100dvh minus Platz für die Navigation (pb-24 in App.vue) und das p-5 hier.
    -->
    <section
      v-if="!trainingDay.current"
      class="flex min-h-[calc(100dvh-8.5rem)] flex-col items-center justify-center gap-6 text-center sm:min-h-0 sm:items-start sm:text-left"
    >
      <h2 class="text-xl font-semibold">Neuer Trainingstag</h2>
      <form
        class="flex flex-col items-center gap-6 sm:flex-row sm:items-end sm:gap-4"
        @submit.prevent="startDay"
      >
        <div class="flex gap-3 text-left">
          <label class="flex flex-col gap-1 text-sm font-medium text-slate-600">
            Datum
            <input
              v-model="newDate"
              type="date"
              class="h-12 rounded-lg border border-slate-300 bg-white px-3 text-slate-900"
            />
          </label>
          <label class="flex flex-col gap-1 text-sm font-medium text-slate-600">
            Felder
            <input
              v-model.number="newFieldCount"
              type="number"
              min="1"
              class="h-12 w-20 rounded-lg border border-slate-300 bg-white px-3 text-slate-900"
            />
          </label>
        </div>
        <button
          type="submit"
          class="rounded-lg bg-emerald-600 px-6 py-3 text-lg font-medium text-white hover:bg-emerald-700 sm:h-12 sm:py-0 sm:text-base"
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
          <p class="font-semibold">
            Trainingstag<br class="sm:hidden" />
            {{ trainingDay.current.date }}
          </p>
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
        <div class="col-start-2 row-span-2 row-start-1 flex flex-col gap-2 sm:flex-row">
          <button
            v-if="canUndo"
            type="button"
            class="rounded-lg border border-slate-400 px-3 py-3 text-sm"
            @click="undoLastRound"
          >
            Letzte Runde rückgängig
          </button>
          <button
            type="button"
            class="rounded-lg bg-red-800 px-3 py-3 text-sm text-white hover:bg-red-900"
            @click="confirmingFinish = true"
          >
            <!-- Umbruch nur ohne "Letzte Runde rückgängig": daneben ist die Spalte ohnehin breit genug. -->
            Trainingstag<br v-if="!canUndo" class="sm:hidden" />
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

      <PauseSinglesPicker v-if="roundDraft.doublesCourts === null" />
      <RoundProposal v-else />
    </template>
  </div>
</template>
