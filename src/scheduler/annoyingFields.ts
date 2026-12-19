import type { Round } from '@/types'
import type { DoubleCourtProposal } from './types'

/**
 * "Doofes Feld" (UI-Begriff): ein Feld, auf dem niemand gern mehrmals spielt, z. B. weil die
 * Bodenmarkierung fehlt. Gibt es eines, hat es bei der Einteilung oberste Priorität — noch vor
 * der Balance (Entscheidung des Users, 2026-12-19; siehe CLAUDE.md und SPEC.md).
 *
 * Dieses Modul kennt nur die Feldvergabe: welche fertige Gruppe (Doppel oder Einzel) auf welchem
 * Feld spielt. Dass die Regel auch die Gruppenbildung beeinflusst, entsteht in `scheduleDoubles`,
 * das die hier berechneten Kosten als oberste Stufe der Suche minimiert.
 */

/**
 * Strafe für einen Spieler, der zum (k+1)-ten Mal auf ein doofes Feld kommt (k = bisherige
 * Male heute): k². Das erste Mal kostet nichts, jede weitere Wiederholung wiegt schwerer als die
 * vorherige — dieselbe Form wie bei Partner-Wiederholungen. Ein Gewicht gibt es bewusst nicht:
 * die Regel steht über allen anderen Kriterien, nur die Rangfolge der Kosten zählt.
 */
export function annoyingFieldPenalty(previousVisits: number): number {
  return previousVisits * previousVisits
}

/**
 * Wie oft jeder Spieler heute schon auf einem doofen Feld stand (nur bestätigte Runden). Maßgeblich
 * ist, welche Felder in der jeweiligen Runde doof waren (`round.annoyingFields`), damit eine
 * Änderung mitten am Tag die bisherigen Zählungen nicht verfälscht.
 */
export function buildAnnoyingFieldCounts(history: Round[]): Map<string, number> {
  const counts = new Map<string, number>()
  const bump = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1)

  for (const round of history) {
    const annoying = new Set(round.annoyingFields ?? [])
    if (annoying.size === 0) continue
    for (const court of round.courts) {
      if (annoying.has(court.fieldNumber)) [...court.teamA, ...court.teamB].forEach(bump)
    }
    if (round.singles && annoying.has(round.singles.fieldNumber)) {
      bump(round.singles.playerA)
      bump(round.singles.playerB)
    }
  }
  return counts
}

/** Doofe Feldnummern bereinigt: ganzzahlig, innerhalb 1..fieldCount, ohne Duplikate, sortiert. */
export function normalizeAnnoyingFields(annoyingFields: number[], fieldCount: number): number[] {
  return [...new Set(annoyingFields)]
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= fieldCount)
    .sort((a, b) => a - b)
}

/**
 * Wie viele Gruppen auf doofen Feldern spielen müssen: nur so viele, wie die normalen Felder
 * nicht aufnehmen können. Ungenutzte Felder sind also immer zuerst die doofen.
 */
export function groupsOnAnnoyingFields(
  groupCount: number,
  fieldCount: number,
  annoyingFields: number[],
): number {
  const normalFieldCount = fieldCount - normalizeAnnoyingFields(annoyingFields, fieldCount).length
  return Math.max(0, groupCount - normalFieldCount)
}

export interface FieldAssignment {
  /** Feldnummer je Doppel, parallel zu `courts`. */
  courtFieldNumbers: number[]
  /** Feldnummer des Einzels, `null` ohne Einzel. */
  singlesFieldNumber: number | null
  /** Summe der `annoyingFieldPenalty` aller Spieler, die auf ein doofes Feld kommen. */
  cost: number
}

/**
 * Verteilt die Gruppen einer Runde auf die Felder. Ohne doofe Felder (oder wenn die normalen
 * reichen) wie bisher: Doppel der Reihe nach auf die Felder, das Einzel aufs nächste. Sonst
 * kommen auf die doofen Felder die Gruppen mit den geringsten Kosten; bei Gleichstand die mit
 * weniger Spielern (also bevorzugt das Einzel, Entscheidung des Users), dann die frühere Gruppe.
 */
export function assignFields(
  courts: DoubleCourtProposal[],
  singles: [string, string] | undefined,
  fieldCount: number,
  annoyingFields: number[],
  annoyingCounts: Map<string, number>,
): FieldAssignment {
  const annoying = normalizeAnnoyingFields(annoyingFields, fieldCount)
  const annoyingSet = new Set(annoying)
  const normal = Array.from({ length: fieldCount }, (_, i) => i + 1).filter((n) => !annoyingSet.has(n))

  const groups = courts.map((court) => [...court.teamA, ...court.teamB])
  if (singles) groups.push([...singles])
  if (groups.length > fieldCount) {
    throw new Error(`${groups.length} Spiele passen nicht auf ${fieldCount} Felder.`)
  }

  const groupCost = (players: string[]) =>
    players.reduce((sum, id) => sum + annoyingFieldPenalty(annoyingCounts.get(id) ?? 0), 0)
  const onAnnoying = groupsOnAnnoyingFields(groups.length, fieldCount, annoying)
  const chosen = new Set(
    groups
      .map((players, index) => ({ index, size: players.length, cost: groupCost(players) }))
      .sort((a, b) => a.cost - b.cost || a.size - b.size || a.index - b.index)
      .slice(0, onAnnoying)
      .map((group) => group.index),
  )

  let nextNormal = 0
  let nextAnnoying = 0
  let cost = 0
  const fieldOf = groups.map((players, index) => {
    if (!chosen.has(index)) return normal[nextNormal++]
    cost += groupCost(players)
    return annoying[nextAnnoying++]
  })

  return {
    courtFieldNumbers: fieldOf.slice(0, courts.length),
    singlesFieldNumber: singles ? fieldOf[courts.length] : null,
    cost,
  }
}
