import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import TrainingDayView from '@/views/TrainingDayView.vue'
import { useMembersStore } from '@/stores/members'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { useRoundDraftStore } from '@/stores/roundDraft'
import { freshPinia } from '@/test/setupPinia'

function seedElevenMembers(): string[] {
  const members = useMembersStore()
  return Array.from({ length: 11 }, (_, i) => members.add(`Spieler ${i + 1}`).id)
}

describe('TrainingDayView (Integration)', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
  })

  it('durchläuft den kompletten Ablauf: Tag starten, Reihenfolge, Pause/Einzel, Vorschlag, Retry, Tausch, Bestätigen', async () => {
    const ids = seedElevenMembers()
    const wrapper = mount(TrainingDayView)
    const trainingDay = useTrainingDayStore()
    const roundDraft = useRoundDraftStore()

    // Trainingstag mit 3 Feldern starten (erst danach ist die Mitglieder-Ansicht aktiv).
    await wrapper.find('input[type="date"]').setValue('2026-11-19')
    const fieldCountInput = wrapper
      .findAll('input[type="number"]')
      .find((i) => i.element.closest('form'))!
    await fieldCountInput.setValue(3)
    await wrapper.find('form').trigger('submit')
    expect(trainingDay.current).not.toBeNull()
    await nextTick()

    // Schritt 1-2: eine einzige Liste. Alle 11 Mitglieder stehen zunächst als nicht anwesend
    // darunter; jedes Antippen hängt den Spieler an die (grün markierte) Stärken-Reihenfolge an.
    const absentButtons = () => wrapper.find('[data-testid="absent-members"]').findAll('button')
    const strengthRows = () =>
      wrapper.find('[data-testid="strength-order"]').findAll('.bg-emerald-600')
    expect(absentButtons()).toHaveLength(11)
    expect(strengthRows()).toHaveLength(0)
    for (let i = 0; i < 11; i++) {
      // Immer den obersten verbliebenen antippen -> Reihenfolge entspricht der Anlege-Reihenfolge.
      await absentButtons()[0].trigger('click')
    }
    expect(trainingDay.current?.strengthOrder).toEqual(ids)
    await nextTick()
    // Jeder Spieler steht genau einmal auf dem Bildschirm (keine zweite Liste mehr).
    expect(wrapper.find('[data-testid="absent-members"]').exists()).toBe(false)
    expect(strengthRows()).toHaveLength(11)
    expect(strengthRows()[10].text()).toContain('11.')
    expect(strengthRows()[10].text()).toContain('Spieler 11')

    // Entfernen über ✕ schiebt den Spieler zurück unter die Liste, erneutes Antippen hängt ihn
    // wieder hinten an.
    await strengthRows()[10].find('button').trigger('click')
    expect(trainingDay.current?.strengthOrder).toEqual(ids.slice(0, 10))
    expect(absentButtons()).toHaveLength(1)
    await absentButtons()[0].trigger('click')
    expect(trainingDay.current?.strengthOrder).toEqual(ids)

    expect(wrapper.text()).toContain('Einzel & Pause')
    // SPEC.md-Beispiel: 11 Spieler auf 3 Feldern -> 2 Doppel, 1 Einzel, 1 Pause.
    expect(wrapper.text()).toContain('2 Doppel')
    expect(wrapper.text()).toContain('1 Einzel')
    expect(wrapper.text()).toContain('1 Pause')

    // Schritt 5: 1 Pause + 2 Einzel auswählen (direkt über den roundDraft-Store).
    roundDraft.togglePaused(ids[0])
    roundDraft.toggleSingles(ids[1])
    roundDraft.toggleSingles(ids[2])
    await nextTick()

    const startButton = wrapper.findAll('button').find((b) => b.text() === 'Einteilung starten')!
    expect(startButton.attributes('disabled')).toBeUndefined()

    // Schritt 6: Einteilung starten.
    await startButton.trigger('click')
    await nextTick()
    // Exakter Überschriften-Vergleich: "Einteilung" steckt auch im Button "Einteilung starten".
    const proposalSection = wrapper
      .findAll('section')
      .find((s) => s.find('h2').exists() && s.find('h2').text() === 'Einteilung')!
    expect(proposalSection).toBeDefined()
    expect(roundDraft.doublesCourts).toHaveLength(2)

    // Kein Spieler doppelt und keiner fehlt im Vorschlag + Pause/Einzel.
    const used = [
      ...roundDraft.doublesCourts!.flatMap((c) => [...c.teamA, ...c.teamB]),
      ...roundDraft.singlesIds,
      ...roundDraft.pausedIds,
    ]
    expect(new Set(used)).toEqual(new Set(ids))
    expect(used).toHaveLength(11)

    // Schritt 7: "Neue Einteilung" (Retry) liefert einen anderen Vorschlag.
    const beforeRetry = JSON.stringify(roundDraft.doublesCourts)
    const retryButton = wrapper.findAll('button').find((b) => b.text() === 'Neue Einteilung')!
    await retryButton.trigger('click')
    await nextTick()
    expect(JSON.stringify(roundDraft.doublesCourts)).not.toBe(beforeRetry)
    expect(roundDraft.discardedProposals).toHaveLength(1)

    // Schritt 8: zwei Spieler antippen, um sie zu tauschen (Pause gegen Doppel-Spieler).
    // Wichtig: nur innerhalb der "Einteilung"-Sektion suchen — derselbe Name steht z. B. auch in
    // der (gesperrten) Anwesenheitsliste darüber, exakter Text wegen "Spieler 1" vs. "Spieler 10/11".
    const pausedId = roundDraft.pausedIds[0]
    const doublesId = roundDraft.doublesCourts![0].teamA[0]
    const findButtonByPlayer = (id: string) => {
      const label = `Spieler ${ids.indexOf(id) + 1}`
      return proposalSection.findAll('button').find((b) => b.text().trim() === label)
    }

    await findButtonByPlayer(pausedId)!.trigger('click')
    await findButtonByPlayer(doublesId)!.trigger('click')
    await nextTick()
    expect(roundDraft.pausedIds).toEqual([doublesId])
    expect(roundDraft.doublesCourts![0].teamA[0]).toBe(pausedId)

    // Schritt 9: Runde bestätigen.
    const confirmButton = wrapper.findAll('button').find((b) => b.text() === 'Runde bestätigen')!
    await confirmButton.trigger('click')
    await nextTick()

    expect(trainingDay.current?.rounds).toHaveLength(1)
    expect(roundDraft.doublesCourts).toBeNull()
    // Schritt 10: zurück zu Schritt 5.
    expect(wrapper.text()).toContain('Einzel & Pause')
  })

  it('beendet den Trainingstag erst nach Bestätigung im Dialog', async () => {
    const trainingDay = useTrainingDayStore()
    trainingDay.startDay('2026-11-19', 3)
    const wrapper = mount(TrainingDayView)
    const dialog = () => wrapper.find('[data-testid="confirm-dialog"]')
    const endButton = () => wrapper.findAll('button').find((b) => b.text().includes('beenden'))!

    expect(dialog().exists()).toBe(false)

    // Abbrechen: Dialog verschwindet, Tag läuft weiter.
    await endButton().trigger('click')
    expect(dialog().text()).toContain('Trainingstag wirklich beenden?')
    await dialog().findAll('button').find((b) => b.text() === 'Abbrechen')!.trigger('click')
    expect(dialog().exists()).toBe(false)
    expect(trainingDay.current).not.toBeNull()

    // Escape bricht ebenfalls ab.
    await endButton().trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(dialog().exists()).toBe(false)
    expect(trainingDay.current).not.toBeNull()

    // Ja: Tag wird beendet.
    await endButton().trigger('click')
    await dialog().findAll('button').find((b) => b.text() === 'Ja')!.trigger('click')
    expect(trainingDay.current).toBeNull()
    expect(trainingDay.finished).toHaveLength(1)
  })

  it('startet den Trainingstag mit dem gewählten doofen Feld und lässt es in der Kopfzeile ändern', async () => {
    const wrapper = mount(TrainingDayView)
    const trainingDay = useTrainingDayStore()
    const picker = () => wrapper.find('[data-testid="annoying-field-picker"]')

    // Standard: 3 Felder -> Knöpfe 1 bis 3. Feld 3 als doof markieren und starten.
    expect(picker().findAll('button').map((b) => b.text())).toEqual(['1', '2', '3'])
    await picker().findAll('button')[2].trigger('click')
    expect(picker().findAll('button')[2].attributes('aria-pressed')).toBe('true')
    await wrapper.find('form').trigger('submit')
    expect(trainingDay.current?.annoyingFields).toEqual([3])

    // In der Kopfzeile: Feld 1 dazunehmen, Feld 3 wieder abwählen.
    await nextTick()
    await picker().findAll('button')[0].trigger('click')
    await picker().findAll('button')[2].trigger('click')
    expect(trainingDay.current?.annoyingFields).toEqual([1])
  })
})
