/**
 * Datenmodell für die Badminton-Einteilung.
 *
 * Siehe SPEC.md ("Datenmodell und Speicherung", "Ablauf") sowie die in Phase 1 geklärten
 * Rückfragen (dokumentiert in CLAUDE.md, Abschnitt "Architecture decisions already resolved"):
 * `strengthOrder` hält IMMER die volle Stärken-Reihenfolge aller Anwesenden eines Trainingstags,
 * nicht nur der aktuell im Doppel spielenden. Ein Spieler, der pausiert oder Einzel spielt,
 * bleibt an seiner Position stehen — seine Stärke (und die der Doppel-Spieler) ergibt sich aus
 * `strengthOrder.length - position`, nicht aus einer Neu-Nummerierung der Doppel-Teilmenge.
 */

/** Ein Vereinsmitglied. Die Liste aller Mitglieder bleibt dauerhaft gespeichert. */
export interface Member {
  id: string
  name: string
  /** Archivierte Mitglieder werden nicht mehr als Schaltfläche angeboten, aber nicht gelöscht. */
  archived: boolean
}

/** Ein Doppel auf einem Feld: zwei Teams zu je zwei Spielern (Member-IDs). */
export interface DoubleCourt {
  fieldNumber: number
  teamA: [string, string]
  teamB: [string, string]
}

/** Ein Einzel auf einem Feld: höchstens eines pro Runde (siehe SPEC.md, Pause-/Einzel-Regeln). */
export interface SinglesMatch {
  fieldNumber: number
  playerA: string
  playerB: string
}

/**
 * Eine bestätigte Runde. Nur bestätigte Runden werden gespeichert — verworfene Retry-Vorschläge
 * existieren ausschließlich im UI-Zustand während der Erstellung einer Runde (Phase 3) und
 * werden nie Teil dieses Modells.
 */
export interface Round {
  id: string
  courts: DoubleCourt[]
  singles?: SinglesMatch
  pausedPlayerIds: string[]
  /**
   * Feldnummern, die in dieser Runde "doofe Felder" waren (Stand bei der Einteilung). Daraus
   * zählt die App, wie oft jemand heute schon dort stand. Fehlt in Daten von vor dieser Funktion.
   */
  annoyingFields?: number[]
}

export type TrainingDayStatus = 'running' | 'finished'

/**
 * Ein Trainingstag. `strengthOrder` ist die volle Stärken-Reihenfolge aller Anwesenden
 * (Index 0 = Rang 1 = stärkster Spieler) und bleibt zwischen den Runden bearbeitbar. Ein
 * laufender Trainingstag (`status: 'running'`) übersteht ein Neuladen der Seite; `rounds`
 * startet pro Trainingstag leer.
 */
export interface TrainingDay {
  id: string
  /** ISO-Datum (YYYY-MM-DD). */
  date: string
  fieldCount: number
  /**
   * Feldnummern der "doofen Felder" (UI-Begriff, z. B. ohne Bodenmarkierung): dort soll möglichst
   * niemand mehrmals spielen — oberste Priorität der Einteilung. Leer oder fehlend = keines.
   */
  annoyingFields?: number[]
  status: TrainingDayStatus
  strengthOrder: string[]
  rounds: Round[]
}

/** Für Export/Import: der vollständige persistierte Zustand der App. */
export interface AppData {
  members: Member[]
  currentTrainingDay: TrainingDay | null
  finishedTrainingDays: TrainingDay[]
}
