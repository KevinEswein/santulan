import { z } from 'zod'
import type { AppData, TrainingDay } from './index'

const memberSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  archived: z.boolean(),
})

const doubleCourtSchema = z.object({
  fieldNumber: z.number().int().positive(),
  teamA: z.tuple([z.string().min(1), z.string().min(1)]),
  teamB: z.tuple([z.string().min(1), z.string().min(1)]),
})

const singlesMatchSchema = z.object({
  fieldNumber: z.number().int().positive(),
  playerA: z.string().min(1),
  playerB: z.string().min(1),
})

const roundSchema = z.object({
  id: z.string().min(1),
  courts: z.array(doubleCourtSchema),
  singles: singlesMatchSchema.optional(),
  pausedPlayerIds: z.array(z.string().min(1)),
  annoyingFields: z.array(z.number().int().positive()).optional(),
})

const trainingDaySchema = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  fieldCount: z.number().int().positive(),
  annoyingFields: z.array(z.number().int().positive()).optional(),
  status: z.enum(['running', 'finished']),
  strengthOrder: z.array(z.string().min(1)),
  rounds: z.array(roundSchema),
})

/** Prüft nur die Form einer Export-Datei (Typen, Pflichtfelder), siehe `parseAppData` für den Rest. */
export const appDataSchema = z.object({
  members: z.array(memberSchema),
  currentTrainingDay: trainingDaySchema.nullable(),
  finishedTrainingDays: z.array(trainingDaySchema),
})

export type ParseAppDataResult = { ok: true; data: AppData } | { ok: false; message: string }

/** Alle Spieler-IDs, auf die ein Trainingstag verweist (Reihenfolge und alle Runden). */
export function referencedPlayerIds(day: TrainingDay): string[] {
  return [
    ...day.strengthOrder,
    ...day.rounds.flatMap((round) => [
      ...round.courts.flatMap((court) => [...court.teamA, ...court.teamB]),
      ...(round.singles ? [round.singles.playerA, round.singles.playerB] : []),
      ...round.pausedPlayerIds,
    ]),
  ]
}

/**
 * Liest den Inhalt einer Export-Datei für den Import ein. Gibt statt einer Exception eine
 * verständliche Meldung zurück (gleiches Muster wie `computeAttendanceSplit`), damit die
 * Oberfläche sie direkt anzeigen kann. Über die reine Form hinaus wird geprüft, dass jeder
 * referenzierte Spieler in der Mitgliederliste existiert und der Status der Trainingstage zu
 * ihrer Position in der Datei passt.
 */
export function parseAppData(text: string): ParseAppDataResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, message: 'Die Datei enthält kein gültiges JSON.' }
  }

  const parsed = appDataSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, message: 'Die Datei hat nicht das Format eines Santulan-Exports.' }
  }
  const data: AppData = parsed.data

  if (data.currentTrainingDay && data.currentTrainingDay.status !== 'running') {
    return { ok: false, message: 'Der laufende Trainingstag in der Datei ist nicht als laufend markiert.' }
  }
  if (data.finishedTrainingDays.some((day) => day.status !== 'finished')) {
    return { ok: false, message: 'Die Datei enthält einen nicht abgeschlossenen Trainingstag in der Historie.' }
  }

  const memberIds = new Set(data.members.map((member) => member.id))
  const days = [...(data.currentTrainingDay ? [data.currentTrainingDay] : []), ...data.finishedTrainingDays]
  if (days.some((day) => referencedPlayerIds(day).some((id) => !memberIds.has(id)))) {
    return {
      ok: false,
      message: 'Die Datei verweist auf Spieler, die in der Mitgliederliste fehlen.',
    }
  }

  return { ok: true, data }
}
