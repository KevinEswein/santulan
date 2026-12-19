import { defineStore } from 'pinia'
import type { Member } from '@/types'

/** Dauerhafte Mitgliederliste, im localStorage gespeichert (`persist: true`). */
export const useMembersStore = defineStore('members', {
  state: () => ({
    members: [] as Member[],
  }),
  getters: {
    active: (state) => state.members.filter((member) => !member.archived),
    byId: (state) => {
      const map = new Map(state.members.map((member) => [member.id, member]))
      return (id: string) => map.get(id)
    },
  },
  actions: {
    add(name: string): Member {
      const trimmed = name.trim()
      if (!trimmed) {
        throw new Error('Name darf nicht leer sein.')
      }
      const member: Member = { id: crypto.randomUUID(), name: trimmed, archived: false }
      this.members.push(member)
      return member
    },
    rename(id: string, name: string) {
      const trimmed = name.trim()
      if (!trimmed) {
        throw new Error('Name darf nicht leer sein.')
      }
      this.requireMember(id).name = trimmed
    },
    /**
     * Archiviert ein Mitglied: es verschwindet aus allen Listen, bleibt aber in den Daten. Die
     * Oberfläche nutzt das nur beim "Entfernen" von Spielern, die schon gespielt haben (siehe
     * `AttendanceList.vue`), damit ihre Runden weiterhin auf sie verweisen können.
     */
    setArchived(id: string, archived: boolean) {
      this.requireMember(id).archived = archived
    },
    /** Löscht ein Mitglied endgültig. Nur für Mitglieder, auf die keine Runde verweist. */
    remove(id: string) {
      this.requireMember(id)
      this.members = this.members.filter((member) => member.id !== id)
    },
    /** Ersetzt die komplette Liste (nur für den JSON-Import in `DataView`). */
    replaceAll(members: Member[]) {
      this.members = members
    },
    requireMember(id: string): Member {
      const member = this.members.find((candidate) => candidate.id === id)
      if (!member) {
        throw new Error('Mitglied nicht gefunden.')
      }
      return member
    },
  },
  persist: true,
})
