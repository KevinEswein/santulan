<script setup lang="ts">
import { computed, ref } from 'vue'
import draggable from 'vuedraggable'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'

/**
 * Eine einzige Liste für Anwesenheit und Stärken-Reihenfolge (SPEC.md, Schritte 1-3): oben die
 * Anwesenden in Stärken-Reihenfolge (grün markiert, mit Platznummer, per Drag & Drop sortierbar),
 * darunter die übrigen aktiven Mitglieder. Antippen eines übrigen Mitglieds hängt es als
 * schwächsten Anwesenden an. Entfernen geht nur über ✕, damit ein Antippen beim Sortieren auf
 * dem Handy niemanden versehentlich herausnimmt.
 */
const members = useMembersStore()
const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()

const newName = ref('')
const error = ref('')
const locked = computed(() => roundDraft.doublesCourts !== null)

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

const absentMembers = computed(() => {
  const present = new Set(order.value)
  return members.active.filter((member) => !present.has(member.id))
})

function nameFor(id: string): string {
  return members.byId(id)?.name ?? '?'
}

function add(id: string) {
  if (locked.value) return
  error.value = ''
  try {
    trainingDay.addToStrengthOrder(id)
  } catch (e) {
    reportError(e)
  }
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

function addMember() {
  if (!newName.value.trim()) return
  error.value = ''
  try {
    const member = members.add(newName.value)
    newName.value = ''
    if (!locked.value) {
      trainingDay.addToStrengthOrder(member.id)
    }
  } catch (e) {
    reportError(e)
  }
}
</script>

<template>
  <section>
    <h2 class="mb-1 text-lg font-semibold">
      Spieler:innen ({{ order.length }})
    </h2>
    <p class="mb-3 text-sm text-slate-500">
      Spieler in der Reihenfolge ihrer Stärke antippen (stärkster zuerst). Grün markierte per Ziehen
      umsortieren, mit ✕ entfernen.
    </p>

    <!-- Rechter Außenabstand (nur mobil) bei beiden Listen: rechts bleibt ein freier Streifen zum
         Scrollen, damit ein Wischen nicht versehentlich eine Kachel verschiebt oder antippt. -->
    <!-- Gezogene Kachel dunkler grün (SortableJS-Klassen: gewählt, Platzhalter, mitgezogene Kopie).
         Je genau eine Klasse, SortableJS kann keine Klassenliste; "!" weil die Kachel selbst
         schon bg-emerald-600 trägt. -->
    <draggable
      v-model="order"
      :item-key="(id: string) => id"
      :disabled="locked"
      chosen-class="bg-emerald-800!"
      ghost-class="bg-emerald-800!"
      drag-class="bg-emerald-800!"
      class="mr-20 flex flex-col gap-1 sm:mr-0"
      data-testid="strength-order"
    >
      <template #item="{ element, index }">
        <div
          class="relative flex items-center gap-3 rounded-xl bg-emerald-600 px-3 py-3 text-lg font-medium text-white shadow"
          :class="locked ? 'opacity-50' : 'cursor-grab'"
        >
          <span class="w-8 text-right font-mono text-base text-emerald-100">{{ index + 1 }}.</span>
          <span class="flex-1">{{ nameFor(element) }}</span>
          <svg
            class="pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-emerald-300 sm:hidden"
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
            class="px-2 text-emerald-100 hover:text-white disabled:opacity-30"
            :aria-label="`${nameFor(element)} entfernen`"
            @click="remove(element)"
          >
            ✕
          </button>
        </div>
      </template>
    </draggable>

    <div
      v-if="absentMembers.length > 0"
      class="mr-20 mt-1 flex flex-col gap-1 sm:mr-0"
      data-testid="absent-members"
    >
      <button
        v-for="member in absentMembers"
        :key="member.id"
        type="button"
        :disabled="locked"
        class="flex items-center gap-3 rounded-xl border border-slate-300 bg-white px-3 py-3 text-left text-lg font-medium text-slate-800 shadow transition disabled:opacity-50"
        @click="add(member.id)"
      >
        <span class="w-8" aria-hidden="true"></span>
        <span class="flex-1">{{ member.name }}</span>
      </button>
    </div>

    <p v-if="order.length === 0 && absentMembers.length === 0" class="text-slate-500">
      Noch keine Mitglieder angelegt.
    </p>

    <form class="mr-20 mt-4 flex gap-2 sm:mr-0" @submit.prevent="addMember">
      <input
        v-model="newName"
        type="text"
        placeholder="Neues Mitglied"
        class="min-w-0 flex-1 text-ellipsis rounded-lg border border-slate-300 px-3 py-2 placeholder:text-ellipsis"
      />
      <!-- min-w-0: ein Textfeld hat sonst eine Mindestbreite von ~20 Zeichen und schiebt den
           Button auf schmalen Handys über den Rand; so schrumpft stattdessen das Feld und der
           Platzhalter wird mit "…" abgekürzt. -->
      <button type="submit" class="shrink-0 rounded-lg bg-slate-800 px-4 py-2 text-white">
        Anlegen
      </button>
    </form>
    <p v-if="error" class="mt-2 text-red-600">{{ error }}</p>
  </section>
</template>
