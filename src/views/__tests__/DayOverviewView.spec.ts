import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import DayOverviewView from '@/views/DayOverviewView.vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { freshPinia } from '@/test/setupPinia'

describe('DayOverviewView', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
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

    const wrapper = mount(DayOverviewView)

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
