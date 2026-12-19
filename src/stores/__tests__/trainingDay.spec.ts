import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useTrainingDayStore } from '@/stores/trainingDay'
import type { Round } from '@/types'
import { freshPinia } from '@/test/setupPinia'

const sampleRound: Omit<Round, 'id'> = {
  courts: [{ fieldNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }],
  pausedPlayerIds: [],
}

describe('trainingDay store', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
  })

  it('startet einen Trainingstag mit leerer Historie', () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 3)
    expect(store.current?.status).toBe('running')
    expect(store.current?.rounds).toHaveLength(0)
  })

  it('verweigert einen neuen Trainingstag, solange einer läuft', () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 3)
    expect(() => store.startDay('2026-11-20', 3)).toThrowError()
  })

  it('erlaubt einen neuen Trainingstag, nachdem der alte explizit beendet wurde', () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 3)
    store.finishDay()
    store.startDay('2026-11-20', 3)
    expect(store.current?.date).toBe('2026-11-20')
    expect(store.finished).toHaveLength(1)
    expect(store.finished[0].status).toBe('finished')
  })

  it('hängt Spieler an die Stärken-Reihenfolge an, entfernt und sortiert sie um', () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 2)
    store.addToStrengthOrder('p1')
    store.addToStrengthOrder('p2')
    store.addToStrengthOrder('p3')
    store.addToStrengthOrder('p1') // bereits enthalten -> ignoriert
    expect(store.current?.strengthOrder).toEqual(['p1', 'p2', 'p3'])

    store.removeFromStrengthOrder('p2')
    expect(store.current?.strengthOrder).toEqual(['p1', 'p3'])

    store.reorderStrengthOrder(['p3', 'p1'])
    expect(store.current?.strengthOrder).toEqual(['p3', 'p1'])

    expect(() => store.reorderStrengthOrder(['p3', 'p4'])).toThrowError()
  })

  it('nur bestätigte Runden landen in der Historie', () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 1)
    expect(store.current?.rounds).toHaveLength(0)

    store.confirmRound(sampleRound)
    expect(store.current?.rounds).toHaveLength(1)
    expect(store.current?.rounds[0].courts).toEqual(sampleRound.courts)
  })

  it('macht nur die zuletzt bestätigte Runde rückgängig', () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 1)
    store.confirmRound(sampleRound)
    store.confirmRound(sampleRound)
    expect(store.current?.rounds).toHaveLength(2)

    store.undoLastRound()
    expect(store.current?.rounds).toHaveLength(1)
  })

  it('der laufende Trainingstag inkl. Historie übersteht ein Neuladen der Seite', async () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 3)
    store.addToStrengthOrder('p1')
    store.confirmRound(sampleRound)
    await nextTick()

    freshPinia()
    const reloaded = useTrainingDayStore()
    expect(reloaded.current?.status).toBe('running')
    expect(reloaded.current?.strengthOrder).toEqual(['p1'])
    expect(reloaded.current?.rounds).toHaveLength(1)
  })

  it('speichert eine Runde mit Doppel, Einzel und Pause unverändert über ein Neuladen hinweg', async () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 2)
    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']) {
      store.addToStrengthOrder(id)
    }

    const round: Omit<Round, 'id'> = {
      courts: [{ fieldNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }],
      singles: { fieldNumber: 2, playerA: 'p5', playerB: 'p6' },
      pausedPlayerIds: ['p7'],
    }
    store.confirmRound(round)
    const beforeReload = JSON.parse(JSON.stringify(store.current))
    await nextTick()

    freshPinia()
    const reloaded = useTrainingDayStore()
    expect(reloaded.current).toEqual(beforeReload)
    expect(reloaded.current?.rounds[0].singles).toEqual(round.singles)
    expect(reloaded.current?.rounds[0].pausedPlayerIds).toEqual(round.pausedPlayerIds)
  })

  it('abgeschlossene Trainingstage überstehen ein Neuladen der Seite', async () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 1)
    store.confirmRound(sampleRound)
    store.finishDay()
    await nextTick()

    freshPinia()
    const reloaded = useTrainingDayStore()
    expect(reloaded.current).toBeNull()
    expect(reloaded.finished).toHaveLength(1)
    expect(reloaded.finished[0].rounds).toHaveLength(1)
  })

  it('merkt sich doofe Felder und verwirft beim Verkleinern die, die es nicht mehr gibt', () => {
    const store = useTrainingDayStore()
    store.startDay('2026-11-19', 4, [4, 2, 2, 7])
    expect(store.current?.annoyingFields).toEqual([2, 4])

    store.toggleAnnoyingField(1)
    store.toggleAnnoyingField(2)
    expect(store.current?.annoyingFields).toEqual([1, 4])

    store.setFieldCount(3)
    expect(store.current?.annoyingFields).toEqual([1])
  })
})
