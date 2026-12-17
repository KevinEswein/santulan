/**
 * Pause- und Einzel-Regeln (SPEC.md, "Regeln für Pause und Einzel"). Bewusst getrennt vom
 * eigentlichen Doppel-Einteilungsalgorithmus: diese Funktion legt nur fest, WIE VIELE Spieler
 * pausieren bzw. Einzel spielen — WER das konkret ist, wählt der Coach selbst (SPEC.md, Ablauf
 * Schritt 5).
 */
export type AttendanceSplit =
  | {
      ok: true
      pauseCount: number
      singlesCount: 0 | 1
      doublesCourtCount: number
    }
  | { ok: false; message: string }

export function computeAttendanceSplit(attendeeCount: number, fieldCount: number): AttendanceSplit {
  if (attendeeCount < 2) {
    return {
      ok: false,
      message: `Mit ${attendeeCount} ${attendeeCount === 1 ? 'Anwesendem' : 'Anwesenden'} kann heute nicht gespielt werden — es werden mindestens 2 Spieler benötigt.`,
    }
  }
  if (fieldCount < 1) {
    return { ok: false, message: 'Es muss mindestens ein Feld zur Verfügung stehen.' }
  }

  const maxDoublesCapacity = 4 * fieldCount
  if (attendeeCount > maxDoublesCapacity) {
    return {
      ok: true,
      pauseCount: attendeeCount - maxDoublesCapacity,
      singlesCount: 0,
      doublesCourtCount: fieldCount,
    }
  }

  const remainder = attendeeCount % 4
  if (remainder === 0) {
    return { ok: true, pauseCount: 0, singlesCount: 0, doublesCourtCount: attendeeCount / 4 }
  }
  if (remainder === 1) {
    return { ok: true, pauseCount: 1, singlesCount: 0, doublesCourtCount: (attendeeCount - 1) / 4 }
  }
  if (remainder === 2) {
    return { ok: true, pauseCount: 0, singlesCount: 1, doublesCourtCount: (attendeeCount - 2) / 4 }
  }
  return { ok: true, pauseCount: 1, singlesCount: 1, doublesCourtCount: (attendeeCount - 3) / 4 }
}
