import type { Round } from '@/types'
import type { DoubleCourtProposal } from './types'

/**
 * Zählt, wie oft je zwei Spieler heute bereits Partner bzw. Gegner waren — aus der bestätigten
 * Tageshistorie UND aus allen in dieser Runde bereits verworfenen Retry-Vorschlägen (SPEC.md:
 * "Strafkosten für Partnerschaften und Paarungen aus allen bisher verworfenen Vorschlägen dieser
 * Runde"). Gegner aus Einzeln zählen mit (SPEC.md), Partner nur aus Doppeln.
 */
export interface PairCounts {
  partners: Map<string, number>
  opponents: Map<string, number>
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function increment(map: Map<string, number>, a: string, b: string) {
  const key = pairKey(a, b)
  map.set(key, (map.get(key) ?? 0) + 1)
}

function addCourt(counts: PairCounts, court: DoubleCourtProposal) {
  increment(counts.partners, court.teamA[0], court.teamA[1])
  increment(counts.partners, court.teamB[0], court.teamB[1])
  for (const a of court.teamA) {
    for (const b of court.teamB) {
      increment(counts.opponents, a, b)
    }
  }
}

export function buildPairCounts(
  history: Round[],
  discardedProposals: DoubleCourtProposal[][] = [],
): PairCounts {
  const counts: PairCounts = { partners: new Map(), opponents: new Map() }

  for (const round of history) {
    for (const court of round.courts) {
      addCourt(counts, court)
    }
    if (round.singles) {
      increment(counts.opponents, round.singles.playerA, round.singles.playerB)
    }
  }

  for (const proposal of discardedProposals) {
    for (const court of proposal) {
      addCourt(counts, court)
    }
  }

  return counts
}

export function partnerCount(counts: PairCounts, a: string, b: string): number {
  return counts.partners.get(pairKey(a, b)) ?? 0
}

export function opponentCount(counts: PairCounts, a: string, b: string): number {
  return counts.opponents.get(pairKey(a, b)) ?? 0
}

function distinctOthers(map: Map<string, number>, id: string): string[] {
  const others: string[] = []
  for (const [key, count] of map) {
    if (count === 0) continue
    const [a, b] = key.split('|')
    if (a === id) others.push(b)
    else if (b === id) others.push(a)
  }
  return others
}

/** Alle Spieler, mit denen `id` heute mindestens einmal Partner war. */
export function partnersOf(counts: PairCounts, id: string): string[] {
  return distinctOthers(counts.partners, id)
}

/** Alle Spieler, gegen die `id` heute mindestens einmal gespielt hat (inkl. Einzel). */
export function opponentsOf(counts: PairCounts, id: string): string[] {
  return distinctOthers(counts.opponents, id)
}
