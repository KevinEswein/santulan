import { createApp } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

/**
 * Erstellt eine frische, aktive Pinia-Instanz mit dem Persistenz-Plugin für Tests.
 *
 * Pinia-Plugins werden erst beim Installieren in eine Vue-App in `pinia._p` übernommen
 * (`pinia.use()` legt sie vorher nur in eine interne `toBeInstalled`-Warteschlange). Ohne eine
 * (auch nur minimale) App bliebe `pinia-plugin-persistedstate` in Tests folgenlos — daher hier
 * eine Dummy-App, ausschließlich um `app.use(pinia)` auszulösen.
 */
export function freshPinia(): Pinia {
  const pinia = createPinia()
  pinia.use(piniaPluginPersistedstate)
  createApp({}).use(pinia)
  setActivePinia(pinia)
  return pinia
}
