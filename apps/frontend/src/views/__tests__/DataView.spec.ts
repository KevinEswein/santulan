import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

import DataView from '@/views/DataView.vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { freshPinia } from '@/test/setupPinia'
import type { AppData } from '@santulan/shared-types'

async function importFile(wrapper: ReturnType<typeof mount>, content: string) {
  const input = wrapper.find('input[type="file"]')
  const file = new File([content], 'backup.json', { type: 'application/json' })
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
}

const validData: AppData = {
  members: [
    { id: 'a', name: 'Anna', archived: false },
    { id: 'b', name: 'Ben', archived: false },
  ],
  currentTrainingDay: {
    id: 'd1',
    date: '2026-11-19',
    fieldCount: 1,
    status: 'running',
    strengthOrder: ['a', 'b'],
    rounds: [
      {
        id: 'r1',
        courts: [],
        singles: { fieldNumber: 1, playerA: 'a', playerB: 'b' },
        pausedPlayerIds: [],
      },
    ],
  },
  finishedTrainingDays: [],
}

// Übersprungen, bis Phase D den Import über /api/import wieder anbindet (siehe CLAUDE.md).
// Derzeit ist der Import in DataView.vue deaktiviert; beim Reaktivieren die Stores per
// vi.mock('@/api/members', () => import('@/test/fakeMembersApi')) usw. mocken, statt das
// echte Backend anzusprechen.
describe.skip('DataView Import', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
    vi.restoreAllMocks()
  })

  it('ersetzt nach Bestätigung alle Daten durch den Inhalt der Datei', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const members = useMembersStore()
    await members.add('Alt')
    const wrapper = mount(DataView)

    await importFile(wrapper, JSON.stringify(validData))

    const trainingDay = useTrainingDayStore()
    await vi.waitFor(() => expect(members.members.map((m) => m.name)).toEqual(['Anna', 'Ben']))
    expect(trainingDay.current?.rounds).toHaveLength(1)
  })

  it('lässt die Daten unverändert, wenn der Nutzer abbricht', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const members = useMembersStore()
    await members.add('Alt')
    const wrapper = mount(DataView)

    await importFile(wrapper, JSON.stringify(validData))

    await vi.waitFor(() => expect(confirm).toHaveBeenCalled())
    expect(members.members.map((m) => m.name)).toEqual(['Alt'])
  })

  it('lehnt Dateien mit unbekannten Spieler-Verweisen ab, ohne nachzufragen', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const wrapper = mount(DataView)
    const broken = { ...validData, members: [validData.members[0]] }

    await importFile(wrapper, JSON.stringify(broken))

    await vi.waitFor(() => expect(wrapper.text()).toContain('Mitgliederliste fehlen'))
    expect(confirm).not.toHaveBeenCalled()
    expect(useMembersStore().members).toHaveLength(0)
  })

  it('lehnt ungültiges JSON ab', async () => {
    const wrapper = mount(DataView)
    await importFile(wrapper, '{ kein json')
    await vi.waitFor(() => expect(wrapper.text()).toContain('kein gültiges JSON'))
  })
})
