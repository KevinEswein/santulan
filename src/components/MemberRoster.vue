<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'

const members = useMembersStore()
const trainingDay = useTrainingDayStore()
const roundDraft = useRoundDraftStore()

const newName = ref('')
const error = ref('')
const locked = computed(() => roundDraft.doublesCourts !== null)
const selectedCount = computed(() => trainingDay.current?.strengthOrder.length ?? 0)

function isSelected(id: string): boolean {
  return trainingDay.current?.strengthOrder.includes(id) ?? false
}

function toggle(id: string) {
  if (locked.value) return
  error.value = ''
  try {
    if (isSelected(id)) {
      trainingDay.removeFromStrengthOrder(id)
    } else {
      trainingDay.addToStrengthOrder(id)
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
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
    error.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <section>
    <h2 class="mb-2 text-lg font-semibold">
      Anwesende Spieler auswählen ({{ selectedCount }} Spieler:innen)
    </h2>
    <div class="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      <button
        v-for="member in members.active"
        :key="member.id"
        type="button"
        :disabled="locked"
        class="rounded-xl px-4 py-3 text-lg font-medium shadow transition disabled:opacity-50"
        :class="
          isSelected(member.id)
            ? 'bg-emerald-600 text-white'
            : 'border border-slate-300 bg-white text-slate-800'
        "
        @click="toggle(member.id)"
      >
        {{ member.name }}
      </button>
    </div>
    <form class="flex gap-2" @submit.prevent="addMember">
      <input
        v-model="newName"
        type="text"
        placeholder="Neues Mitglied"
        class="flex-1 rounded-lg border border-slate-300 px-3 py-2"
      />
      <button type="submit" class="rounded-lg bg-slate-800 px-4 py-2 text-white">Anlegen</button>
    </form>
    <p v-if="error" class="mt-2 text-red-600">{{ error }}</p>
  </section>
</template>
