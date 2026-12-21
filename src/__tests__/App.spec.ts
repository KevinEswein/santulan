import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import App from '@/App.vue'
import TrainingView from '@/views/TrainingView.vue'
import OverviewView from '@/views/OverviewView.vue'
import { useTrainingDayStore } from '@/stores/trainingDay'
import { freshPinia } from '@/test/setupPinia'

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
    // jsdom kennt weder window.scrollTo noch matchMedia.
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as typeof window.matchMedia
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('wechselt nach einer bestätigten Runde zum Reiter "Spiele", hebt sie hervor und scrollt nach oben', async () => {
    const trainingDay = useTrainingDayStore()
    trainingDay.startDay('2026-12-21', 1)
    const wrapper = mount(App)
    // v-show: ausgeblendete Reiter tragen display: none.
    const visible = (component: typeof TrainingView | typeof OverviewView) =>
      (wrapper.findComponent(component).element as HTMLElement).style.display !== 'none'

    expect(visible(TrainingView)).toBe(true)
    expect(visible(OverviewView)).toBe(false)

    const round = trainingDay.confirmRound({ courts: [], pausedPlayerIds: [] })
    wrapper.findComponent(TrainingView).vm.$emit('roundConfirmed')
    await nextTick()
    await nextTick()

    expect(visible(TrainingView)).toBe(false)
    expect(visible(OverviewView)).toBe(true)
    expect(wrapper.findComponent(OverviewView).props('flashRoundId')).toBe(round.id)
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 })
  })
})
