// How hard each set of a session was, from the heart rate of the workout
// recorded during it. Mirrors the app's SetEffort.swift, SessionLoad.swift,
// EffortHistory.swift and EffortStyle.swift; change them together.
//
// A set's placed in the workout at the times its Start and End buttons were
// tapped - its heart rate is then what it did from start to just after the
// end; one without them (every set from before there were any) is placed by
// its heart rate instead: between the ticked sets either side of it, its
// exercise's part of the time - the segment the watch marked, or else a
// share by sets - is cut into one slice per set, and the set's where its
// slice's heart rate peaks, as it does at the end of each set.
import { HealthDay, HealthWorkout, HeartRateReading, dayKey } from "./health"
import { SessionSummary } from "./sessions"
import { WorkoutSet } from "./sets"

export const mean = (values: number[]): number | null =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

const present = <T>(values: (T | null | undefined)[]): T[] =>
    values.filter((v): v is T => v !== null && v !== undefined)

// MARK: Zones

export type Zone = 1 | 2 | 3 | 4 | 5
export const ZONES: Zone[] = [1, 2, 3, 4, 5]

// Heart rate zones as shares of the maximum, as the Workout app splits them.
export const ZONE_LOWER_BOUND: Record<Zone, number> = { 1: 0, 2: 0.6, 3: 0.7, 4: 0.8, 5: 0.9 }
export const ZONE_NAMES: Record<Zone, string> = { 1: "Easy", 2: "Light", 3: "Moderate", 4: "Hard", 5: "Maximum" }

export function zoneOf(bpm: number, max: number): Zone {
    const share = bpm / max
    return [...ZONES].reverse().find((zone) => share >= ZONE_LOWER_BOUND[zone]) ?? 1
}

export const zoneColour = (zone: Zone): string => `var(--health-zone-${zone})`

// MARK: One-rep max

// Epley's estimate of the most that could be lifted once; a single is itself.
// Null for an assisted or bodyweight set, with nothing on it.
export function oneRepMax(weightKg: number, reps: number): number | null {
    if (weightKg <= 0 || reps <= 0) {
        return null
    }
    return reps === 1 ? weightKg : weightKg * (1 + reps / 30)
}

// Each exercise's best estimate across `sets`.
export function bestOneRepMax(sets: WorkoutSet[]): Record<string, number> {
    const best: Record<string, number> = {}
    sets.forEach((set) => {
        const estimate = oneRepMax(set.weight_kg, set.repetitions)
        if (estimate !== null) {
            best[set.exercise_id] = Math.max(best[set.exercise_id] ?? 0, estimate)
        }
    })
    return best
}

// MARK: Max heart rate

// Kept in localStorage under the same name as the app's setting; 0 or
// missing means work it out.
export const MAX_HEART_RATE_KEY = "effort.maxHeartRate"
// Without any workouts to go on.
export const FALLBACK_MAX_HEART_RATE = 190

export function maxHeartRateSetting(): number {
    try {
        return Number(window.localStorage.getItem(MAX_HEART_RATE_KEY)) || 0
    } catch {
        return 0
    }
}

export function setMaxHeartRateSetting(bpm: number): void {
    try {
        if (bpm > 0) {
            window.localStorage.setItem(MAX_HEART_RATE_KEY, String(bpm))
        } else {
            window.localStorage.removeItem(MAX_HEART_RATE_KEY)
        }
    } catch {
        // Private browsing; it just isn't kept.
    }
}

// Set by hand, or the highest reached in any workout recorded, leaving out a
// reading too high to be real.
export function resolveMaxHeartRate(setting: number, workouts: HealthWorkout[]): { bpm: number; measured: boolean } {
    if (setting > 0) {
        return { bpm: setting, measured: false }
    }
    const highs = present(workouts.map((w) => w.heart_rate_max)).filter((bpm) => bpm <= 220)
    if (!highs.length) {
        return { bpm: FALLBACK_MAX_HEART_RATE, measured: false }
    }
    return { bpm: Math.max(Math.max(...highs), 150), measured: true }
}

// MARK: Training load

// A resting heart rate to measure from without one from Health.
export const USUAL_RESTING = 60

// Banister's training impulse: minutes weighted by how far heart rate is from
// resting towards maximum, more steeply the higher it is. 1.92 is the
// weighting for men; women's, 1.67, gives a little less.
export function impulse(minutes: number, bpm: number, resting: number, max: number): number {
    if (max <= resting) {
        return 0
    }
    const reserve = Math.min(Math.max((bpm - resting) / (max - resting), 0), 1)
    return minutes * reserve * 0.64 * Math.exp(1.92 * reserve)
}

// Each reading counts until the next, or 15 seconds at most, so a gap in them
// adds nothing.
function eachStep(readings: HeartRateReading[], visit: (bpm: number, seconds: number) => void): void {
    for (let i = 0; i + 1 < readings.length; i++) {
        visit(readings[i][1], Math.min(readings[i + 1][0] - readings[i][0], 15))
    }
}

export function readingsImpulse(readings: HeartRateReading[], resting: number, max: number): number {
    let total = 0
    eachStep(readings, (bpm, seconds) => {
        total += impulse(seconds / 60, bpm, resting, max)
    })
    return total
}

export function zoneSeconds(readings: HeartRateReading[], max: number): Record<Zone, number> {
    const seconds: Record<Zone, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    eachStep(readings, (bpm, step) => {
        seconds[zoneOf(bpm, max)] += step
    })
    return seconds
}

// MARK: Readings

// Each reading averaged with those within `seconds` of it, which takes out a
// single odd one. Expects them in time order.
export function smoothed(readings: HeartRateReading[], seconds: number): HeartRateReading[] {
    const result: HeartRateReading[] = []
    let low = 0
    let high = 0
    let sum = 0
    readings.forEach(([at]) => {
        while (high < readings.length && readings[high][0] <= at + seconds) {
            sum += readings[high][1]
            high++
        }
        while (readings[low][0] < at - seconds) {
            sum -= readings[low][1]
            low++
        }
        result.push([at, sum / (high - low)])
    })
    return result
}

export function highest(readings: HeartRateReading[], from: number, to: number): HeartRateReading | null {
    let best: HeartRateReading | null = null
    readings.forEach((reading) => {
        if (reading[0] >= from && reading[0] <= to && (best === null || reading[1] > best[1])) {
            best = reading
        }
    })
    return best
}

export function lowest(readings: HeartRateReading[], from: number, to: number): number | null {
    if (to <= from) {
        return null
    }
    const inside = readings.filter(([s]) => s >= from && s <= to).map(([, bpm]) => bpm)
    return inside.length ? Math.min(...inside) : null
}

export function nearest(readings: HeartRateReading[], seconds: number, within: number): HeartRateReading | null {
    let best: HeartRateReading | null = null
    readings.forEach((reading) => {
        const distance = Math.abs(reading[0] - seconds)
        if (distance <= within && (best === null || distance < Math.abs(best[0] - seconds))) {
            best = reading
        }
    })
    return best
}

// MARK: Timeline

export interface Span {
    start: number
    end: number
}

const spanLength = (span: Span) => span.end - span.start

// Stretches of a workout strung end to end, so a share of them can be cut
// without regard to what's in between.
export class Timeline {
    readonly spans: Span[]

    constructor(spans: Span[]) {
        this.spans = spans.filter((s) => spanLength(s) > 0).sort((a, b) => a.start - b.start)
    }

    get total(): number {
        return this.spans.reduce((sum, s) => sum + spanLength(s), 0)
    }

    // The point `position` seconds into the strung-together spans.
    real(position: number): number {
        let left = position
        for (const span of this.spans) {
            if (left <= spanLength(span)) {
                return span.start + left
            }
            left -= spanLength(span)
        }
        return this.spans.length ? this.spans[this.spans.length - 1].end : position
    }

    // The part from `from` to `to` seconds in.
    slice(from: number, to: number): Timeline {
        const result: Span[] = []
        let offset = 0
        this.spans.forEach((span) => {
            const lower = Math.max(from, offset)
            const upper = Math.min(to, offset + spanLength(span))
            if (upper > lower) {
                result.push({ start: span.start + lower - offset, end: span.start + upper - offset })
            }
            offset += spanLength(span)
        })
        return new Timeline(result)
    }

    // What's left after taking `others` out.
    removing(others: Span[]): Timeline {
        let remaining = this.spans
        others.forEach((cut) => {
            remaining = remaining.flatMap((span) => {
                if (!(cut.end > span.start && cut.start < span.end)) {
                    return [span]
                }
                return [
                    { start: span.start, end: cut.start },
                    { start: cut.end, end: span.end }
                ].filter((s) => spanLength(s) > 0)
            })
        })
        return new Timeline(remaining)
    }
}

// MARK: Placing sets

export interface Placed {
    set: WorkoutSet
    exerciseOrder: number
    // When it finished, in seconds from the workout's start.
    at: number
    // Placed by its heart rate rather than a tap.
    estimated: boolean
    // When it started, if that was tapped.
    start: number | null
}

// Where in the workout each set finished, in the order they were done.
export function placeSets(
    sets: WorkoutSet[],
    names: Record<string, string>,
    workout: HealthWorkout,
    readings: HeartRateReading[]
): Placed[] {
    if (!sets.length) {
        return []
    }
    const workoutStart = Date.parse(workout.start_time)
    const length = Math.max(
        (Date.parse(workout.end_time) - workoutStart) / 1000,
        readings.length ? readings[readings.length - 1][0] : 0,
        1
    )
    const segments = workout.segments ?? []
    const smooth = smoothed(readings, 8)

    const offset = (set: WorkoutSet): number | null =>
        set.completed_at ? (Date.parse(set.completed_at) - workoutStart) / 1000 : null
    const startOffset = (set: WorkoutSet): number | null =>
        set.completed_at && set.started_at ? (Date.parse(set.started_at) - workoutStart) / 1000 : null

    // Exercises in the order they were done: by their segment, else by their
    // first tick, else as they were uploaded.
    const groups = new Map<string, WorkoutSet[]>()
    sets.forEach((set) => groups.set(set.exercise_id, [...(groups.get(set.exercise_id) ?? []), set]))
    groups.forEach((group, id) =>
        groups.set(
            id,
            [...group].sort((a, b) => a.index - b.index)
        )
    )
    const segmentsByExercise = new Map<string, Span[]>()
    groups.forEach((group, id) => {
        segmentsByExercise.set(
            id,
            segments
                .filter(([, , name]) => name === names[group[0].exercise_id])
                .map(([start, end]) => ({ start: Math.max(start, 0), end: Math.min(end, length) }))
                .filter((s) => s.end > s.start)
        )
    })
    const orderKey = (id: string): [number, number, string] => {
        const group = groups.get(id)!
        const ticks = present(group.map(offset))
        const first = segmentsByExercise.get(id)?.[0]?.start ?? (ticks.length ? Math.min(...ticks) : Infinity)
        const created = Math.min(...group.map((s) => Date.parse(s.created_at) || Infinity))
        return [first, created, id]
    }
    const order = Array.from(groups.keys()).sort((a, b) => {
        const [ka, kb] = [orderKey(a), orderKey(b)]
        for (let i = 0; i < 3; i++) {
            if (ka[i] !== kb[i]) {
                return ka[i] < kb[i] ? -1 : 1
            }
        }
        return 0
    })

    // Every set in the order done, as far as that's known.
    const ordered = order.flatMap((id, exerciseOrder) => groups.get(id)!.map((set) => ({ set, exerciseOrder })))

    const placed: Placed[] = []
    let index = 0
    while (index < ordered.length) {
        const known = offset(ordered[index].set)
        if (known !== null) {
            const set = ordered[index].set
            const start = startOffset(set)
            placed.push({
                set,
                exerciseOrder: ordered[index].exerciseOrder,
                at: known,
                estimated: false,
                start: start === null ? null : Math.min(start, known)
            })
            index++
            continue
        }
        // A run of sets without ticks, placed between the ticked sets either
        // side of it, clear of their peaks.
        let end = index
        while (end < ordered.length && offset(ordered[end].set) === null) {
            end++
        }
        const run = ordered.slice(index, end)
        const previousTick = index > 0 ? offset(ordered[index - 1].set) : null
        const lower = previousTick !== null ? previousTick + 30 : 0
        // Before the next set's start, if it has one, else its peak.
        let upper = length
        if (end < ordered.length) {
            const nextStart = startOffset(ordered[end].set)
            const nextEnd = offset(ordered[end].set)
            upper = nextStart !== null ? nextStart - 5 : nextEnd !== null ? nextEnd - 30 : length
        }
        const bounds = new Timeline([{ start: lower, end: Math.max(upper, lower) }])

        // Within it, an exercise keeps to its own segments; the rest share
        // what's outside every segment by how many sets they have.
        const runOrder: string[] = []
        run.forEach(({ set }) => {
            if (!runOrder.includes(set.exercise_id)) {
                runOrder.push(set.exercise_id)
            }
        })
        const windows = new Map<string, Timeline>()
        runOrder.forEach((id) => {
            const own = new Timeline(
                (segmentsByExercise.get(id) ?? [])
                    .map((span) => ({ start: Math.max(span.start, lower), end: Math.min(span.end, upper) }))
                    .filter((span) => spanLength(span) > 0)
            )
            if (own.total > 0) {
                windows.set(id, own)
            }
        })
        const shared = runOrder.filter((id) => !windows.has(id))
        const gaps = bounds.removing(segments.map(([start, end]) => ({ start, end })))
        const free = gaps.total > 0 ? gaps : bounds
        const counts = shared.map((id) => run.filter(({ set }) => set.exercise_id === id).length)
        const total = Math.max(
            counts.reduce((a, b) => a + b, 0),
            1
        )
        let cursor = 0
        shared.forEach((id, i) => {
            const next = cursor + (free.total * counts[i]) / total
            windows.set(id, free.slice(cursor, next))
            cursor = next
        })

        runOrder.forEach((id) => {
            const window = windows.get(id)!
            const runSets = run.filter(({ set }) => set.exercise_id === id)
            runSets.forEach((item, slot) => {
                const from = (window.total * slot) / runSets.length
                const to = (window.total * (slot + 1)) / runSets.length
                const peaks = present(window.slice(from, to).spans.map((s) => highest(smooth, s.start, s.end)))
                const peak = peaks.length ? peaks.reduce((a, b) => (b[1] > a[1] ? b : a)) : null
                const at = window.total > 0 ? peak?.[0] ?? window.real(to) : lower
                placed.push({ set: item.set, exerciseOrder: item.exerciseOrder, at, estimated: true, start: null })
            })
        })
        index = end
    }
    // Ties keep exercise order, then set order.
    return placed
        .map((item, i) => ({ item, i }))
        .sort((a, b) => a.item.at - b.item.at || a.i - b.i)
        .map(({ item }) => item)
}

// MARK: A session's effort

export interface SetEffort {
    set: WorkoutSet
    exerciseName: string
    // The exercise's place in the session, for its colour.
    exerciseOrder: number
    // Its place among every set of the session, from 1.
    number: number
    // When it finished, in seconds from the workout's start, and whether
    // that's from the heart rate rather than a tap.
    at: number
    estimated: boolean
    // When it started, if Start was tapped, and so how long it took.
    start: number | null
    duration: number | null
    // The average heart rate from start to end.
    averageDuring: number | null
    // The highest heart rate around its end, and when.
    peak: number | null
    peakAt: number | null
    // The lowest in the rest before it: where it started from.
    before: number | null
    // How far heart rate fell in the minute after the peak; null when the
    // next set came too soon to tell.
    recovery: number | null
    // Seconds from the set before finishing, of any exercise, to this one
    // starting; without a start, to this one finishing.
    restBefore: number | null
    // The peak as a share of the maximum heart rate.
    intensity: number | null
    zone: Zone | null
    // The set's estimated one-rep max as a share of the exercise's best.
    relativeLoad: number | null
    // How far it climbed from where it started to its peak.
    rise: number | null
    volumeKg: number
}

export interface ExerciseEffort {
    exerciseId: string
    name: string
    order: number
    sets: number
    volumeKg: number
    averagePeak: number | null
    highestPeak: number | null
    averageRise: number | null
    averageRecovery: number | null
    averageRest: number | null
    averageDuration: number | null
}

export interface SessionEffort {
    sets: SetEffort[]
    exercises: ExerciseEffort[]
    maxHeartRate: number
    restingHeartRate: number
    zoneSeconds: Record<Zone, number>
    trainingLoad: number
}

export function computeSessionEffort({
    workout,
    readings: unsorted,
    sets,
    names,
    bestOneRepMax: best,
    maxHeartRate,
    restingHeartRate
}: {
    workout: HealthWorkout
    readings: HeartRateReading[]
    sets: WorkoutSet[]
    names: Record<string, string>
    bestOneRepMax: Record<string, number>
    maxHeartRate: number
    restingHeartRate: number | null
}): SessionEffort {
    const readings = [...unsorted].sort((a, b) => a[0] - b[0])
    const placed = placeSets(sets, names, workout, readings)
    const resting = restingHeartRate ?? USUAL_RESTING

    const efforts: SetEffort[] = placed.map((item, position) => {
        const previous = position > 0 ? placed[position - 1].at : null
        const nextItem = position + 1 < placed.length ? placed[position + 1] : null
        const next = nextItem ? nextItem.start ?? nextItem.at : null
        const { at, start } = item

        // From its start, else up to the halfway point to the set before, to
        // just after its end - heart rate peaks a little after - but not into
        // the next set, so a peak's counted for one set only.
        const lower = start ?? Math.max(at - 45, previous !== null ? (previous + at) / 2 : -Infinity)
        const upper = Math.min(at + 25, nextItem ? nextItem.start ?? (nextItem.at + at) / 2 : Infinity)
        const peakReading = highest(readings, lower, Math.max(upper, at))

        // Where it started from: at the start if it's known, else the lowest
        // in the rest before.
        let before: number | null
        if (start !== null) {
            before = lowest(readings, start - 15, start + 5) ?? nearest(readings, start, 20)?.[1] ?? null
        } else {
            const restFrom = previous !== null ? previous + 15 : at - 150
            before = lowest(readings, restFrom, at - 20)
        }
        const during =
            start !== null ? mean(readings.filter(([s]) => s >= start && s <= at).map(([, bpm]) => bpm)) : null

        let recovery: number | null = null
        if (peakReading && (next === null || next - peakReading[0] > 75)) {
            const after = nearest(readings, peakReading[0] + 60, 10)
            if (after) {
                recovery = peakReading[1] - after[1]
            }
        }

        const estimate = oneRepMax(item.set.weight_kg, item.set.repetitions)
        const exerciseBest = best[item.set.exercise_id]
        const peak = peakReading?.[1] ?? null
        return {
            set: item.set,
            exerciseName: names[item.set.exercise_id] ?? "Exercise",
            exerciseOrder: item.exerciseOrder,
            number: position + 1,
            at,
            estimated: item.estimated,
            start,
            duration: start !== null ? at - start : null,
            averageDuring: during,
            peak,
            peakAt: peakReading?.[0] ?? null,
            before,
            recovery,
            restBefore: previous !== null ? Math.max((start ?? at) - previous, 0) : null,
            intensity: peak !== null ? peak / maxHeartRate : null,
            zone: peak !== null ? zoneOf(peak, maxHeartRate) : null,
            relativeLoad: estimate !== null && exerciseBest ? estimate / exerciseBest : null,
            rise: peak !== null && before !== null ? Math.max(peak - before, 0) : null,
            volumeKg: item.set.repetitions * item.set.weight_kg
        }
    })

    const byExercise = new Map<string, SetEffort[]>()
    efforts.forEach((e) => byExercise.set(e.set.exercise_id, [...(byExercise.get(e.set.exercise_id) ?? []), e]))
    const exercises: ExerciseEffort[] = Array.from(byExercise.entries())
        .map(([id, group]) => {
            const peaks = present(group.map((e) => e.peak))
            return {
                exerciseId: id,
                name: group[0].exerciseName,
                order: group[0].exerciseOrder,
                sets: group.length,
                volumeKg: group.reduce((sum, e) => sum + e.volumeKg, 0),
                averagePeak: mean(peaks),
                highestPeak: peaks.length ? Math.max(...peaks) : null,
                averageRise: mean(present(group.map((e) => e.rise))),
                averageRecovery: mean(present(group.map((e) => e.recovery))),
                averageRest: mean(present(group.map((e) => e.restBefore))),
                averageDuration: mean(present(group.map((e) => e.duration)))
            }
        })
        .sort((a, b) => a.order - b.order)

    return {
        sets: efforts,
        exercises,
        maxHeartRate,
        restingHeartRate: resting,
        zoneSeconds: zoneSeconds(readings, maxHeartRate),
        trainingLoad: readingsImpulse(readings, resting, maxHeartRate)
    }
}

export const hardestSet = (effort: SessionEffort): SetEffort | null =>
    effort.sets.reduce<SetEffort | null>(
        (best, set) => (set.peak !== null && (best === null || set.peak > best.peak!) ? set : best),
        null
    )

export const timedSets = (effort: SessionEffort): SetEffort[] => effort.sets.filter((s) => s.duration !== null)

export const sessionAverage = (effort: SessionEffort, value: (set: SetEffort) => number | null): number | null =>
    mean(present(effort.sets.map(value)))

// MARK: Sessions over time

// A session next to the workout recorded during it: what it cost the heart
// for what was lifted. From the workout's totals, so every session with one
// can be compared without fetching its readings.
export interface SessionLoad {
    session: SessionSummary
    workout: HealthWorkout
    date: number
    minutes: number
    // Training load from the average heart rate.
    trainingLoad: number | null
    averageHeartRate: number | null
    kcalPerMinute: number | null
    // Heartbeats per tonne lifted: lower is the same work for less.
    beatsPerTonne: number | null
    // How tightly packed the sets were.
    setsPerHour: number | null
}

export function sessionLoads(
    sessions: SessionSummary[],
    workouts: HealthWorkout[],
    days: HealthDay[],
    maxHeartRate: number
): SessionLoad[] {
    const bySession = new Map<string, HealthWorkout>()
    workouts.forEach((w) => {
        if (w.session_id && !bySession.has(w.session_id)) {
            bySession.set(w.session_id, w)
        }
    })
    const resting = new Map<string, number>()
    days.forEach((d) => {
        if (d.resting_heart_rate !== null && !resting.has(d.date)) {
            resting.set(d.date, d.resting_heart_rate)
        }
    })
    return sessions
        .flatMap((session) => {
            const workout = bySession.get(session.id)
            if (!workout) {
                return []
            }
            const date = Date.parse(session.workout_time)
            const minutes = workout.duration_seconds / 60
            const rest = resting.get(dayKey(new Date(date))) ?? USUAL_RESTING
            const average = workout.heart_rate_avg
            const energy =
                workout.active_energy_kcal === null
                    ? null
                    : workout.active_energy_kcal + (workout.basal_energy_kcal ?? 0)
            return [
                {
                    session,
                    workout,
                    date,
                    minutes,
                    trainingLoad: average !== null ? impulse(minutes, average, rest, maxHeartRate) : null,
                    averageHeartRate: average,
                    kcalPerMinute: energy !== null && minutes > 0 ? energy / minutes : null,
                    beatsPerTonne:
                        average !== null && session.volume_kg > 0
                            ? (average * minutes) / (session.volume_kg / 1000)
                            : null,
                    setsPerHour: minutes > 0 ? session.sets / (minutes / 60) : null
                }
            ]
        })
        .sort((a, b) => a.date - b.date)
}

// The Monday a time falls in, at midnight local time.
export function weekStart(time: number): number {
    const date = new Date(time)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
    return date.getTime()
}

const addWeeks = (week: number, by: number): number => {
    const date = new Date(week)
    date.setDate(date.getDate() + 7 * by)
    return date.getTime()
}

// Training load week by week, against the four weeks before: more than about
// 1.3 times what's been usual is a sharp step up.
export interface WeeklyLoad {
    week: number
    load: number
    sessions: number
    // The average of the four weeks before, null until there are any.
    usual: number | null
    ratio: number | null
}

export function weeklyLoads(loads: SessionLoad[], now: number = Date.now()): WeeklyLoad[] {
    if (!loads.length) {
        return []
    }
    const byWeek = new Map<number, SessionLoad[]>()
    loads.forEach((l) => byWeek.set(weekStart(l.date), [...(byWeek.get(weekStart(l.date)) ?? []), l]))
    const end = weekStart(Math.max(loads[loads.length - 1].date, now))
    const weeks: WeeklyLoad[] = []
    for (let week = weekStart(loads[0].date); week <= end; week = addWeeks(week, 1)) {
        const these = byWeek.get(week) ?? []
        const previous = weeks.slice(-4).map((w) => w.load)
        const usual = mean(previous)
        const load = present(these.map((l) => l.trainingLoad)).reduce((a, b) => a + b, 0)
        weeks.push({ week, load, sessions: these.length, usual, ratio: usual ? load / usual : null })
    }
    return weeks
}

// MARK: Against last time

// For each of `exerciseIds`, the most recent workout recorded before `before`
// whose session has that exercise in it.
export function previousWorkouts(
    exerciseIds: Set<string>,
    before: number,
    excludingSession: string,
    workouts: HealthWorkout[],
    sets: WorkoutSet[]
): Map<string, HealthWorkout> {
    const exercisesBySession = new Map<string, Set<string>>()
    sets.forEach((s) => {
        const ids = exercisesBySession.get(s.session_id) ?? new Set<string>()
        ids.add(s.exercise_id)
        exercisesBySession.set(s.session_id, ids)
    })
    const earlier = workouts
        .filter((w) => w.session_id && w.session_id !== excludingSession && Date.parse(w.start_time) < before)
        .sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time))
    const found = new Map<string, HealthWorkout>()
    for (const workout of earlier) {
        exercisesBySession.get(workout.session_id!)?.forEach((id) => {
            if (exerciseIds.has(id) && !found.has(id)) {
                found.set(id, workout)
            }
        })
        if (found.size === exerciseIds.size) {
            break
        }
    }
    return found
}

export interface ComparisonRow {
    // The set's number within its exercise.
    index: number
    now: SetEffort | null
    then: SetEffort | null
    peakChange: number | null
    durationChange: number | null
    weightChange: number | null
}

export interface ExerciseComparison {
    exerciseId: string
    name: string
    order: number
    // When it was last done.
    previousDate: number
    rows: ComparisonRow[]
    // Averaged over the sets done both times.
    peakChange: number | null
    durationChange: number | null
    weightChange: number | null
}

// Each exercise of `current` with a previous session in `previous`, keyed by
// exercise, its sets paired by their number.
export function compareWithPrevious(
    current: SessionEffort,
    previous: Map<string, { date: number; effort: SessionEffort }>
): ExerciseComparison[] {
    return current.exercises.flatMap((exercise) => {
        const earlier = previous.get(exercise.exerciseId)
        if (!earlier) {
            return []
        }
        const byIndex = (effort: SessionEffort) => {
            const map = new Map<number, SetEffort>()
            effort.sets
                .filter((s) => s.set.exercise_id === exercise.exerciseId)
                .forEach((s) => {
                    if (!map.has(s.set.index)) {
                        map.set(s.set.index, s)
                    }
                })
            return map
        }
        const now = byIndex(current)
        const then = byIndex(earlier.effort)
        const indices = Array.from(new Set([...Array.from(now.keys()), ...Array.from(then.keys())])).sort(
            (a, b) => a - b
        )
        const rows: ComparisonRow[] = indices.map((index) => {
            const n = now.get(index) ?? null
            const t = then.get(index) ?? null
            return {
                index,
                now: n,
                then: t,
                peakChange: n?.peak != null && t?.peak != null ? n.peak - t.peak : null,
                durationChange: n?.duration != null && t?.duration != null ? n.duration - t.duration : null,
                weightChange: n && t ? n.set.weight_kg - t.set.weight_kg : null
            }
        })
        return [
            {
                exerciseId: exercise.exerciseId,
                name: exercise.name,
                order: exercise.order,
                previousDate: earlier.date,
                rows,
                peakChange: mean(present(rows.map((r) => r.peakChange))),
                durationChange: mean(present(rows.map((r) => r.durationChange))),
                weightChange: mean(present(rows.map((r) => r.weightChange)))
            }
        ]
    })
}

// One line on it: the same or more work for less heart rate is easier.
export function verdict(
    comparison: ExerciseComparison,
    formatWeight: (kg: number) => string
): { text: string; easier: boolean } | null {
    const peak = comparison.peakChange
    if (peak === null) {
        return null
    }
    const weight = comparison.weightChange ?? 0
    const heavier =
        weight > 0.01
            ? `${formatWeight(weight)} heavier`
            : weight < -0.01
            ? `${formatWeight(-weight)} lighter`
            : "the same weight"
    const beats = Math.round(Math.abs(peak))
    if (beats < 2) {
        return { text: `About the same heart rate as last time, at ${heavier}.`, easier: weight >= 0 }
    }
    if (peak < 0) {
        return {
            text: `Peaked ${beats} bpm lower than last time at ${heavier}${
                weight >= 0 ? ": it's getting easier" : ""
            }.`,
            easier: weight >= 0
        }
    }
    return {
        text: `Peaked ${beats} bpm higher than last time at ${heavier}${weight > 0 ? ", which you'd expect" : ""}.`,
        easier: weight > 0
    }
}

// MARK: Fitting

// A straight line through points, and how closely they follow it.
export interface Fit {
    slope: number
    intercept: number
    // Pearson's r, from -1 to 1.
    correlation: number
}

export function fitLine(points: { x: number; y: number }[]): Fit | null {
    if (points.length < 3) {
        return null
    }
    const n = points.length
    const meanX = points.reduce((s, p) => s + p.x, 0) / n
    const meanY = points.reduce((s, p) => s + p.y, 0) / n
    let covariance = 0
    let varianceX = 0
    let varianceY = 0
    points.forEach((p) => {
        covariance += (p.x - meanX) * (p.y - meanY)
        varianceX += (p.x - meanX) ** 2
        varianceY += (p.y - meanY) ** 2
    })
    if (varianceX <= 0 || varianceY <= 0) {
        return null
    }
    const slope = covariance / varianceX
    return { slope, intercept: meanY - slope * meanX, correlation: covariance / Math.sqrt(varianceX * varianceY) }
}

// How strongly, in words.
export function fitStrength(fit: Fit): string {
    const r = Math.abs(fit.correlation)
    return r >= 0.6 ? "strongly" : r >= 0.3 ? "somewhat" : "barely"
}

// A line averaged over the last `window` points, for a trend through noise.
export function movingAverage(values: number[], window: number): number[] {
    return values.map((_, i) => {
        const slice = values.slice(Math.max(0, i - window + 1), i + 1)
        return slice.reduce((a, b) => a + b, 0) / slice.length
    })
}

// Whether a shorter rest meant starting the next set higher.
export function restInsight(timed: SetEffort[]): string | null {
    const points = timed.flatMap((s) =>
        s.restBefore !== null && s.before !== null ? [{ x: s.restBefore, y: s.before }] : []
    )
    const fit = fitLine(points)
    if (!fit || Math.abs(fit.correlation) < 0.3) {
        return null
    }
    const perMinute = Math.round(Math.abs(fit.slope * 60))
    if (perMinute < 1) {
        return null
    }
    return fit.slope < 0
        ? `Each extra minute of rest started your set about ${perMinute} bpm lower.`
        : "Longer rests didn't bring your heart rate down this session; fatigue built up anyway."
}
