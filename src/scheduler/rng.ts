/**
 * Seedbarer Pseudozufallsgenerator (mulberry32), damit Suchergebnisse bei gleichem Seed
 * reproduzierbar sind (SPEC.md: "Nutze einen seedbaren Zufallsgenerator, damit Tests
 * reproduzierbar sind"). Keine zusätzliche Dependency nötig — die Implementierung ist wenige
 * Zeilen lang und gut bekannt.
 */
export type Rng = () => number

export function createRng(seed: number): Rng {
  let state = seed >>> 0
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Ganzzahl in [0, max) — für Indexwahl beim Mischen/Tauschen. */
export function randomInt(rng: Rng, max: number): number {
  return Math.floor(rng() * max)
}

/** Fisher-Yates-Shuffle, reproduzierbar über den übergebenen Rng. Mutiert nicht das Original. */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const result = items.slice()
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
