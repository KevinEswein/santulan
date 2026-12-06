<script setup lang="ts">
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useAuthStore } from '@/stores/auth'
import type { AppData } from '@santulan/shared-types'

const members = useMembersStore()
const trainingDay = useTrainingDayStore()
const auth = useAuthStore()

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
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-6 p-4">
    <h2 class="text-lg font-semibold">Daten</h2>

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
        Noch nicht verfügbar — die Daten liegen inzwischen in der Datenbank, der Import einer
        JSON-Datei dorthin folgt in einer späteren Phase.
      </p>
      <input type="file" accept="application/json" disabled />
    </section>

    <section v-if="auth.user" class="rounded-xl border border-slate-300 bg-white p-4">
      <h3 class="mb-2 font-medium">Konto</h3>
      <p class="mb-3 text-sm text-slate-500">
        Angemeldet als {{ auth.user.username }} ({{ auth.user.clubName }}).
      </p>
      <button
        type="button"
        class="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 hover:bg-slate-100"
        @click="auth.logout()"
      >
        Abmelden
      </button>
    </section>
  </div>
</template>
