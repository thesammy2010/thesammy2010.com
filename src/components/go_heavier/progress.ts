// Records, last time's sets, rests, what to do next and heart rate side by
// side. Mirrors the app's TrainingHistory.swift, WorkoutSuggestion.swift and
// HeartRateCompareCard.swift (HeartSummary); change them together.
import { oneRepMax, ZONE_LOWER_BOUND } from "./effort"
import { HealthWorkout, HeartRateReading } from "./health"
import { SessionSummary } from "./sessions"
import { WorkoutSet } from "./sets"

type Figures = Pick<WorkoutSet, "id" | "session_id" | "exercise_id" | "index" | "repetitions" | "weight_kg">
type Timed = Figures & Pick<WorkoutSet, "started_at" | "completed_at">

const sessionTimes = (sessions: SessionSummary[]) =>
    new Map(sessions.map((s) => [s.id, Date.parse(s.workout_time)]))

const groupBy = <T, K>(items: T[], key: (item: T) => K): Map<K, T[]> => {
    const groups = new Map<K, T[]>()
    items.forEach((item) => {
        const k = key(item)
        groups.set(k, [...(groups.get(k) ?? []), item])
    })
    return groups
}

// MARK: Records

// An exercise's bests so far. Only sets with weight on count.
export interface LiftBests {
    heaviestKg: number
    oneRepMax: number
}

export type PersonalBest =
    | { kind: "heaviest"; weightKg: number; was: number }
    | { kind: "oneRepMax"; estimate: number; was: number }

export function addToBests(bests: LiftBests, weightKg: number, reps: number): LiftBests {
    if (weightKg <= 0) {
        return bests
    }
    return {
        heaviestKg: Math.max(bests.heaviestKg, weightKg),
        oneRepMax: Math.max(bests.oneRepMax, oneRepMax(weightKg, reps) ?? 0)
    }
}

// The record a set would set: the heaviest weight ever, else the best
// estimated one-rep max. Nothing the first time, with no bests to beat.
export function beaten(bests: LiftBests | undefined, weightKg: number, reps: number): PersonalBest | null {
    if (!bests || (bests.heaviestKg <= 0 && bests.oneRepMax <= 0) || weightKg <= 0 || reps <= 0) {
        return null
    }
    // A typed 100 against a stored 99.999 isn't a record.
    const margin = 0.01
    if (weightKg > bests.heaviestKg + margin) {
        return { kind: "heaviest", weightKg, was: bests.heaviestKg }
    }
    const estimate = oneRepMax(weightKg, reps)
    if (estimate !== null && estimate > bests.oneRepMax + margin) {
        return { kind: "oneRepMax", estimate, was: bests.oneRepMax }
    }
    return null
}

export function liftBests(sets: Figures[]): Map<string, LiftBests> {
    const bests = new Map<string, LiftBests>()
    sets.forEach((s) => {
        bests.set(s.exercise_id, addToBests(bests.get(s.exercise_id) ?? { heaviestKg: 0, oneRepMax: 0 }, s.weight_kg, s.repetitions))
    })
    return bests
}

export function describeRecord(record: PersonalBest, formatWeight: (kg: number) => string): { title: string; detail: string } {
    return record.kind === "heaviest"
        ? { title: "Heaviest ever", detail: `was ${formatWeight(record.was)}` }
        : {
              title: "Best estimated 1RM",
              detail: `${formatWeight(Math.round(record.estimate))}, was ${formatWeight(Math.round(record.was))}`
          }
}

// The sets of a session that set a record, by set id, against every set of
// the sessions before it and the ones before them in it.
export function recordsInSession(
    sessionSets: Figures[],
    at: number,
    history: Figures[],
    sessions: SessionSummary[]
): Map<string, PersonalBest> {
    const times = sessionTimes(sessions)
    const own = new Set(sessionSets.map((s) => s.session_id))
    const bests = liftBests(
        history.filter((s) => !own.has(s.session_id) && (times.get(s.session_id) ?? Infinity) < at)
    )
    const records = new Map<string, PersonalBest>()
    ;[...sessionSets]
        .sort((a, b) => a.exercise_id.localeCompare(b.exercise_id) || a.index - b.index)
        .forEach((s) => {
            const current = bests.get(s.exercise_id)
            const record = beaten(current, s.weight_kg, s.repetitions)
            if (record) {
                records.set(s.id, record)
            }
            if (current) {
                bests.set(s.exercise_id, addToBests(current, s.weight_kg, s.repetitions))
            }
        })
    return records
}

// Every record set in sessions since `since`, newest first.
export function recentRecords<T extends Figures>(
    sets: T[],
    sessions: SessionSummary[],
    since: number
): { set: T; session: SessionSummary; record: PersonalBest }[] {
    const ordered = [...sessions].sort((a, b) => Date.parse(a.workout_time) - Date.parse(b.workout_time))
    const bySession = groupBy(sets, (s) => s.session_id)
    let bests = new Map<string, LiftBests>()
    const found: { set: T; session: SessionSummary; record: PersonalBest }[] = []
    ordered.forEach((session) => {
        const own = [...(bySession.get(session.id) ?? [])].sort((a, b) => a.index - b.index)
        const recent = Date.parse(session.workout_time) >= since
        own.forEach((s) => {
            const current = bests.get(s.exercise_id)
            const record = recent ? beaten(current, s.weight_kg, s.repetitions) : null
            if (record) {
                found.push({ set: s, session, record })
            }
            bests.set(s.exercise_id, addToBests(current ?? { heaviestKg: 0, oneRepMax: 0 }, s.weight_kg, s.repetitions))
        })
    })
    return found.reverse()
}

// MARK: Last time

export interface LastTime {
    date: number
    sets: Figures[]
}

// The sets of the last session each exercise was done in, in order.
export function lastTimeByExercise(sets: Figures[], sessions: SessionSummary[]): Map<string, LastTime> {
    const times = sessionTimes(sessions)
    const last = new Map<string, LastTime>()
    groupBy(sets, (s) => s.session_id).forEach((group, sessionId) => {
        const date = times.get(sessionId)
        if (date === undefined) {
            return
        }
        groupBy(group, (s) => s.exercise_id).forEach((own, exerciseId) => {
            if ((last.get(exerciseId)?.date ?? -Infinity) < date) {
                last.set(exerciseId, { date, sets: [...own].sort((a, b) => a.index - b.index) })
            }
        })
    })
    return last
}

// MARK: Rests

// Rests past this are a break, or a set whose End was forgotten.
export const LONGEST_REST = 600

// Before each started set, from the last set of its session to finish before
// it, of any exercise; in seconds.
export function rests(sets: Timed[]): { exerciseId: string; seconds: number; sameExercise: boolean }[] {
    const found: { exerciseId: string; seconds: number; sameExercise: boolean }[] = []
    groupBy(sets, (s) => s.session_id).forEach((session) => {
        const finished = session.filter((s) => s.completed_at)
        session.forEach((s) => {
            if (!s.started_at) {
                return
            }
            const start = Date.parse(s.started_at)
            const before = finished
                .filter((o) => o.id !== s.id && Date.parse(o.completed_at!) <= start)
                .sort((a, b) => Date.parse(b.completed_at!) - Date.parse(a.completed_at!))[0]
            if (!before) {
                return
            }
            const seconds = (start - Date.parse(before.completed_at!)) / 1000
            if (seconds > 0 && seconds <= LONGEST_REST) {
                found.push({ exerciseId: s.exercise_id, seconds, sameExercise: before.exercise_id === s.exercise_id })
            }
        })
    })
    return found
}

export function averageRestBySession(sets: Timed[]): Map<string, number> {
    const averages = new Map<string, number>()
    groupBy(sets, (s) => s.session_id).forEach((session, id) => {
        const seconds = rests(session).map((r) => r.seconds)
        if (seconds.length) {
            averages.set(id, seconds.reduce((a, b) => a + b, 0) / seconds.length)
        }
    })
    return averages
}

// MARK: What to do next

export interface SuggestionItem {
    exerciseId: string
    name: string
    sets: number
    repetitions: number
    weightKg: number
    step: "heavier" | "moreReps"
    lastRepetitions: number
    lastWeightKg: number
    lastDone: number
}

export interface WorkoutSuggestion {
    basedOn: SessionSummary
    items: SuggestionItem[]
    daysDue: number
    timesDone: number
}

const LOOKBACK_DAYS = 60
const DUE_CAP_DAYS = 14
const REPS_TO_PROGRESS = 10
const DAY = 86_400_000

// Two sessions are the same workout when most of their exercises are shared.
export function similar(a: Set<string>, b: Set<string>): boolean {
    const union = new Set(Array.from(a).concat(Array.from(b))).size
    const shared = Array.from(a).filter((x) => b.has(x)).length
    return union > 0 && shared / union >= 0.6
}

// The exercises of a session, in the order they were done.
export function orderedExercises(sets: (Figures & Partial<Pick<WorkoutSet, "started_at" | "completed_at" | "created_at">>)[]): string[] {
    const firsts = new Map<string, number>()
    sets.forEach((s) => {
        const when = Date.parse(s.started_at ?? s.completed_at ?? s.created_at ?? "") || 0
        firsts.set(s.exercise_id, Math.min(firsts.get(s.exercise_id) ?? Infinity, when))
    })
    return Array.from(firsts.entries()).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([id]) => id)
}

// Light weights (dumbbells, cables) go up in smaller steps.
export const increment = (weightKg: number): number => (weightKg < 20 ? 1 : 2.5)

export function suggestionItem(exerciseId: string, name: string, last: LastTime): SuggestionItem | null {
    if (!last.sets.length) {
        return null
    }
    const top = last.sets.reduce((a, b) =>
        b.weight_kg > a.weight_kg || (b.weight_kg === a.weight_kg && b.repetitions > a.repetitions) ? b : a
    )
    const leastReps = Math.min(...last.sets.filter((s) => s.weight_kg === top.weight_kg).map((s) => s.repetitions))
    // Bodyweight and assisted sets go on by reps.
    const heavier = top.weight_kg > 0 && leastReps >= REPS_TO_PROGRESS
    return {
        exerciseId,
        name,
        sets: last.sets.length,
        repetitions: heavier ? Math.max(6, leastReps - 2) : leastReps + 1,
        weightKg: heavier ? top.weight_kg + increment(top.weight_kg) : top.weight_kg,
        step: heavier ? "heavier" : "moreReps",
        lastRepetitions: top.repetitions,
        lastWeightKg: top.weight_kg,
        lastDone: last.date
    }
}

// Recent workouts whose turn it is again, most due first, one of each.
export function workoutSuggestions(
    sessions: SessionSummary[],
    sets: (Figures & Partial<Pick<WorkoutSet, "started_at" | "completed_at" | "created_at">>)[],
    names: Map<string, string>,
    now: number = Date.now(),
    limit = 3
): WorkoutSuggestion[] {
    const last = lastTimeByExercise(sets, sessions)
    const bySession = groupBy(sets, (s) => s.session_id)
    const latest = sessions.reduce<SessionSummary | null>(
        (a, b) => (!a || Date.parse(b.workout_time) > Date.parse(a.workout_time) ? b : a),
        null
    )
    const recent = sessions
        .filter((s) => {
            const t = Date.parse(s.workout_time)
            return t >= now - LOOKBACK_DAYS * DAY && t <= now
        })
        .sort((a, b) => Date.parse(b.workout_time) - Date.parse(a.workout_time))
        .map((session) => ({ session, order: orderedExercises(bySession.get(session.id) ?? []) }))

    const scored: WorkoutSuggestion[] = []
    recent.forEach(({ session, order }) => {
        if (session.id === latest?.id || order.length < 2) {
            return
        }
        const ids = new Set(order)
        const daysDue =
            order.reduce((total, id) => {
                const done = last.get(id)
                const days = done ? (now - done.date) / DAY : DUE_CAP_DAYS
                return total + Math.min(Math.max(days, 0), DUE_CAP_DAYS)
            }, 0) / order.length
        const timesDone = recent.filter((r) => similar(new Set(r.order), ids)).length
        const items = order.flatMap((id) => {
            const done = last.get(id)
            const item = done ? suggestionItem(id, names.get(id) ?? "Exercise", done) : null
            return item ? [item] : []
        })
        if (items.length >= 2) {
            scored.push({ basedOn: session, items, daysDue, timesDone })
        }
    })

    scored.sort(
        (a, b) =>
            b.daysDue - a.daysDue ||
            b.timesDone - a.timesDone ||
            Date.parse(b.basedOn.workout_time) - Date.parse(a.basedOn.workout_time)
    )
    const picked: WorkoutSuggestion[] = []
    for (const suggestion of scored) {
        const ids = new Set(suggestion.items.map((i) => i.exerciseId))
        if (!picked.some((p) => similar(new Set(p.items.map((i) => i.exerciseId)), ids))) {
            picked.push(suggestion)
            if (picked.length === limit) {
                break
            }
        }
    }
    return picked
}

// MARK: Heart rate side by side

// Gaps between readings longer than this count for no more than it.
const LONGEST_GAP = 60

export interface HeartSummary {
    average: number | null
    peak: number | null
    durationSeconds: number
    energyKcal: number | null
    // Time at or above zone four.
    hardSeconds: number
}

export function heartSummary(workout: HealthWorkout, readings: HeartRateReading[], maxHeartRate: number): HeartSummary {
    const sorted = [...readings].sort((a, b) => a[0] - b[0])
    const threshold = ZONE_LOWER_BOUND[4] * maxHeartRate
    let hard = 0
    for (let i = 0; i + 1 < sorted.length; i++) {
        if (sorted[i][1] >= threshold) {
            hard += Math.min(sorted[i + 1][0] - sorted[i][0], LONGEST_GAP)
        }
    }
    const bpms = sorted.map((r) => r[1])
    return {
        average: workout.heart_rate_avg ?? (bpms.length ? bpms.reduce((a, b) => a + b, 0) / bpms.length : null),
        peak: workout.heart_rate_max ?? (bpms.length ? Math.max(...bpms) : null),
        durationSeconds: workout.duration_seconds,
        energyKcal: workout.active_energy_kcal,
        hardSeconds: hard
    }
}
