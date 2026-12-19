import { describe, expect, it } from 'vitest'
import { scheduleDoubles } from '@/scheduler/scheduleDoubles'
import type { DoubleCourtProposal, DoublesPlayer, ScheduleDoublesInput } from '@/scheduler/types'
import type { Round } from '@/types'

function players(strengths: Record<string, number>): DoublesPlayer[] {
  return Object.entries(strengths).map(([id, strength]) => ({ id, strength }))
}

function baseInput(overrides: Partial<ScheduleDoublesInput>): ScheduleDoublesInput {
  return {
    players: [],
    courtCount: 0,
    history: [],
    discardedProposals: [],
    seed: 1,
    ...overrides,
  }
}

function isTeam(court: DoubleCourtProposal, a: string, b: string, team: 'teamA' | 'teamB'): boolean {
  const [x, y] = court[team]
  return (x === a && y === b) || (x === b && y === a)
}

function hasTeam(courts: DoubleCourtProposal[], a: string, b: string): boolean {
  return courts.some((court) => isTeam(court, a, b, 'teamA') || isTeam(court, a, b, 'teamB'))
}

describe('scheduleDoubles', () => {
  it('setzt keinen Spieler doppelt und keinen fehlenden ein', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `p${i + 1}`)
    const strengths = Object.fromEntries(ids.map((id, i) => [id, i + 1]))
    const result = scheduleDoubles(
      baseInput({ players: players(strengths), courtCount: 3, seed: 5 }),
    )

    const used = result.courts.flatMap((c) => [...c.teamA, ...c.teamB])
    expect(used).toHaveLength(12)
    expect(new Set(used)).toEqual(new Set(ids))
  })

  it('4 Spieler mit Rang 1 bis 4 ergeben Rang 1 und 4 gegen Rang 2 und 3', () => {
    // Stärke: Rang 1 von 4 hat Stärke 4, Rang 4 hat Stärke 1 (SPEC.md).
    const strengths = { rang1: 4, rang2: 3, rang3: 2, rang4: 1 }
    const result = scheduleDoubles(baseInput({ players: players(strengths), courtCount: 1, seed: 1 }))

    expect(result.maxStrengthDiff).toBe(0)
    expect(result.courts).toHaveLength(1)
    expect(hasTeam(result.courts, 'rang1', 'rang4')).toBe(true)
    expect(hasTeam(result.courts, 'rang2', 'rang3')).toBe(true)
  })

  it('ist bei gleichem Seed und gleicher Eingabe reproduzierbar', () => {
    const ids = Array.from({ length: 8 }, (_, i) => `p${i + 1}`)
    const strengths = Object.fromEntries(ids.map((id, i) => [id, i + 1]))
    const input = baseInput({ players: players(strengths), courtCount: 2, seed: 42 })

    const first = scheduleDoubles(input)
    const second = scheduleDoubles(input)

    expect(second).toEqual(first)
  })

  it('weicht bei einem Retry (neuer Seed + verworfener Vorschlag) erkennbar vom Vorschlag ab', () => {
    const ids = Array.from({ length: 8 }, (_, i) => `p${i + 1}`)
    const strengths = Object.fromEntries(ids.map((id, i) => [id, i + 1]))

    const first = scheduleDoubles(
      baseInput({ players: players(strengths), courtCount: 2, seed: 1 }),
    )
    const retry = scheduleDoubles(
      baseInput({
        players: players(strengths),
        courtCount: 2,
        seed: 2,
        discardedProposals: [first.courts],
      }),
    )

    expect(retry.courts).not.toEqual(first.courts)
    // Balance darf durch den Retry nicht schlechter werden als beim ersten Vorschlag.
    expect(retry.maxStrengthDiff).toBeLessThanOrEqual(first.maxStrengthDiff)
  })

  it('vermeidet eine Partner-Wiederholung aus der Historie, wenn eine gleichwertige Alternative existiert', () => {
    // Alle Spieler gleich stark: jede Teamaufteilung hat Differenz 0 — Kriterium 3 (Wechselnde
    // Partner) entscheidet also völlig frei, ohne durch Kriterium 2 (Balance) eingeschränkt zu sein.
    const ids = Array.from({ length: 8 }, (_, i) => `p${i + 1}`)
    const strengths = Object.fromEntries(ids.map((id) => [id, 5]))

    const history: Round[] = [
      {
        id: 'r1',
        courts: [{ fieldNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }],
        pausedPlayerIds: [],
      },
    ]

    const result = scheduleDoubles(
      baseInput({ players: players(strengths), courtCount: 2, history, seed: 7 }),
    )

    expect(result.maxStrengthDiff).toBe(0)
    expect(hasTeam(result.courts, 'p1', 'p2')).toBe(false)
    expect(hasTeam(result.courts, 'p3', 'p4')).toBe(false)
  })

  it('bleibt bei 40 Spielern auf 10 Feldern deutlich unter einer Sekunde (SPEC.md)', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `p${i + 1}`)
    const strengths = Object.fromEntries(ids.map((id, i) => [id, i + 1]))

    const start = performance.now()
    const result = scheduleDoubles(
      baseInput({ players: players(strengths), courtCount: 10, seed: 123 }),
    )
    const duration = performance.now() - start

    expect(result.courts).toHaveLength(10)
    expect(duration).toBeLessThan(1000)
  })
})
