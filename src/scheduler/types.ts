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
}

export interface ScheduleDoublesResult {
  courts: DoubleCourtProposal[]
  /** Die erreichte Minimax-Differenz (größte Teamstärke-Differenz unter allen Feldern). */
  maxStrengthDiff: number
}
