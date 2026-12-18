<script setup lang="ts">
import { ref } from 'vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'
import { parseAppData } from '@/types/validation'
import type { AppData } from '@/types'

const members = useMembersStore()
const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()

const importError = ref('')
const importSuccess = ref('')

function exportData() {
  const data: AppData = {
    members: members.members,
    currentTrainingDay: trainingDay.current,
    finishedTrainingDays: trainingDay.finished,
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `santulan-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
}

async function onImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  importError.value = ''
  importSuccess.value = ''
  if (!file) return

  try {
    const result = parseAppData(await file.text())
    if (!result.ok) {
      importError.value = result.message
      return
    }
    const confirmed = window.confirm(
      'Der Import ersetzt alle Mitglieder und Trainingstage in diesem Browser durch den Inhalt der Datei. Fortfahren?',
    )
    if (!confirmed) return

    members.replaceAll(result.data.members)
    trainingDay.replaceAll(result.data.currentTrainingDay, result.data.finishedTrainingDays)
    // Ein halb fertiger Rundenentwurf gehört zum alten Datenstand.
    roundDraft.reset()
    importSuccess.value = `Import abgeschlossen: ${result.data.members.length} Mitglieder, ${result.data.finishedTrainingDays.length} abgeschlossene Trainingstage.`
  } finally {
    // Dieselbe Datei soll erneut auswählbar sein (sonst feuert kein weiteres `change`).
    input.value = ''
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-6 p-5 sm:p-6">
    <h2 class="text-lg font-semibold">Daten</h2>

    <p class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      Alle Daten liegen nur in diesem Browser auf diesem Gerät. Ein anderes Gerät oder ein anderer
      Browser sieht sie nicht, und das Löschen der Browserdaten entfernt sie. Exportiere deshalb
      regelmäßig ein Backup.
    </p>

    <section class="rounded-xl border border-slate-300 bg-white p-4">
      <h3 class="mb-2 font-medium">Export</h3>
      <p class="mb-3 text-sm text-slate-500">
        Speichert Mitgliederliste, laufenden Trainingstag und alle abgeschlossenen Trainingstage
        als JSON-Datei (Backup).
      </p>
      <button type="button" class="rounded-lg bg-slate-800 px-4 py-2 text-white" @click="exportData">
        Als JSON exportieren
      </button>
    </section>

    <section class="rounded-xl border border-slate-300 bg-white p-4">
      <h3 class="mb-2 font-medium">Import</h3>
      <p class="mb-3 text-sm text-slate-500">
        Lädt ein zuvor exportiertes Backup. Ersetzt nach Rückfrage alle Daten in diesem Browser.
      </p>
      <!-- Das native Datei-Feld lässt sich kaum gestalten: unsichtbar machen und über das Label
           als Button auslösen (sr-only statt hidden, damit es per Tastatur erreichbar bleibt). -->
      <label
        class="inline-block cursor-pointer rounded-lg bg-slate-800 px-4 py-2 text-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-slate-800"
      >
        Aus JSON importieren
        <input type="file" accept="application/json,.json" class="sr-only" @change="onImportFile" />
      </label>
      <p v-if="importError" class="mt-2 text-red-600">{{ importError }}</p>
      <p v-if="importSuccess" class="mt-2 text-emerald-700">{{ importSuccess }}</p>
    </section>
  </div>
</template>
