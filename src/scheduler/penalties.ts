import type { SchedulerConfig } from './config'

/**
 * Quadratische Eskalation (SPEC.md: "Jede weitere Wiederholung wiegt schwerer als die
 * vorherige"). `priorCount` ist, wie oft das Paar vor DIESEM Vorschlag bereits Partner/Gegner
 * war (Historie + verworfene Vorschläge dieser Runde) — beim ersten Mal (priorCount = 0) fällt
 * keine Strafe an, das ist noch keine Wiederholung.
 */
export function partnerPenalty(priorCount: number, config: SchedulerConfig): number {
  return priorCount * priorCount * config.partnerWeight
}

export function opponentPenalty(priorCount: number, config: SchedulerConfig): number {
  return priorCount * priorCount * config.opponentWeight
}
