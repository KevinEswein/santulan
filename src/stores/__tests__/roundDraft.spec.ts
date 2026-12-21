import { beforeEach, describe, expect, it } from 'vitest'

import { useRoundDraftStore } from '@/stores/roundDraft'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { freshPinia } from '@/test/setupPinia'

function setupDayWith(ids: string[], fieldCount: number) {
  const trainingDay = useTrainingDayStore()
  trainingDay.startDay('2026-11-19', fieldCount)
  for (const id of ids) {
    trainingDay.addToStrengthOrder(id)
  }
  return trainingDay
}

describe('roundDraft store', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
  })

  it('berechnet die Pause-/Einzel-Aufteilung aus dem laufenden Trainingstag', () => {
    setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()
    expect(draft.attendanceSplit).toEqual({
      ok: true,
      pauseCount: 1,
      singlesCount: 1,
      doublesCourtCount: 2,
    })
  })

  it('setzt die Pause-/Einzel-Auswahl zurück, sobald sie nach einer Anwesenheitsänderung nicht mehr passt', () => {
    const trainingDay = setupDayWith(['p1', 'p2', 'p3', 'p4', 'p5'], 2)
    const draft = useRoundDraftStore()

    // 5 Anwesende: 1 Pause. Ein weiterer Spieler (6): keine Pause mehr, dafür 1 Einzel.
    draft.togglePaused('p5')
    trainingDay.addToStrengthOrder('p6')
    draft.fitSelectionToSplit()
    expect(draft.pausedIds).toEqual([])

    // 6 -> 7: Einzel bleibt nötig, die Auswahl bleibt stehen.
    draft.toggleSingles('p1')
    draft.toggleSingles('p2')
    trainingDay.addToStrengthOrder('p7')
    draft.fitSelectionToSplit()
    expect(draft.singlesIds).toEqual(['p1', 'p2'])

    // 7 -> 8: weder Pause noch Einzel nötig, beides wird geleert.
    draft.togglePaused('p7')
    trainingDay.addToStrengthOrder('p8')
    draft.fitSelectionToSplit()
    expect(draft.pausedIds).toEqual([])
    expect(draft.singlesIds).toEqual([])

    // 9 -> 10 bei 2 Feldern: Pausen 1 -> 2, die eine gewählte Pause bleibt.
    trainingDay.addToStrengthOrder('p9')
    draft.togglePaused('p9')
    trainingDay.addToStrengthOrder('p10')
    draft.fitSelectionToSplit()
    expect(draft.pausedIds).toEqual(['p9'])

    // Mehr Felder: 10 Anwesende auf 3 Feldern brauchen keine Pause mehr.
    trainingDay.setFieldCount(3)
    draft.fitSelectionToSplit()
    expect(draft.pausedIds).toEqual([])
  })

  it('lässt Pause-/Einzel-Auswahl nicht über die berechnete Anzahl hinauswachsen und schließt sich gegenseitig aus', () => {
    setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()

    draft.togglePaused('p1')
    expect(draft.pausedIds).toEqual(['p1'])
    draft.togglePaused('p2') // pauseCount ist 1 -> wird ignoriert
    expect(draft.pausedIds).toEqual(['p1'])

    draft.toggleSingles('p1') // p1 wandert von Pause zu Einzel
    expect(draft.pausedIds).toEqual([])
    expect(draft.singlesIds).toEqual(['p1'])

    draft.toggleSingles('p2')
    expect(draft.singlesIds).toEqual(['p1', 'p2'])
    expect(draft.canStartProposal).toBe(false) // Pause fehlt noch

    draft.togglePaused('p3')
    expect(draft.canStartProposal).toBe(true)
  })

  it('erzeugt einen Doppel-Vorschlag ohne doppelte oder fehlende Spieler', () => {
    setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()
    draft.togglePaused('p1')
    draft.toggleSingles('p2')
    draft.toggleSingles('p3')

    draft.startProposal()

    expect(draft.doublesCourts).toHaveLength(2)
    const used = draft.doublesCourts!.flatMap((c) => [...c.teamA, ...c.teamB])
    expect(new Set(used)).toEqual(
      new Set(['p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11']),
    )
  })

  it('liefert bei Retry einen anderen Vorschlag und sammelt verworfene Vorschläge', () => {
    setupDayWith(
      Array.from({ length: 8 }, (_, i) => `p${i + 1}`),
      2,
    )
    const draft = useRoundDraftStore()
    draft.startProposal()
    const first = draft.doublesCourts
    expect(draft.discardedProposals).toHaveLength(0)

    draft.retry()
    expect(draft.doublesCourts).not.toEqual(first)
    expect(draft.discardedProposals).toEqual([first])
  })

  it('tauscht zwei Spieler über Doppel, Einzel und Pause hinweg', () => {
    setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()
    draft.togglePaused('p1')
    draft.toggleSingles('p2')
    draft.toggleSingles('p3')
    draft.startProposal()

    const doublesPlayer = draft.doublesCourts![0].teamA[0]

    // Pause (p1) gegen einen Doppel-Spieler tauschen.
    draft.swap('p1', doublesPlayer)
    expect(draft.pausedIds).toEqual([doublesPlayer])
    expect(draft.doublesCourts![0].teamA[0]).toBe('p1')

    // Einzel (p2) gegen Pause (jetzt doublesPlayer) tauschen.
    draft.swap('p2', doublesPlayer)
    expect(draft.singlesIds).toContain(doublesPlayer)
    expect(draft.pausedIds).toEqual(['p2'])
  })

  it('verweigert Tauschen, bevor ein Vorschlag existiert', () => {
    setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()
    draft.togglePaused('p1')
    expect(() => draft.swap('p1', 'p2')).toThrowError()
  })

  it('bestätigt die Runde im trainingDay-Store und setzt den Entwurf zurück', () => {
    setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()
    const trainingDay = useTrainingDayStore()
    draft.togglePaused('p1')
    draft.toggleSingles('p2')
    draft.toggleSingles('p3')
    draft.startProposal()

    draft.confirm()

    expect(trainingDay.current?.rounds).toHaveLength(1)
    const round = trainingDay.current!.rounds[0]
    expect(round.pausedPlayerIds).toEqual(['p1'])
    expect(round.singles).toEqual({ fieldNumber: 3, playerA: 'p2', playerB: 'p3' })
    expect(round.courts).toHaveLength(2)

    expect(draft.doublesCourts).toBeNull()
    expect(draft.pausedIds).toEqual([])
    expect(draft.singlesIds).toEqual([])
  })

  it('zählt bisherige Pause-/Einzel-Häufigkeit nur aus bestätigten Runden', () => {
    setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()
    draft.togglePaused('p1')
    draft.toggleSingles('p2')
    draft.toggleSingles('p3')
    draft.startProposal()
    draft.confirm()

    expect(draft.pauseCountByPlayer('p1')).toBe(1)
    expect(draft.pauseCountByPlayer('p4')).toBe(0)
    expect(draft.singlesCountByPlayer('p2')).toBe(1)
    expect(draft.singlesCountByPlayer('p3')).toBe(1)
    expect(draft.singlesCountByPlayer('p4')).toBe(0)
  })

  it('übernimmt Feldnummern und doofe Felder aus dem Vorschlag in die bestätigte Runde', () => {
    // 6 Spieler auf 2 Feldern: 1 Doppel + 1 Einzel. Feld 1 ist doof, niemand war schon dort:
    // bei Gleichstand bekommt das Einzel das doofe Feld.
    const trainingDay = setupDayWith(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], 2)
    trainingDay.toggleAnnoyingField(1)
    const draft = useRoundDraftStore()
    draft.toggleSingles('p5')
    draft.toggleSingles('p6')
    draft.startProposal()
    expect(draft.courtFieldNumbers).toEqual([2])
    expect(draft.singlesFieldNumber).toBe(1)

    draft.confirm()
    const round = trainingDay.current!.rounds[0]
    expect(round.courts[0].fieldNumber).toBe(2)
    expect(round.singles?.fieldNumber).toBe(1)
    expect(round.annoyingFields).toEqual([1])
    expect(draft.annoyingCountByPlayer('p5')).toBe(1)
    expect(draft.annoyingCountByPlayer('p1')).toBe(0)
  })

  it('bricht die Einteilung ab und behält die Pause-/Einzel-Auswahl', () => {
    const trainingDay = setupDayWith(
      Array.from({ length: 11 }, (_, i) => `p${i + 1}`),
      3,
    )
    const draft = useRoundDraftStore()
    draft.togglePaused('p1')
    draft.toggleSingles('p2')
    draft.toggleSingles('p3')
    draft.startProposal()
    draft.retry()
    expect(draft.doublesCourts).not.toBeNull()

    draft.cancelProposal()
    expect(draft.doublesCourts).toBeNull()
    expect(draft.discardedProposals).toEqual([])
    expect(draft.pausedIds).toEqual(['p1'])
    expect(draft.singlesIds).toEqual(['p2', 'p3'])
    expect(trainingDay.current?.rounds).toHaveLength(0)

    // Ein Nachzügler kommt dazu: 12 Spieler -> keine Pause, kein Einzel mehr nötig. Die Auswahl
    // lässt sich wieder ändern.
    trainingDay.addToStrengthOrder('p12')
    draft.togglePaused('p1')
    draft.toggleSingles('p2')
    draft.toggleSingles('p3')
    expect(draft.canStartProposal).toBe(true)
  })
})
