import { beforeEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'

import AttendanceList from '@/components/AttendanceList.vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'
import { freshPinia } from '@/test/setupPinia'

function buttonByText(wrapper: VueWrapper, text: string) {
  const button = wrapper.findAll('button').find((b) => b.text() === text)
  if (!button) throw new Error(`Button "${text}" nicht gefunden`)
  return button
}

async function openEditor(wrapper: VueWrapper, name: string) {
  await wrapper.find(`[aria-label="${name} bearbeiten"]`).trigger('click')
  return wrapper.find('[data-testid="member-edit-dialog"]')
}

describe('AttendanceList: Bearbeiten-Modus', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
  })

  function setup() {
    const members = useMembersStore()
    const [anna, bert, carl] = ['Anna', 'Bert', 'Carl'].map((name) => members.add(name))
    const trainingDay = useTrainingDayStore()
    trainingDay.startDay('2026-11-19', 1)
    trainingDay.addToStrengthOrder(anna.id)
    trainingDay.addToStrengthOrder(bert.id)
    const wrapper = mount(AttendanceList)
    return { members, trainingDay, wrapper, anna, bert, carl }
  }

  it('benennt einen anwesenden Spieler um', async () => {
    const { members, wrapper, anna } = setup()
    await buttonByText(wrapper, 'Bearbeiten').trigger('click')

    const dialog = await openEditor(wrapper, 'Anna')
    await dialog.find('input').setValue('Anne')
    await dialog.find('form').trigger('submit')

    expect(members.byId(anna.id)?.name).toBe('Anne')
    expect(wrapper.find('[data-testid="member-edit-dialog"]').exists()).toBe(false)
  })

  it('löscht einen Spieler, der noch nie gespielt hat, nach Rückfrage endgültig', async () => {
    const { members, wrapper, carl } = setup()
    await buttonByText(wrapper, 'Bearbeiten').trigger('click')

    const dialog = await openEditor(wrapper, 'Carl')
    await buttonByText(wrapper, 'Spieler entfernen').trigger('click')
    expect(dialog.text()).toContain('„Carl“ wirklich entfernen?')
    await buttonByText(wrapper, 'Entfernen').trigger('click')

    expect(members.byId(carl.id)).toBeUndefined()
  })

  it('nimmt einen anwesenden Spieler auch aus Anwesenheit und Pause-/Einzel-Auswahl', async () => {
    const { members, trainingDay, wrapper, bert } = setup()
    const roundDraft = useRoundDraftStore()
    roundDraft.toggleSingles(bert.id)
    await buttonByText(wrapper, 'Bearbeiten').trigger('click')

    await openEditor(wrapper, 'Bert')
    await buttonByText(wrapper, 'Spieler entfernen').trigger('click')
    await buttonByText(wrapper, 'Entfernen').trigger('click')

    expect(trainingDay.current?.strengthOrder).not.toContain(bert.id)
    expect(roundDraft.singlesIds).not.toContain(bert.id)
    expect(members.byId(bert.id)).toBeUndefined()
  })

  it('behält einen Spieler mit gespielten Runden unsichtbar in den Daten', async () => {
    const { members, trainingDay, wrapper, anna, bert } = setup()
    trainingDay.confirmRound({
      courts: [],
      singles: { fieldNumber: 1, playerA: anna.id, playerB: bert.id },
      pausedPlayerIds: [],
    })
    await nextTick()
    await buttonByText(wrapper, 'Bearbeiten').trigger('click')

    await openEditor(wrapper, 'Anna')
    await buttonByText(wrapper, 'Spieler entfernen').trigger('click')
    await buttonByText(wrapper, 'Entfernen').trigger('click')

    expect(members.byId(anna.id)?.archived).toBe(true)
    expect(members.active.map((m) => m.name)).toEqual(['Bert', 'Carl'])
    expect(wrapper.text()).not.toContain('Anna')
  })

  it('tippt im Bearbeiten-Modus niemanden als anwesend an', async () => {
    const { trainingDay, wrapper, carl } = setup()
    await buttonByText(wrapper, 'Bearbeiten').trigger('click')
    await openEditor(wrapper, 'Carl')
    await buttonByText(wrapper, 'Abbrechen').trigger('click')

    expect(trainingDay.current?.strengthOrder).not.toContain(carl.id)
  })

  it('sperrt das Entfernen anwesender Spieler während einer offenen Einteilung', async () => {
    const { wrapper, anna, bert } = setup()
    const roundDraft = useRoundDraftStore()
    // 2 Anwesende auf 1 Feld: ein Einzel.
    roundDraft.toggleSingles(anna.id)
    roundDraft.toggleSingles(bert.id)
    roundDraft.startProposal()
    await nextTick()
    await buttonByText(wrapper, 'Bearbeiten').trigger('click')

    const dialog = await openEditor(wrapper, 'Bert')
    expect(dialog.text()).toContain('während einer offenen Einteilung nicht möglich')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Spieler entfernen')).toBe(false)
  })
})
