import { defineStore } from 'pinia'
import { useTrainingDayStore } from './trainingDay'
import { computeAttendanceSplit, type AttendanceSplit } from '@/scheduler/attendance'
import { scheduleDoubles } from '@/scheduler/scheduleDoubles'
import { buildAnnoyingFieldCounts } from '@/scheduler/annoyingFields'
import type { DoubleCourtProposal, DoublesPlayer } from '@/scheduler/types'
import type { DoubleCourt, SinglesMatch } from '@/types'

type Location =
  | { kind: 'court'; courtIndex: number; team: 'teamA' | 'teamB'; slot: 0 | 1 }
  | { kind: 'singles'; slot: 0 | 1 }
  | { kind: 'paused'; index: number }

/**
 * Entwurf der aktuell im Aufbau befindlichen Runde (SPEC.md, Ablauf Schritte 5-9). Bewusst NICHT
 * persistiert: ein Reload mitten im Rundenaufbau springt zurück zu Schritt 5 (Pause-/Einzel-
 * Auswahl), der Trainingstag selbst (bestätigte Runden, Stärken-Reihenfolge) bleibt unberührt.
 */
export const useRoundDraftStore = defineStore('roundDraft', {
  state: () => ({
    pausedIds: [] as string[],
    singlesIds: [] as string[],
    doublesCourts: null as DoubleCourtProposal[] | null,
    /** Feldnummer je Doppel, parallel zu `doublesCourts` (vom Scheduler vergeben). */
    courtFieldNumbers: [] as number[],
    singlesFieldNumber: null as number | null,
    /** Doofe Felder zum Zeitpunkt des Vorschlags — werden so mit der Runde gespeichert. */
    proposalAnnoyingFields: [] as number[],
    discardedProposals: [] as DoubleCourtProposal[][],
    seed: 0,
  }),
  getters: {
    attendanceSplit(): AttendanceSplit {
      const trainingDay = useTrainingDayStore()
      const day = trainingDay.current
      if (!day) {
        return { ok: false, message: 'Es läuft aktuell kein Trainingstag.' }
      }
      return computeAttendanceSplit(day.strengthOrder.length, day.fieldCount)
    },
    canStartProposal(): boolean {
      const split = this.attendanceSplit
      if (!split.ok) return false
      return (
        this.pausedIds.length === split.pauseCount &&
        this.singlesIds.length === split.singlesCount * 2
      )
    },
    /** Wie oft ein Spieler heute bereits pausiert hat (nur bestätigte Runden). */
    pauseCountByPlayer(): (id: string) => number {
      const trainingDay = useTrainingDayStore()
      const rounds = trainingDay.current?.rounds ?? []
      return (id: string) => rounds.filter((round) => round.pausedPlayerIds.includes(id)).length
    },
    /** Wie oft ein Spieler heute bereits auf einem doofen Feld stand (nur bestätigte Runden). */
    annoyingCountByPlayer(): (id: string) => number {
      const trainingDay = useTrainingDayStore()
      const counts = buildAnnoyingFieldCounts(trainingDay.current?.rounds ?? [])
      return (id: string) => counts.get(id) ?? 0
    },
    /** Wie oft ein Spieler heute bereits Einzel gespielt hat (nur bestätigte Runden). */
    singlesCountByPlayer(): (id: string) => number {
      const trainingDay = useTrainingDayStore()
      const rounds = trainingDay.current?.rounds ?? []
      return (id: string) =>
        rounds.filter(
          (round) => round.singles?.playerA === id || round.singles?.playerB === id,
        ).length
    },
  },
  actions: {
    togglePaused(id: string) {
      if (this.doublesCourts) {
        throw new Error(
          'Die Pause-Auswahl ist nach "Einteilung starten" nur noch per Tausch im Vorschlag änderbar.',
        )
      }
      if (this.pausedIds.includes(id)) {
        this.pausedIds = this.pausedIds.filter((x) => x !== id)
        return
      }
      const split = this.attendanceSplit
      if (!split.ok || this.pausedIds.length >= split.pauseCount) return
      this.singlesIds = this.singlesIds.filter((x) => x !== id)
      this.pausedIds.push(id)
    },

    toggleSingles(id: string) {
      if (this.doublesCourts) {
        throw new Error(
          'Die Einzel-Auswahl ist nach "Einteilung starten" nur noch per Tausch im Vorschlag änderbar.',
        )
      }
      if (this.singlesIds.includes(id)) {
        this.singlesIds = this.singlesIds.filter((x) => x !== id)
        return
      }
      const split = this.attendanceSplit
      if (!split.ok || this.singlesIds.length >= split.singlesCount * 2) return
      this.pausedIds = this.pausedIds.filter((x) => x !== id)
      this.singlesIds.push(id)
    },

    /** "Einteilung starten" (SPEC.md, Schritt 6). */
    startProposal() {
      this.buildProposal([])
    },

    /** "Retry" (SPEC.md, Schritt 7): neuer Seed, alle bisherigen Vorschläge dieser Runde zählen als Strafkosten. */
    retry() {
      if (!this.doublesCourts) return
      this.buildProposal([...this.discardedProposals, this.doublesCourts])
    },

    buildProposal(discardedProposals: DoubleCourtProposal[][]) {
      const trainingDay = useTrainingDayStore()
      const day = trainingDay.current
      if (!day) throw new Error('Es läuft aktuell kein Trainingstag.')
      const split = this.attendanceSplit
      if (!split.ok || !this.canStartProposal) {
        throw new Error('Pause-/Einzel-Auswahl ist unvollständig.')
      }

      const n = day.strengthOrder.length
      const doublesIds = day.strengthOrder.filter(
        (id) => !this.pausedIds.includes(id) && !this.singlesIds.includes(id),
      )
      const players: DoublesPlayer[] = doublesIds.map((id) => ({
        id,
        strength: n - day.strengthOrder.indexOf(id),
      }))

      this.seed += 1
      const annoyingFields = [...(day.annoyingFields ?? [])]
      const result = scheduleDoubles({
        players,
        courtCount: split.doublesCourtCount,
        history: day.rounds,
        discardedProposals,
        seed: this.seed,
        singles:
          this.singlesIds.length === 2 ? [this.singlesIds[0], this.singlesIds[1]] : undefined,
        fieldCount: day.fieldCount,
        annoyingFields,
      })
      this.discardedProposals = discardedProposals
      this.doublesCourts = result.courts
      this.courtFieldNumbers = result.courtFieldNumbers
      this.singlesFieldNumber = result.singlesFieldNumber
      this.proposalAnnoyingFields = annoyingFields
    },

    /**
     * Nimmt einen Spieler, der nicht mehr anwesend ist, aus der Pause-/Einzel-Auswahl. Ohne das
     * bliebe er dort unsichtbar ausgewählt, und die Runde ließe sich nicht mehr starten.
     */
    dropPlayer(id: string) {
      if (this.doublesCourts) {
        throw new Error('Während einer offenen Einteilung erst "Abbrechen" tippen.')
      }
      this.pausedIds = this.pausedIds.filter((x) => x !== id)
      this.singlesIds = this.singlesIds.filter((x) => x !== id)
    },

    /**
     * Setzt die Pause- bzw. Einzel-Auswahl zurück, sobald sie nicht mehr zur Aufteilung passt,
     * weil sich Anwesenheit oder Felderzahl geändert haben: Werden weniger (oder keine) Pausen
     * bzw. Einzel gebraucht als ausgewählt sind, wird die jeweilige Auswahl komplett geleert —
     * welche der Ausgewählten übrig bleiben sollten, ist nicht eindeutig. Passt sie noch (gleich
     * viele oder mehr nötig), bleibt sie stehen. Während eines offenen Vorschlags unverändert:
     * dann gehören die Ausgewählten zum Vorschlag (und die Anwesenheit ist gesperrt).
     */
    fitSelectionToSplit() {
      if (this.doublesCourts) return
      const split = this.attendanceSplit
      const pauseCount = split.ok ? split.pauseCount : 0
      const singlesPlayerCount = split.ok ? split.singlesCount * 2 : 0
      if (this.pausedIds.length > pauseCount) this.pausedIds = []
      if (this.singlesIds.length > singlesPlayerCount) this.singlesIds = []
    },

    /**
     * Verwirft den Vorschlag und kehrt zur Pause-/Einzel-Auswahl zurück, z. B. weil gerade noch
     * ein Spieler gekommen ist. Die Auswahl bleibt erhalten; die Anwesenheitsliste ist wieder
     * bearbeitbar. Verworfene Retry-Vorschläge vergisst die App dabei: die Runde beginnt neu.
     */
    cancelProposal() {
      this.doublesCourts = null
      this.courtFieldNumbers = []
      this.singlesFieldNumber = null
      this.proposalAnnoyingFields = []
      this.discardedProposals = []
    },

    /** Tauscht zwei beliebige Spieler, auch zwischen Doppel, Einzel und Pause (SPEC.md, Schritt 8). */
    swap(idA: string, idB: string) {
      if (!this.doublesCourts) {
        throw new Error('Tauschen ist erst nach "Einteilung starten" möglich.')
      }
      if (idA === idB) return
      const locationA = this.locate(idA)
      const locationB = this.locate(idB)
      if (!locationA || !locationB) {
        throw new Error('Einer der beiden Spieler ist aktuell keiner Rolle zugeordnet.')
      }
      this.place(locationA, idB)
      this.place(locationB, idA)
    },

    locate(id: string): Location | null {
      if (this.doublesCourts) {
        for (let courtIndex = 0; courtIndex < this.doublesCourts.length; courtIndex++) {
          const court = this.doublesCourts[courtIndex]
          for (const team of ['teamA', 'teamB'] as const) {
            const slot = court[team].indexOf(id)
            if (slot !== -1) return { kind: 'court', courtIndex, team, slot: slot as 0 | 1 }
          }
        }
      }
      const singlesSlot = this.singlesIds.indexOf(id)
      if (singlesSlot !== -1) return { kind: 'singles', slot: singlesSlot as 0 | 1 }
      const pausedIndex = this.pausedIds.indexOf(id)
      if (pausedIndex !== -1) return { kind: 'paused', index: pausedIndex }
      return null
    },

    place(location: Location, id: string) {
      if (location.kind === 'court') {
        this.doublesCourts![location.courtIndex][location.team][location.slot] = id
      } else if (location.kind === 'singles') {
        this.singlesIds[location.slot] = id
      } else {
        this.pausedIds[location.index] = id
      }
    },

    /** "Runde bestätigen" (SPEC.md, Schritt 9) — danach beginnt Schritt 5 wieder von vorn. */
    confirm() {
      const trainingDay = useTrainingDayStore()
      if (!this.doublesCourts) {
        throw new Error('Es gibt noch keinen Vorschlag zum Bestätigen.')
      }
      // Feldnummern stammen aus dem Vorschlag; Tauschen ändert nur Spieler, nie Felder.
      const courts: DoubleCourt[] = this.doublesCourts.map((court, i) => ({
        fieldNumber: this.courtFieldNumbers[i],
        teamA: [...court.teamA],
        teamB: [...court.teamB],
      }))
      const singles: SinglesMatch | undefined =
        this.singlesIds.length === 2 && this.singlesFieldNumber !== null
          ? {
              fieldNumber: this.singlesFieldNumber,
              playerA: this.singlesIds[0],
              playerB: this.singlesIds[1],
            }
          : undefined

      trainingDay.confirmRound({
        courts,
        singles,
        pausedPlayerIds: [...this.pausedIds],
        annoyingFields: [...this.proposalAnnoyingFields],
      })
      this.reset()
    },

    reset() {
      this.pausedIds = []
      this.singlesIds = []
      this.doublesCourts = null
      this.courtFieldNumbers = []
      this.singlesFieldNumber = null
      this.proposalAnnoyingFields = []
      this.discardedProposals = []
      this.seed = 0
    },
  },
})
