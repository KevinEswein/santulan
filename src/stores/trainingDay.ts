import { defineStore } from 'pinia'
import type { Round, TrainingDay } from '@/types'
import { normalizeAnnoyingFields } from '@/scheduler/annoyingFields'
import { referencedPlayerIds } from '@/types/validation'

/**
 * Laufender Trainingstag plus die Liste der abgeschlossenen, im localStorage gespeichert
 * (`persist: true`) — ein laufender Trainingstag übersteht so ein Neuladen der Seite (SPEC.md).
 */
export const useTrainingDayStore = defineStore('trainingDay', {
  state: () => ({
    current: null as TrainingDay | null,
    finished: [] as TrainingDay[],
  }),
  getters: {
    /**
     * Ob irgendein Trainingstag auf den Spieler verweist: Runden des laufenden Tags oder
     * Reihenfolge/Runden eines abgeschlossenen. Die Anwesenheit im laufenden Tag zählt nicht mit
     * (die lässt sich jederzeit zurücknehmen).
     */
    referencesPlayer: (state) => (id: string) => {
      const inCurrentRounds = state.current
        ? referencedPlayerIds({ ...state.current, strengthOrder: [] }).includes(id)
        : false
      return inCurrentRounds || state.finished.some((day) => referencedPlayerIds(day).includes(id))
    },
  },
  actions: {
    /**
     * Startet einen neuen Trainingstag. Solange ein Trainingstag läuft, muss er zuerst explizit
     * über `finishDay()` beendet werden (SPEC.md-Rückfrage: kein automatisches Abschließen).
     */
    startDay(date: string, fieldCount: number, annoyingFields: number[] = []): TrainingDay {
      if (this.current && this.current.status === 'running') {
        throw new Error(
          'Es läuft noch ein Trainingstag. Bitte zuerst über "Trainingstag beenden" abschließen.',
        )
      }
      this.current = {
        id: crypto.randomUUID(),
        date,
        fieldCount,
        annoyingFields: normalizeAnnoyingFields(annoyingFields, fieldCount),
        status: 'running',
        strengthOrder: [],
        rounds: [],
      }
      return this.current
    },

    /** Doofe Felder, die es mit der neuen Anzahl nicht mehr gibt, fallen dabei weg. */
    setFieldCount(fieldCount: number) {
      const day = this.requireCurrent()
      day.fieldCount = fieldCount
      day.annoyingFields = normalizeAnnoyingFields(day.annoyingFields ?? [], fieldCount)
    },

    /** Markiert ein Feld als doof bzw. hebt die Markierung wieder auf. */
    toggleAnnoyingField(fieldNumber: number) {
      const day = this.requireCurrent()
      const current = day.annoyingFields ?? []
      const next = current.includes(fieldNumber)
        ? current.filter((n) => n !== fieldNumber)
        : [...current, fieldNumber]
      day.annoyingFields = normalizeAnnoyingFields(next, day.fieldCount)
    },

    /** Erster Klick auf einen Spieler hängt ihn als schwächsten Anwesenden an die Reihenfolge an. */
    addToStrengthOrder(memberId: string) {
      const day = this.requireCurrent()
      if (day.strengthOrder.includes(memberId)) return
      day.strengthOrder.push(memberId)
    },

    removeFromStrengthOrder(memberId: string) {
      const day = this.requireCurrent()
      day.strengthOrder = day.strengthOrder.filter((id) => id !== memberId)
    },

    /** Setzt die komplette Reihenfolge neu (z. B. nach Drag & Drop in der UI). */
    reorderStrengthOrder(newOrder: string[]) {
      const day = this.requireCurrent()
      const known = new Set(day.strengthOrder)
      const provided = new Set(newOrder)
      if (known.size !== provided.size || [...known].some((id) => !provided.has(id))) {
        throw new Error('Die neue Reihenfolge muss genau dieselben Spieler enthalten.')
      }
      day.strengthOrder = [...newOrder]
    },

    /** Speichert eine Runde dauerhaft. Erst ab diesem Aufruf zählt sie in der Historie. */
    confirmRound(round: Omit<Round, 'id'>): Round {
      const day = this.requireCurrent()
      const confirmed: Round = { ...round, id: crypto.randomUUID() }
      day.rounds.push(confirmed)
      return confirmed
    },

    /** Macht ausschließlich die zuletzt bestätigte Runde rückgängig. */
    undoLastRound() {
      this.requireCurrent().rounds.pop()
    },

    /** Schließt den laufenden Trainingstag ab und verschiebt ihn in die Historie. */
    finishDay() {
      const day = this.requireCurrent()
      this.finished.unshift({ ...day, status: 'finished' })
      this.current = null
    },

    /** Ersetzt laufenden und abgeschlossene Trainingstage (nur für den JSON-Import in `DataView`). */
    replaceAll(current: TrainingDay | null, finished: TrainingDay[]) {
      this.current = current
      this.finished = finished
    },

    requireCurrent(): TrainingDay {
      if (!this.current) {
        throw new Error('Es läuft aktuell kein Trainingstag.')
      }
      return this.current
    },
  },
  persist: true,
})
