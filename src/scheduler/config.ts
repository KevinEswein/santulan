/**
 * Konfiguration des Einteilungs-Algorithmus (SPEC.md, "Einteilungs-Algorithmus für die
 * Doppel"). Alle drei Werte sind reine Fairness-Policy, keine Performance-Parameter.
 *
 * Für das "Doofe Feld" (Kriterium 1) gibt es bewusst weder Gewicht noch Toleranz: es steht über
 * allen anderen Kriterien und wird nie gegen sie abgewogen. Die Strafform (k² für die k-te
 * Wiederholung) steht in `annoyingFields.ts`.
 */
export interface SchedulerConfig {
  /**
   * Um wie viele Stärke-Punkte die Minimax-Teamstärke-Differenz über alle Felder von der
   * bestmöglichen Balance abweichen darf, um stattdessen eine Partner-/Gegner-Wiederholung zu
   * vermeiden. SPEC.md-Standard: 0 — dann entscheidet ausschließlich die Balance, Wiederholungen
   * sind nur noch Tie-Breaker unter exakt gleich guten Lösungen.
   */
  balanceTolerance: number

  /**
   * Gewicht für Partner-Wiederholungen. Die tatsächliche Strafe für die k-te Wiederholung
   * (k = Anzahl bisheriger gemeinsamer Doppel heute + in bisher verworfenen Vorschlägen dieser
   * Runde) ist `k² · partnerWeight` — quadratisch, damit jede weitere Wiederholung schwerer
   * wiegt als die vorherige (SPEC.md).
   *
   * Der absolute Wert hat keinen Einfluss auf das Ergebnis (nur Rangfolgen zwischen Vorschlägen
   * zählen) — wichtig ist nur das Verhältnis zu `opponentWeight`.
   */
  partnerWeight: number

  /**
   * Gewicht für Gegner-Wiederholungen (zählt auch Gegner aus Einzeln mit, SPEC.md). Muss kleiner
   * als `partnerWeight` sein. Standard: die Hälfte.
   */
  opponentWeight: number
}

export const defaultSchedulerConfig: SchedulerConfig = {
  balanceTolerance: 0,
  partnerWeight: 10,
  opponentWeight: 5,
}
