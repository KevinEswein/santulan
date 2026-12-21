import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import OverviewView from '@/views/OverviewView.vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { freshPinia } from '@/test/setupPinia'

describe('OverviewView', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('hebt die gerade bestätigte Runde 2 Sekunden grün hervor und blendet dann zu Weiß zurück', async () => {
    vi.useFakeTimers()
    const members = useMembersStore()
    const ids = ['A', 'B', 'C', 'D'].map((name) => members.add(name).id)
    const trainingDay = useTrainingDayStore()
    trainingDay.startDay('2026-12-21', 1)
    for (const id of ids) trainingDay.addToStrengthOrder(id)
    const confirmRound = () =>
      trainingDay.confirmRound({
        courts: [{ fieldNumber: 1, teamA: [ids[0], ids[3]], teamB: [ids[1], ids[2]] }],
        pausedPlayerIds: [],
      })
    confirmRound()
    const wrapper = mount(OverviewView, { props: { flashRoundId: null } })
    const cards = () => wrapper.findAll('[data-testid="round-card"]')
    const rows = () => wrapper.findAll('[data-testid="round-rows"]')
    const fieldLabel = (card: number) => cards()[card].find('span')
    expect(cards()[0].classes()).toContain('bg-white')

    const second = confirmRound()
    await wrapper.setProps({ flashRoundId: second.id })
    // Nur die neue (oberste) Runde ist grün wie die Spieler-Kacheln, mit weißer bzw. hellgrüner
    // Schrift, unsichtbaren (grünen) Trennlinien und weißem Rahmen; ohne Übergang hinein.
    expect(cards()[0].classes()).toEqual(
      expect.arrayContaining(['bg-emerald-600', 'text-white', 'border-white']),
    )
    // Und fliegt dabei von links herein, die ältere Runde nicht.
    expect(cards()[0].classes()).toContain('animate-fly-in-left')
    expect(cards()[1].classes()).not.toContain('animate-fly-in-left')
    expect(cards()[0].classes()).not.toContain('transition-colors')
    expect(fieldLabel(0).classes()).toContain('text-emerald-100')
    expect(rows()[0].classes()).toContain('divide-emerald-600')
    expect(cards()[1].classes()).toEqual(expect.arrayContaining(['bg-white', 'border-slate-300']))
    expect(fieldLabel(1).classes()).toContain('text-slate-500')
    expect(rows()[1].classes()).toContain('divide-slate-100')

    await vi.advanceTimersByTimeAsync(1999)
    expect(cards()[0].classes()).toContain('bg-emerald-600')

    // Nach 2 Sekunden zurück zu Weiß; Kachel, Texte und Linien blenden 1 Sekunde lang über.
    await vi.advanceTimersByTimeAsync(1)
    expect(cards()[0].classes()).toEqual(
      expect.arrayContaining(['bg-white', 'transition-colors', '**:transition-colors']),
    )
    expect(cards()[0].classes()).not.toContain('text-white')
    expect(cards()[0].classes()).not.toContain('animate-fly-in-left')
    expect(cards()[0].classes()).toContain('border-slate-500')
    expect(fieldLabel(0).classes()).toContain('text-slate-500')
    expect(rows()[0].classes()).toContain('divide-slate-100')

    // Danach keine Übergänge mehr (sonst bräuchte z. B. das Hover-Grau der Namen eine Sekunde).
    await vi.advanceTimersByTimeAsync(1000)
    expect(cards()[0].classes()).not.toContain('transition-colors')
    expect(cards()[0].classes()).not.toContain('**:transition-colors')
  })

  it('macht die letzte Runde erst nach Bestätigung im Dialog rückgängig', async () => {
    const members = useMembersStore()
    const ids = ['A', 'B', 'C', 'D'].map((name) => members.add(name).id)
    const trainingDay = useTrainingDayStore()
    trainingDay.startDay('2026-11-19', 1)
    for (const id of ids) trainingDay.addToStrengthOrder(id)
    const confirmRound = () =>
      trainingDay.confirmRound({
        courts: [{ fieldNumber: 1, teamA: [ids[0], ids[3]], teamB: [ids[1], ids[2]] }],
        pausedPlayerIds: [],
      })
    confirmRound()
    confirmRound()

    const wrapper = mount(OverviewView)

    // Neueste Runde steht oben und ist hervorgehoben.
    const summaries = () => wrapper.findAll('[data-testid="round-summary"]')
    expect(summaries().map((s) => s.find('h3').text())).toEqual(['Runde 2', 'Runde 1'])
    expect(summaries()[0].find('div').classes()).toContain('border-2')
    expect(summaries()[1].find('div').classes()).not.toContain('border-2')

    const dialog = () => wrapper.find('[data-testid="confirm-dialog"]')
    const undoButton = () =>
      wrapper.findAll('button').find((b) => b.text() === 'Letzte Runde rückgängig')!

    // Abbrechen: beide Runden bleiben.
    await undoButton().trigger('click')
    expect(dialog().text()).toContain('Letzte Runde wirklich rückgängig machen?')
    await dialog().findAll('button').find((b) => b.text() === 'Abbrechen')!.trigger('click')
    expect(dialog().exists()).toBe(false)
    expect(trainingDay.current?.rounds).toHaveLength(2)

    // Ja: genau eine Runde wird entfernt.
    await undoButton().trigger('click')
    await dialog().findAll('button').find((b) => b.text() === 'Ja')!.trigger('click')
    await nextTick()
    expect(dialog().exists()).toBe(false)
    expect(trainingDay.current?.rounds).toHaveLength(1)
  })
})
