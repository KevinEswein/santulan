import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useMembersStore } from '@/stores/members'
import { freshPinia } from '@/test/setupPinia'

describe('members store', () => {
  beforeEach(() => {
    localStorage.clear()
    freshPinia()
  })

  it('legt ein Mitglied an', () => {
    const store = useMembersStore()
    const member = store.add('Anna')
    expect(store.members).toHaveLength(1)
    expect(member.name).toBe('Anna')
    expect(member.archived).toBe(false)
  })

  it('lehnt leere Namen ab', () => {
    const store = useMembersStore()
    expect(() => store.add('   ')).toThrowError()
  })

  it('benennt ein Mitglied um', () => {
    const store = useMembersStore()
    const member = store.add('Anna')
    store.rename(member.id, 'Annika')
    expect(store.members[0].name).toBe('Annika')
  })

  it('archiviert und reaktiviert ein Mitglied, ohne es zu löschen', () => {
    const store = useMembersStore()
    const member = store.add('Anna')
    store.setArchived(member.id, true)
    expect(store.members).toHaveLength(1)
    expect(store.active).toHaveLength(0)

    store.setArchived(member.id, false)
    expect(store.active).toHaveLength(1)
  })

  it('wirft bei unbekannter Id', () => {
    const store = useMembersStore()
    expect(() => store.rename('gibt-es-nicht', 'X')).toThrowError()
  })

  it('übersteht ein Neuladen der Seite (localStorage)', async () => {
    const store = useMembersStore()
    store.add('Anna')
    await nextTick()

    freshPinia()
    const reloaded = useMembersStore()
    expect(reloaded.members).toHaveLength(1)
    expect(reloaded.members[0].name).toBe('Anna')
  })
})
