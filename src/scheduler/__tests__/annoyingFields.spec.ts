import { describe, expect, it } from 'vitest'
import { assignFields, buildAnnoyingFieldCounts } from '@/scheduler/annoyingFields'
import { scheduleDoubles } from '@/scheduler/scheduleDoubles'
import type { DoubleCourtProposal, DoublesPlayer, ScheduleDoublesInput } from '@/scheduler/types'
import type { Round } from '@/types'

function players(strengths: Record<string, number>): DoublesPlayer[] {
  return Object.entries(strengths).map(([id, strength]) => ({ id, strength }))
}

function baseInput(overrides: Partial<ScheduleDoublesInput>): ScheduleDoublesInput {
  return { players: [], courtCount: 0, history: [], discardedProposals: [], seed: 1, ...overrides }
}

function court(a: string, b: string, c: string, d: string): DoubleCourtProposal {
  return { teamA: [a, b], teamB: [c, d] }
}

function playersOf(c: DoubleCourtProposal): string[] {
  return [...c.teamA, ...c.teamB].sort()
}

// 8 Spieler, Rang 1 (p1) bis Rang 8 (p8): Stärke 8 bis 1.
const EIGHT = { p1: 8, p2: 7, p3: 6, p4: 5, p5: 4, p6: 3, p7: 2, p8: 1 }

describe('Doofes Feld: Feldvergabe (assignFields)', () => {
  it('ohne doofes Feld: Doppel der Reihe nach, Einzel aufs nächste Feld (wie bisher)', () => {
    const result = assignFields(
      [court('a', 'b', 'c', 'd'), court('e', 'f', 'g', 'h')],
      ['i', 'j'],
      3,
      [],
      new Map(),
    )
    expect(result).toEqual({ courtFieldNumbers: [1, 2], singlesFieldNumber: 3, cost: 0 })
  })

  it('lässt das doofe Feld leer, wenn die normalen Felder reichen', () => {
    const result = assignFields(
      [court('a', 'b', 'c', 'd'), court('e', 'f', 'g', 'h')],
      undefined,
      3,
      [2],
      new Map(),
    )
    expect(result.courtFieldNumbers).toEqual([1, 3])
    expect(result.cost).toBe(0)
  })

  it('setzt bei Gleichstand das Einzel aufs doofe Feld', () => {
    const result = assignFields([court('a', 'b', 'c', 'd')], ['e', 'f'], 2, [1], new Map())
    expect(result.singlesFieldNumber).toBe(1)
    expect(result.courtFieldNumbers).toEqual([2])
  })

  it('gibt das doofe Feld der Gruppe, deren Spieler dort am seltensten waren', () => {
    const counts = new Map([
      ['a', 1],
      ['b', 1],
    ])
    // Einzel (a, b) war schon dort, das Doppel noch nie: diesmal kommt das Doppel dran.
    const result = assignFields([court('c', 'd', 'e', 'f')], ['a', 'b'], 2, [2], counts)
    expect(result.courtFieldNumbers).toEqual([2])
    expect(result.singlesFieldNumber).toBe(1)
    expect(result.cost).toBe(0)
  })

  it('ignoriert doofe Felder jenseits der Felderzahl', () => {
    const result = assignFields([court('a', 'b', 'c', 'd')], undefined, 1, [3], new Map())
    expect(result.courtFieldNumbers).toEqual([1])
  })
})

describe('Doofes Feld: Zählung aus der Historie', () => {
  it('zählt Doppel und Einzel auf den in der jeweiligen Runde doofen Feldern', () => {
    const history: Round[] = [
      {
        id: 'r1',
        courts: [
          { fieldNumber: 1, teamA: ['a', 'b'], teamB: ['c', 'd'] },
          { fieldNumber: 2, teamA: ['e', 'f'], teamB: ['g', 'h'] },
        ],
        singles: { fieldNumber: 3, playerA: 'i', playerB: 'j' },
        pausedPlayerIds: [],
        annoyingFields: [2, 3],
      },
      {
        // Feld 2 war in dieser Runde nicht doof: zählt nicht.
        id: 'r2',
        courts: [{ fieldNumber: 2, teamA: ['e', 'a'], teamB: ['b', 'c'] }],
        pausedPlayerIds: [],
        annoyingFields: [],
      },
      {
        // Alte Runde ohne die Angabe: zählt nicht.
        id: 'r3',
        courts: [{ fieldNumber: 1, teamA: ['e', 'a'], teamB: ['b', 'c'] }],
        pausedPlayerIds: [],
      },
    ]
    const counts = buildAnnoyingFieldCounts(history)
    expect(Object.fromEntries(counts)).toEqual({ e: 1, f: 1, g: 1, h: 1, i: 1, j: 1 })
  })
})

describe('Doofes Feld: Einteilung (scheduleDoubles)', () => {
  it('ohne doofes Feld bleibt die Einteilung exakt wie bisher', () => {
    const before = scheduleDoubles(baseInput({ players: players(EIGHT), courtCount: 2, seed: 9 }))
    const withUnusedAnnoying = scheduleDoubles(
      baseInput({ players: players(EIGHT), courtCount: 2, seed: 9, fieldCount: 3, annoyingFields: [2] }),
    )
    expect(withUnusedAnnoying.courts).toEqual(before.courts)
    expect(before.courtFieldNumbers).toEqual([1, 2])
    // Drittes Feld frei: das doofe Feld 2 bleibt leer.
    expect(withUnusedAnnoying.courtFieldNumbers).toEqual([1, 3])
  })

  it('hat Vorrang vor der Balance und beeinflusst die Gruppenbildung', () => {
    // p4, p6, p7, p8 standen schon auf dem doofen Feld 2. Damit dort niemand ein zweites Mal
    // spielt, müssen p1, p2, p3, p5 zusammen aufs doofe Feld — auch wenn das die Balance
    // verschlechtert (ohne die Regel wäre Differenz 0 möglich, so nur 1).
    const history: Round[] = [
      {
        id: 'r1',
        courts: [
          { fieldNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p5'] },
          { fieldNumber: 2, teamA: ['p4', 'p6'], teamB: ['p7', 'p8'] },
        ],
        pausedPlayerIds: [],
        annoyingFields: [2],
      },
    ]
    const withoutRule = scheduleDoubles(
      baseInput({ players: players(EIGHT), courtCount: 2, history, seed: 3 }),
    )
    expect(withoutRule.maxStrengthDiff).toBe(0)

    const result = scheduleDoubles(
      baseInput({
        players: players(EIGHT),
        courtCount: 2,
        history,
        seed: 3,
        fieldCount: 2,
        annoyingFields: [2],
      }),
    )
    expect(result.annoyingFieldCost).toBe(0)
    const onAnnoying = result.courts[result.courtFieldNumbers.indexOf(2)]
    expect(playersOf(onAnnoying)).toEqual(['p1', 'p2', 'p3', 'p5'])
    expect(result.maxStrengthDiff).toBe(1)
  })

  it('bleibt mit doofem Feld bei 40 Spielern auf 10 Feldern deutlich unter einer Sekunde', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `p${i + 1}`)
    const strengths = Object.fromEntries(ids.map((id, i) => [id, i + 1]))
    // Erste 4 Doppel (16 Spieler) standen schon auf doofen Feldern.
    const history: Round[] = [
      {
        id: 'r1',
        courts: Array.from({ length: 10 }, (_, i) => ({
          fieldNumber: i + 1,
          teamA: [ids[i * 4], ids[i * 4 + 1]] as [string, string],
          teamB: [ids[i * 4 + 2], ids[i * 4 + 3]] as [string, string],
        })),
        pausedPlayerIds: [],
        annoyingFields: [1, 2, 3, 4],
      },
    ]

    const start = performance.now()
    const result = scheduleDoubles(
      baseInput({
        players: players(strengths),
        courtCount: 10,
        history,
        seed: 123,
        fieldCount: 10,
        annoyingFields: [1, 2, 3, 4],
      }),
    )
    const duration = performance.now() - start

    expect(result.annoyingFieldCost).toBe(0)
    expect(duration).toBeLessThan(1000)
  })
})
