import { createRng, randomInt, shuffled, type Rng } from './rng'
import { buildPairCounts, partnerCount, opponentCount, type PairCounts } from './history'
import { partnerPenalty, opponentPenalty } from './penalties'
import { courtDiff, maxDiffAcrossCourts } from './balance'
import { defaultSchedulerConfig, type SchedulerConfig } from './config'
import type { DoubleCourtProposal, ScheduleDoublesInput, ScheduleDoublesResult } from './types'

/**
 * Suchaufwand der lokalen Suche. Reine Performance-Parameter (kein Fairness-Kriterium), daher
 * hier und nicht in `config.ts`. Bei 40 Spielern/10 Feldern bleibt das deutlich unter 1 Sekunde
 * (SPEC.md-Anforderung) — siehe Performance-Test in `__tests__/scheduleDoubles.spec.ts`.
 */
const RESTARTS = 40
const SWAPS_PER_RESTART = 300

type Group = [string, string, string, string]

function teamSplitsOfGroup(group: Group): DoubleCourtProposal[] {
  const [a, b, c, d] = group
  return [
    { teamA: [a, b], teamB: [c, d] },
    { teamA: [a, c], teamB: [b, d] },
    { teamA: [a, d], teamB: [b, c] },
  ]
}

/** Von den 3 möglichen 2-gegen-2-Aufteilungen einer Vierergruppe die ausgeglichenste wählen. */
function bestSplitForGroup(group: Group, strengthById: Map<string, number>): DoubleCourtProposal {
  const splits = teamSplitsOfGroup(group)
  return splits.reduce((best, candidate) =>
    courtDiff(candidate, strengthById) < courtDiff(best, strengthById) ? candidate : best,
  )
}

function randomAssignment(
  playerIds: string[],
  courtCount: number,
  strengthById: Map<string, number>,
  rng: Rng,
): DoubleCourtProposal[] {
  const order = shuffled(playerIds, rng)
  const courts: DoubleCourtProposal[] = []
  for (let i = 0; i < courtCount; i++) {
    const group = order.slice(i * 4, i * 4 + 4) as Group
    courts.push(bestSplitForGroup(group, strengthById))
  }
  return courts
}

/** Flache Spielerliste in Feld-Reihenfolge, zum Tauschen zweier beliebiger Plätze. */
function flatten(courts: DoubleCourtProposal[]): string[] {
  return courts.flatMap((court) => [...court.teamA, ...court.teamB])
}

function rebuildFromFlat(flat: string[], strengthById: Map<string, number>): DoubleCourtProposal[] {
  const courts: DoubleCourtProposal[] = []
  for (let i = 0; i < flat.length; i += 4) {
    const group = flat.slice(i, i + 4) as Group
    courts.push(bestSplitForGroup(group, strengthById))
  }
  return courts
}

/**
 * Mehrere zufällige Startlösungen, jeweils verbessert durch Tauschen von Spielern zwischen
 * Feldern (SPEC.md, "Suche"). `cost` bewertet eine komplette Zuordnung; die Suche minimiert sie.
 * `seedSolution` wird (falls vorhanden) als erste Startlösung verwendet — damit kann eine Stufe
 * garantiert nicht schlechter abschneiden als das Ergebnis der vorherigen Stufe.
 */
function localSearch(
  playerIds: string[],
  courtCount: number,
  strengthById: Map<string, number>,
  rng: Rng,
  cost: (courts: DoubleCourtProposal[]) => number,
  seedSolution?: DoubleCourtProposal[],
): { courts: DoubleCourtProposal[]; cost: number } {
  let best: DoubleCourtProposal[] | null = null
  let bestCost = Infinity

  for (let restart = 0; restart < RESTARTS; restart++) {
    let current =
      restart === 0 && seedSolution
        ? seedSolution
        : randomAssignment(playerIds, courtCount, strengthById, rng)
    let currentCost = cost(current)

    for (let swap = 0; swap < SWAPS_PER_RESTART; swap++) {
      const flat = flatten(current)
      const i = randomInt(rng, flat.length)
      let j = randomInt(rng, flat.length)
      if (j === i) j = (j + 1) % flat.length
      ;[flat[i], flat[j]] = [flat[j], flat[i]]
      const candidate = rebuildFromFlat(flat, strengthById)
      const candidateCost = cost(candidate)
      if (candidateCost <= currentCost) {
        current = candidate
        currentCost = candidateCost
      }
    }

    if (currentCost < bestCost) {
      bestCost = currentCost
      best = current
    }
  }

  return { courts: best as DoubleCourtProposal[], cost: bestCost }
}

function repetitionCost(
  courts: DoubleCourtProposal[],
  counts: PairCounts,
  config: SchedulerConfig,
): number {
  let cost = 0
  for (const court of courts) {
    cost += partnerPenalty(partnerCount(counts, court.teamA[0], court.teamA[1]), config)
    cost += partnerPenalty(partnerCount(counts, court.teamB[0], court.teamB[1]), config)
    for (const a of court.teamA) {
      for (const b of court.teamB) {
        cost += opponentPenalty(opponentCount(counts, a, b), config)
      }
    }
  }
  return cost
}

/**
 * Teilt die Doppel-Spieler auf die Felder auf. Kriterien in dieser Rangfolge (SPEC.md):
 * 1. Ausgeglichene Teams — Minimax-Differenz über alle Felder (die in Phase 1 geklärte
 *    Balance-Zielfunktion für mehrere Felder).
 * 2. Wechselnde Partner/Gegner — innerhalb der konfigurierten Toleranz um die in Stufe 1
 *    gefundene bestmögliche Balance.
 *
 * Zweistufig umgesetzt: Stufe 1 sucht die beste Balance, Stufe 2 sucht unter allen Lösungen
 * innerhalb der Toleranz um dieses Optimum die mit den geringsten Wiederholungs-Strafkosten
 * (verworfene Vorschläge dieser Runde zählen dabei wie zusätzliche Historie, SPEC.md "Retry").
 */
export function scheduleDoubles(
  input: ScheduleDoublesInput,
  config: SchedulerConfig = defaultSchedulerConfig,
): ScheduleDoublesResult {
  const { players, courtCount, history, discardedProposals, seed } = input

  if (players.length !== courtCount * 4) {
    throw new Error(
      `Erwarte ${courtCount * 4} Doppel-Spieler für ${courtCount} Felder, erhalten: ${players.length}.`,
    )
  }
  if (courtCount === 0) {
    return { courts: [], maxStrengthDiff: 0 }
  }

  const strengthById = new Map(players.map((player) => [player.id, player.strength]))
  const playerIds = players.map((player) => player.id)
  const rng = createRng(seed)

  const balanceStage = localSearch(playerIds, courtCount, strengthById, rng, (courts) =>
    maxDiffAcrossCourts(courts, strengthById),
  )
  const bestBalance = balanceStage.cost

  const counts = buildPairCounts(history, discardedProposals)
  const HARD_PENALTY = 1e9
  const TIE_BREAK_WEIGHT = 1e-6 // SPEC.md: "bei Gleichstand die geringere Differenz"
  const combinedCost = (courts: DoubleCourtProposal[]) => {
    const diff = maxDiffAcrossCourts(courts, strengthById)
    const overTolerance = Math.max(0, diff - (bestBalance + config.balanceTolerance))
    return overTolerance * HARD_PENALTY + repetitionCost(courts, counts, config) + diff * TIE_BREAK_WEIGHT
  }
  const repetitionStage = localSearch(
    playerIds,
    courtCount,
    strengthById,
    rng,
    combinedCost,
    balanceStage.courts,
  )

  return {
    courts: repetitionStage.courts,
    maxStrengthDiff: maxDiffAcrossCourts(repetitionStage.courts, strengthById),
  }
}
