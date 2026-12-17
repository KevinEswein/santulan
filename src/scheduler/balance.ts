import type { DoubleCourtProposal } from './types'

export function teamStrength(team: [string, string], strengthById: Map<string, number>): number {
  return (strengthById.get(team[0]) ?? 0) + (strengthById.get(team[1]) ?? 0)
}

export function courtDiff(court: DoubleCourtProposal, strengthById: Map<string, number>): number {
  return Math.abs(teamStrength(court.teamA, strengthById) - teamStrength(court.teamB, strengthById))
}

/** Minimax-Zielfunktion: die größte Differenz unter allen gleichzeitig bespielten Feldern. */
export function maxDiffAcrossCourts(
  courts: DoubleCourtProposal[],
  strengthById: Map<string, number>,
): number {
  return courts.reduce((max, court) => Math.max(max, courtDiff(court, strengthById)), 0)
}
