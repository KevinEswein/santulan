import type { Round } from '@/types'

/** Ein Doppel-Spieler mit seiner absoluten Stärke (n − Position in der vollen Reihenfolge). */
export interface DoublesPlayer {
  id: string
  strength: number
}

/** Ein einzelnes Doppel innerhalb eines Vorschlags — ohne Feldnummer (reine Fairness-Einheit). */
export interface DoubleCourtProposal {
  teamA: [string, string]
  teamB: [string, string]
}

export interface ScheduleDoublesInput {
  /** Genau `courtCount * 4` Doppel-Spieler. */
  players: DoublesPlayer[]
  courtCount: number
  /** Nur bestätigte Runden des heutigen Trainingstags (SPEC.md: nur Bestätigtes zählt). */
  history: Round[]
  /** Alle in dieser Runde per Retry verworfenen Doppel-Vorschläge, chronologisch. */
  discardedProposals: DoubleCourtProposal[][]
  seed: number
  /**
   * Die beiden vom Coach gewählten Einzel-Spieler, falls es ein Einzel gibt. Fließt nur in die
   * Feldvergabe ein (das Einzel kann auf einem doofen Feld landen), nicht in die Doppel-Suche.
   */
  singles?: [string, string]
  /** Gesamtzahl der Felder heute. Standard: genau so viele, wie Doppel + Einzel brauchen. */
  fieldCount?: number
  /** Feldnummern der doofen Felder (siehe `annoyingFields.ts`). Leer/fehlend = keines. */
  annoyingFields?: number[]
}

export interface ScheduleDoublesResult {
  courts: DoubleCourtProposal[]
  /** Die erreichte Minimax-Differenz (größte Teamstärke-Differenz unter allen Feldern). */
  maxStrengthDiff: number
  /** Feldnummer je Doppel, parallel zu `courts`. */
  courtFieldNumbers: number[]
  /** Feldnummer des Einzels, `null` ohne Einzel. */
  singlesFieldNumber: number | null
  /** Strafkosten auf doofen Feldern; 0 = niemand kommt zum wiederholten Mal auf eines. */
  annoyingFieldCost: number
}
