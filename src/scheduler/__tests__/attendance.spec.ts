import { describe, expect, it } from 'vitest'
import { computeAttendanceSplit } from '@/scheduler/attendance'

describe('computeAttendanceSplit', () => {
  it('zeigt bei weniger als 2 Anwesenden einen verständlichen Hinweis statt eines Fehlers', () => {
    const result = computeAttendanceSplit(1, 3)
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.message).toMatch(/mindestens 2/)
  })

  it('bei mehr als 4·f Anwesenden pausieren genau die überzähligen, Rest ist reines Doppel', () => {
    // 14 Anwesende, 3 Felder -> 4*3=12, 2 pausieren, 3 Doppel, kein Einzel.
    const result = computeAttendanceSplit(14, 3)
    expect(result).toEqual({ ok: true, pauseCount: 2, singlesCount: 0, doublesCourtCount: 3 })
  })

  it('Rest 0: nur Doppel', () => {
    const result = computeAttendanceSplit(8, 3)
    expect(result).toEqual({ ok: true, pauseCount: 0, singlesCount: 0, doublesCourtCount: 2 })
  })

  it('Rest 1: ein Spieler pausiert', () => {
    const result = computeAttendanceSplit(9, 3)
    expect(result).toEqual({ ok: true, pauseCount: 1, singlesCount: 0, doublesCourtCount: 2 })
  })

  it('Rest 2: ein Einzel', () => {
    const result = computeAttendanceSplit(10, 3)
    expect(result).toEqual({ ok: true, pauseCount: 0, singlesCount: 1, doublesCourtCount: 2 })
  })

  it('Rest 3: ein Einzel und ein Pausierender (SPEC.md-Beispiel: 11 Spieler auf 3 Feldern)', () => {
    const result = computeAttendanceSplit(11, 3)
    expect(result).toEqual({ ok: true, pauseCount: 1, singlesCount: 1, doublesCourtCount: 2 })
  })

  it('2 Anwesende ergeben genau ein Einzel ohne Doppel', () => {
    const result = computeAttendanceSplit(2, 1)
    expect(result).toEqual({ ok: true, pauseCount: 0, singlesCount: 1, doublesCourtCount: 0 })
  })

  it('3 Anwesende ergeben ein Einzel plus eine Pause', () => {
    const result = computeAttendanceSplit(3, 2)
    expect(result).toEqual({ ok: true, pauseCount: 1, singlesCount: 1, doublesCourtCount: 0 })
  })
})
