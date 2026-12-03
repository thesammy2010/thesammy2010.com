// The dashboard's week and an exercise's bests. Mirrors the app's
// TrainingWeek.swift and ExerciseHistory.swift.
import { oneRepMax, weekStart } from "./effort"
import { SessionSummary } from "./sessions"
import { WorkoutSet } from "./sets"

// What the bests are worked out from, so a page's own set type will do.
export type SetFigures = Pick<WorkoutSet, "session_id" | "exercise_id" | "index" | "repetitions" | "weight_kg">

// MARK: This week

export interface TrainingDay {
    date: number
    trained: boolean
    isToday: boolean
}

export interface TrainingWeek {
    // Monday to Sunday.
    days: TrainingDay[]
    sessions: number
    sets: number
    volumeKg: number
    lastWeekSessions: number
    lastWeekVolumeKg: number
    // Weeks in a row with a session, counting this week only once it has
    // one, so a streak isn't lost on a Monday.
    streak: number
    // Volume of each of the last `weeks` weeks, oldest first, this one last.
    recentVolumes: { week: number; volumeKg: number }[]
}

const addDays = (time: number, days: number): number => {
    const date = new Date(time)
    date.setDate(date.getDate() + days)
    return date.getTime()
}

const startOfDay = (time: number): number => {
    const date = new Date(time)
    date.setHours(0, 0, 0, 0)
    return date.getTime()
}

export function trainingWeek(sessions: SessionSummary[], now: number = Date.now(), weeks = 12): TrainingWeek {
    const thisWeek = weekStart(now)
    const lastWeek = addDays(thisWeek, -7)
    const byWeek = new Map<number, SessionSummary[]>()
    sessions.forEach((s) => {
        const week = weekStart(Date.parse(s.workout_time))
        byWeek.set(week, [...(byWeek.get(week) ?? []), s])
    })
    const trainedDays = new Set(sessions.map((s) => startOfDay(Date.parse(s.workout_time))))
    const today = startOfDay(now)

    const days = Array.from({ length: 7 }, (_, offset) => {
        const date = addDays(thisWeek, offset)
        return { date, trained: trainedDays.has(date), isToday: date === today }
    })

    let streak = 0
    let cursor = byWeek.has(thisWeek) ? thisWeek : lastWeek
    while (byWeek.has(cursor)) {
        streak++
        cursor = addDays(cursor, -7)
    }

    const volume = (list: SessionSummary[]) => list.reduce((sum, s) => sum + s.volume_kg, 0)
    const current = byWeek.get(thisWeek) ?? []
    const last = byWeek.get(lastWeek) ?? []
    return {
        days,
        sessions: current.length,
        sets: current.reduce((sum, s) => sum + s.sets, 0),
        volumeKg: volume(current),
        lastWeekSessions: last.length,
        lastWeekVolumeKg: volume(last),
        streak,
        recentVolumes: Array.from({ length: weeks }, (_, i) => {
            const week = addDays(thisWeek, -7 * (weeks - 1 - i))
            return { week, volumeKg: volume(byWeek.get(week) ?? []) }
        })
    }
}

// MARK: An exercise's bests

export interface ExerciseRecord {
    value: number
    date: number
    detail: string
}

export interface ExerciseRecords {
    oneRepMax: ExerciseRecord | null
    heaviest: ExerciseRecord | null
    volume: ExerciseRecord | null
    reps: ExerciseRecord | null
}

// One exercise in one session.
export interface ExerciseSessionStats {
    sessionId: string
    date: number
    sets: number
    repetitions: number
    volumeKg: number
    heaviestKg: number
    // The best of its sets' estimated one-rep maxes; null when none had weight on.
    bestOneRepMax: number | null
}

// Oldest first, leaving out sets whose session is missing.
export function exerciseSessions(
    exerciseId: string,
    sets: SetFigures[],
    sessions: SessionSummary[]
): ExerciseSessionStats[] {
    const times = new Map(sessions.map((s) => [s.id, Date.parse(s.workout_time)]))
    const bySession = new Map<string, SetFigures[]>()
    sets.filter((s) => s.exercise_id === exerciseId).forEach((s) => {
        bySession.set(s.session_id, [...(bySession.get(s.session_id) ?? []), s])
    })
    return Array.from(bySession.entries())
        .flatMap(([sessionId, group]) => {
            const date = times.get(sessionId)
            if (date === undefined) {
                return []
            }
            const estimates = group
                .map((s) => oneRepMax(s.weight_kg, s.repetitions))
                .filter((e): e is number => e !== null)
            return [
                {
                    sessionId,
                    date,
                    sets: group.length,
                    repetitions: group.reduce((sum, s) => sum + s.repetitions, 0),
                    volumeKg: group.reduce((sum, s) => sum + s.repetitions * s.weight_kg, 0),
                    heaviestKg: Math.max(...group.map((s) => s.weight_kg)),
                    bestOneRepMax: estimates.length ? Math.max(...estimates) : null
                }
            ]
        })
        .sort((a, b) => a.date - b.date)
}

// The first time each best was reached, so a later equal doesn't take its date.
export function exerciseRecords(
    exerciseId: string,
    sets: SetFigures[],
    sessions: SessionSummary[],
    formatWeight: (kg: number) => string
): ExerciseRecords {
    const times = new Map(sessions.map((s) => [s.id, Date.parse(s.workout_time)]))
    const dated = sets
        .filter((s) => s.exercise_id === exerciseId && times.has(s.session_id))
        .map((set) => ({ set, date: times.get(set.session_id)! }))
        .sort((a, b) => a.date - b.date || a.set.index - b.set.index)

    const records: ExerciseRecords = { oneRepMax: null, heaviest: null, volume: null, reps: null }
    const consider = (key: keyof ExerciseRecords, value: number, date: number, detail: string) => {
        if (value > (records[key]?.value ?? -Infinity)) {
            records[key] = { value, date, detail }
        }
    }
    dated.forEach(({ set, date }) => {
        const detail = `${set.repetitions} × ${formatWeight(set.weight_kg)}`
        const estimate = oneRepMax(set.weight_kg, set.repetitions)
        if (estimate !== null) {
            consider("oneRepMax", estimate, date, detail)
        }
        consider("heaviest", set.weight_kg, date, detail)
        consider("reps", set.repetitions, date, detail)
    })
    exerciseSessions(exerciseId, sets, sessions).forEach((session) => {
        consider("volume", session.volumeKg, session.date, `${session.sets} ${session.sets === 1 ? "set" : "sets"}`)
    })
    return records
}

// Sets by how many reps: heavy and few, the middle, or light and many.
export type RepRange = "strength" | "hypertrophy" | "endurance"
export const REP_RANGES: { range: RepRange; reps: string; name: string }[] = [
    { range: "strength", reps: "1–5", name: "Strength" },
    { range: "hypertrophy", reps: "6–12", name: "Size" },
    { range: "endurance", reps: "13+", name: "Endurance" }
]

export function repRange(reps: number): RepRange {
    return reps <= 5 ? "strength" : reps <= 12 ? "hypertrophy" : "endurance"
}

export function repRangeCounts(sets: SetFigures[]): Record<RepRange, number> {
    const counts: Record<RepRange, number> = { strength: 0, hypertrophy: 0, endurance: 0 }
    sets.forEach((s) => {
        counts[repRange(s.repetitions)]++
    })
    return counts
}
