/**
 * `npm run simulate [-- --tolerance=<Punkte>] [--annoying-field=<Feldnummer>]`
 *
 * Mit `--annoying-field` ist dieses Feld in jedem Szenario ein "doofes Feld" (sofern es das Feld
 * dort gibt); die Tabelle zeigt dann zusätzlich, wie oft ein Spieler höchstens darauf stand.
 *
 * Spielt die vier Szenarien aus SPEC.md ("Tests und Nachweis der Fairness") je 10 Runden durch
 * und druckt Fairness-Kennzahlen. Nutzt relative statt aliasierte Imports, weil `tsx` die
 * `@/*`-Pfadzuordnung aus `tsconfig.app.json` nicht automatisch aus dem Projekt-Referenz-Root
 * `tsconfig.json` übernimmt.
 */
import { computeAttendanceSplit } from '../src/scheduler/attendance'
import { scheduleDoubles } from '../src/scheduler/scheduleDoubles'
import { buildPairCounts, partnersOf } from '../src/scheduler/history'
import { buildAnnoyingFieldCounts } from '../src/scheduler/annoyingFields'
import { defaultSchedulerConfig } from '../src/scheduler/config'
import type { Round } from '../src/types'
import type { DoublesPlayer } from '../src/scheduler/types'

interface Scenario {
  label: string
  playerCount: number
  fieldCount: number
}

const SCENARIOS: Scenario[] = [
  { label: '16 Spieler / 4 Felder', playerCount: 16, fieldCount: 4 },
  { label: '13 Spieler / 3 Felder', playerCount: 13, fieldCount: 3 },
  { label: '10 Spieler / 3 Felder', playerCount: 10, fieldCount: 3 },
  { label: '8 Spieler / 2 Felder', playerCount: 8, fieldCount: 2 },
]

const ROUNDS_PER_SCENARIO = 10

function parseTolerance(): number {
  const flag = process.argv.find((arg) => arg.startsWith('--tolerance='))
  if (flag) {
    return Number(flag.split('=')[1])
  }
  const positional = process.argv.slice(2).find((arg) => !arg.startsWith('--'))
  if (positional) {
    return Number(positional)
  }
  return defaultSchedulerConfig.balanceTolerance
}

function parseAnnoyingField(): number | null {
  const flag = process.argv.find((arg) => arg.startsWith('--annoying-field='))
  return flag ? Number(flag.split('=')[1]) : null
}

/** Wählt die `count` Spieler mit dem niedrigsten Zähler aus `pool`, Ties nach fixer Reihenfolge. */
function pickFewest(pool: string[], counter: Map<string, number>, count: number): string[] {
  return pool
    .slice()
    .sort((a, b) => (counter.get(a) ?? 0) - (counter.get(b) ?? 0) || pool.indexOf(a) - pool.indexOf(b))
    .slice(0, count)
}

function runScenario(scenario: Scenario, tolerance: number, annoyingField: number | null) {
  const annoyingFields =
    annoyingField !== null && annoyingField <= scenario.fieldCount ? [annoyingField] : []
  const config = { ...defaultSchedulerConfig, balanceTolerance: tolerance }
  const ids = Array.from({ length: scenario.playerCount }, (_, i) => `p${i + 1}`)
  // Rang 1 von n hat Stärke n (SPEC.md) — fixe Stärken-Reihenfolge für das ganze Szenario.
  const strengthById = new Map(ids.map((id, i) => [id, scenario.playerCount - i]))

  const pauseCounter = new Map<string, number>(ids.map((id) => [id, 0]))
  const singlesCounter = new Map<string, number>(ids.map((id) => [id, 0]))
  const history: Round[] = []
  const allCourtDiffs: number[] = []

  const split = computeAttendanceSplit(scenario.playerCount, scenario.fieldCount)
  if (!split.ok) {
    throw new Error(`Szenario "${scenario.label}" ist ungültig: ${split.message}`)
  }

  for (let round = 0; round < ROUNDS_PER_SCENARIO; round++) {
    const pausedIds = pickFewest(ids, pauseCounter, split.pauseCount)
    const remainingAfterPause = ids.filter((id) => !pausedIds.includes(id))
    const singlesIds =
      split.singlesCount === 1 ? pickFewest(remainingAfterPause, singlesCounter, 2) : []
    const doublesIds = remainingAfterPause.filter((id) => !singlesIds.includes(id))

    const doublesPlayers: DoublesPlayer[] = doublesIds.map((id) => ({
      id,
      strength: strengthById.get(id)!,
    }))
    const result = scheduleDoubles(
      {
        players: doublesPlayers,
        courtCount: split.doublesCourtCount,
        history,
        discardedProposals: [],
        seed: scenario.playerCount * 1000 + round,
        singles: singlesIds.length === 2 ? [singlesIds[0], singlesIds[1]] : undefined,
        fieldCount: scenario.fieldCount,
        annoyingFields,
      },
      config,
    )

    for (const court of result.courts) {
      const strengthA = strengthById.get(court.teamA[0])! + strengthById.get(court.teamA[1])!
      const strengthB = strengthById.get(court.teamB[0])! + strengthById.get(court.teamB[1])!
      allCourtDiffs.push(Math.abs(strengthA - strengthB))
    }

    history.push({
      id: `round-${round}`,
      courts: result.courts.map((court, i) => ({ fieldNumber: result.courtFieldNumbers[i], ...court })),
      singles:
        singlesIds.length === 2 && result.singlesFieldNumber !== null
          ? { fieldNumber: result.singlesFieldNumber, playerA: singlesIds[0], playerB: singlesIds[1] }
          : undefined,
      pausedPlayerIds: pausedIds,
      annoyingFields,
    })

    for (const id of pausedIds) pauseCounter.set(id, (pauseCounter.get(id) ?? 0) + 1)
    for (const id of singlesIds) singlesCounter.set(id, (singlesCounter.get(id) ?? 0) + 1)
  }

  const counts = buildPairCounts(history)
  const maxPartnerRepeat = Math.max(0, ...counts.partners.values())
  const maxOpponentRepeat = Math.max(0, ...counts.opponents.values())

  const distinctPartnersPerPlayer = ids.map((id) => partnersOf(counts, id).length)
  const annoyingCounts = buildAnnoyingFieldCounts(history)

  return {
    Szenario: scenario.label,
    'ø Diff': average(allCourtDiffs).toFixed(2),
    'max Diff': Math.max(0, ...allCourtDiffs),
    'max Partner-Wdh.': maxPartnerRepeat,
    'max Gegner-Wdh.': maxOpponentRepeat,
    'ø verschied. Partner': average(distinctPartnersPerPlayer).toFixed(2),
    'min verschied. Partner': Math.min(...distinctPartnersPerPlayer),
    ...(annoyingField !== null && {
      'max Doofes Feld': annoyingFields.length > 0 ? Math.max(0, ...annoyingCounts.values()) : '–',
    }),
  }
}

function average(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

function main() {
  const tolerance = parseTolerance()
  const annoyingField = parseAnnoyingField()
  console.log(
    `Simulation über ${ROUNDS_PER_SCENARIO} Runden je Szenario, Toleranz = ${tolerance}` +
      (annoyingField !== null ? `, doofes Feld = ${annoyingField}` : '') +
      '\n',
  )
  const rows = SCENARIOS.map((scenario) => runScenario(scenario, tolerance, annoyingField))
  console.table(rows)
}

main()
