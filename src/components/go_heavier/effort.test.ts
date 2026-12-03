import {
    compareWithPrevious,
    computeSessionEffort,
    FALLBACK_MAX_HEART_RATE,
    fitLine,
    impulse,
    oneRepMax,
    placeSets,
    previousWorkouts,
    resolveMaxHeartRate,
    sessionLoads,
    Timeline,
    timedSets,
    verdict,
    weeklyLoads,
    zoneOf
} from "./effort"
import {
    HealthDay,
    HealthWorkout,
    HeartRateReading,
    sleepEfficiency,
    sleepMinutes,
    sleepSummary,
    wakings
} from "./health"
import { SessionSummary } from "./sessions"
import { WorkoutSet } from "./sets"
import { exerciseRecords, exerciseSessions, repRange, trainingWeek } from "./training"

const start = 1_000_000_000
const iso = (ms: number) => new Date(ms).toISOString()
const at = (seconds: number) => iso(start + seconds * 1000)

function healthWorkout({
    length = 400,
    segments = null,
    session = "s",
    id = "w",
    daysAgo = 0,
    max = 170
}: {
    length?: number
    segments?: [number, number, string][] | null
    session?: string | null
    id?: string
    daysAgo?: number
    max?: number | null
} = {}): HealthWorkout {
    const begin = start - daysAgo * 86_400_000
    return {
        id,
        session_id: session,
        session_linked_manually: false,
        activity_type: "traditionalStrengthTraining",
        start_time: iso(begin),
        end_time: iso(begin + length * 1000),
        duration_seconds: length,
        active_energy_kcal: 100,
        basal_energy_kcal: 20,
        heart_rate_avg: 120,
        heart_rate_min: 80,
        heart_rate_max: max,
        average_mets: null,
        effort_score: null,
        estimated_effort_score: null,
        indoor: true,
        time_zone: null,
        source_name: null,
        device_model: null,
        segments,
        created_at: iso(start),
        updated_at: null
    }
}

function set(
    id: string,
    exercise: string,
    index: number,
    {
        weight = 60,
        reps = 8,
        created = 0,
        started,
        completed,
        session = "s"
    }: { weight?: number; reps?: number; created?: number; started?: number; completed?: number; session?: string } = {}
): WorkoutSet {
    return {
        id,
        session_id: session,
        exercise_id: exercise,
        index,
        repetitions: reps,
        weight_kg: weight,
        bar_weight_kg: null,
        supplementary_weight_kg: null,
        notes: null,
        created_at: iso(created * 1000),
        updated_at: null,
        started_at: started === undefined ? null : at(started),
        completed_at: completed === undefined ? null : at(completed)
    }
}

// 100 bpm resting, climbing to a peak of `height` at each of `peaks` over the
// 30 seconds before it and falling back over the 60 after.
function readings(peaks: number[], { length = 400, height = 150 } = {}): HeartRateReading[] {
    const result: HeartRateReading[] = []
    for (let second = 0; second <= length; second += 5) {
        const bump = Math.max(
            0,
            ...peaks.map((peak) => {
                const distance = second - peak
                if (distance <= 0 && distance > -30) {
                    return (height - 100) * (1 + distance / 30)
                }
                if (distance > 0 && distance < 60) {
                    return (height - 100) * (1 - distance / 60)
                }
                return 0
            })
        )
        result.push([second, 100 + bump])
    }
    return result
}

const bench = { bench: "Bench" }

describe("a timeline", () => {
    it("cuts across spans", () => {
        const timeline = new Timeline([
            { start: 0, end: 100 },
            { start: 200, end: 300 }
        ])
        expect(timeline.total).toBe(200)
        expect(timeline.real(150)).toBe(250)
        expect(timeline.slice(50, 150).spans).toEqual([
            { start: 50, end: 100 },
            { start: 200, end: 250 }
        ])
    })

    it("removes what's covered", () => {
        const gaps = new Timeline([{ start: 0, end: 400 }]).removing([{ start: 100, end: 200 }])
        expect(gaps.spans).toEqual([
            { start: 0, end: 100 },
            { start: 200, end: 400 }
        ])
    })
})

describe("placing sets", () => {
    it("places a ticked set at its tick", () => {
        const placed = placeSets([set("a", "bench", 1, { completed: 123 })], bench, healthWorkout(), readings([80]))
        expect(placed.map((p) => p.at)).toEqual([123])
        expect(placed.map((p) => p.estimated)).toEqual([false])
    })

    it("places unticked sets at their heart rate peaks", () => {
        const placed = placeSets(
            [
                set("b1", "bench", 1, { created: 0 }),
                set("b2", "bench", 2, { created: 1 }),
                set("s1", "squat", 1, { created: 2 }),
                set("s2", "squat", 2, { created: 3 })
            ],
            { bench: "Bench", squat: "Squat" },
            healthWorkout(),
            readings([80, 180, 280, 380])
        )
        expect(placed.map((p) => p.set.id)).toEqual(["b1", "b2", "s1", "s2"])
        placed.forEach((p, i) => {
            expect(Math.abs(p.at - [80, 180, 280, 380][i])).toBeLessThanOrEqual(10)
            expect(p.estimated).toBe(true)
        })
    })

    it("puts an unticked set between the ticked ones around it", () => {
        const placed = placeSets(
            [set("a", "bench", 1, { completed: 100 }), set("b", "bench", 2), set("c", "bench", 3, { completed: 300 })],
            bench,
            healthWorkout(),
            readings([100, 200, 300])
        )
        expect(placed.map((p) => p.set.id)).toEqual(["a", "b", "c"])
        expect(Math.abs(placed[1].at - 200)).toBeLessThanOrEqual(10)
    })

    it("holds an exercise's sets to its segment", () => {
        const placed = placeSets(
            [set("b1", "bench", 1), set("b2", "bench", 2)],
            bench,
            healthWorkout({ segments: [[200, 400, "Bench"]] }),
            readings([50, 280, 360])
        )
        expect(Math.abs(placed[0].at - 280)).toBeLessThanOrEqual(10)
        expect(Math.abs(placed[1].at - 360)).toBeLessThanOrEqual(10)
    })

    it("follows segments, not upload order", () => {
        const placed = placeSets(
            [set("b1", "bench", 1, { created: 0 }), set("s1", "squat", 1, { created: 1 })],
            { bench: "Bench", squat: "Squat" },
            healthWorkout({
                segments: [
                    [0, 200, "Squat"],
                    [200, 400, "Bench"]
                ]
            }),
            readings([100, 300])
        )
        expect(placed.map((p) => p.set.id)).toEqual(["s1", "b1"])
    })

    it("keeps an untimed set before the next set's start", () => {
        const low = readings([100, 190])
        const high = readings([240], { height: 170 })
        const combined = low.map(([s, bpm], i): HeartRateReading => [s, Math.max(bpm, high[i][1])])
        const placed = placeSets(
            [
                set("a", "bench", 1, { completed: 100 }),
                set("b", "bench", 2),
                set("c", "bench", 3, { started: 200, completed: 300 })
            ],
            bench,
            healthWorkout(),
            combined
        )
        expect(Math.abs(placed[1].at - 190)).toBeLessThanOrEqual(10)
        expect(placed[2].start).toBe(200)
    })
})

describe("each set's effort", () => {
    it("measures peak, climb, rest and recovery", () => {
        const effort = computeSessionEffort({
            workout: healthWorkout({ length: 600 }),
            readings: readings([100, 300], { length: 600, height: 160 }),
            sets: [
                set("a", "bench", 1, { weight: 60, reps: 10, completed: 100 }),
                set("b", "bench", 2, { weight: 75, reps: 1, completed: 300 })
            ],
            names: bench,
            bestOneRepMax: { bench: 80 },
            maxHeartRate: 200,
            restingHeartRate: 60
        })
        const second = effort.sets[1]
        expect(second.peak).toBe(160)
        expect(second.before).toBe(100)
        expect(second.rise).toBe(60)
        expect(second.restBefore).toBe(200)
        // Back down to 100 a minute after the peak.
        expect(second.recovery).toBe(60)
        expect(second.intensity).toBe(0.8)
        expect(second.zone).toBe(4)
        expect(second.relativeLoad).toBeCloseTo(75 / 80, 3)
        expect(effort.sets[0].restBefore).toBeNull()
        // 60 × (1 + 10/30) = 80: the best.
        expect(effort.sets[0].relativeLoad).toBeCloseTo(1, 3)
        expect(effort.exercises.map((e) => e.sets)).toEqual([2])
        expect(effort.trainingLoad).toBeGreaterThan(0)
        expect(Object.values(effort.zoneSeconds).reduce((a, b) => a + b, 0)).toBeCloseTo(600, 0)
    })

    it("has no recovery when the next set came too soon", () => {
        const effort = computeSessionEffort({
            workout: healthWorkout(),
            readings: readings([100, 150]),
            sets: [set("a", "bench", 1, { completed: 100 }), set("b", "bench", 2, { completed: 150 })],
            names: bench,
            bestOneRepMax: {},
            maxHeartRate: 190,
            restingHeartRate: null
        })
        expect(effort.sets[0].recovery).toBeNull()
    })

    it("measures a timed set from its start", () => {
        const effort = computeSessionEffort({
            workout: healthWorkout(),
            readings: readings([100, 200]),
            sets: [
                set("a", "bench", 1, { started: 60, completed: 100 }),
                set("b", "bench", 2, { started: 170, completed: 200 })
            ],
            names: bench,
            bestOneRepMax: {},
            maxHeartRate: 190,
            restingHeartRate: null
        })
        const second = effort.sets[1]
        expect(second.start).toBe(170)
        expect(second.duration).toBe(30)
        // From the first finishing to the second starting, not end to end.
        expect(second.restBefore).toBe(70)
        expect(second.before).toBe(100)
        expect(second.peak).toBe(150)
        expect(second.averageDuring).toBeCloseTo(125, 1)
        expect(timedSets(effort).reduce((sum, s) => sum + s.duration!, 0)).toBe(70)
        expect(effort.sets.some((s) => s.estimated)).toBe(false)
    })
})

describe("zones, load and max", () => {
    it("splits zones as shares of the max", () => {
        expect(zoneOf(100, 200)).toBe(1)
        expect(zoneOf(120, 200)).toBe(2)
        expect(zoneOf(159, 200)).toBe(3)
        expect(zoneOf(160, 200)).toBe(4)
        expect(zoneOf(195, 200)).toBe(5)
    })

    it("grows training load faster than heart rate", () => {
        const easy = impulse(60, 110, 60, 190)
        const hard = impulse(60, 160, 60, 190)
        expect(impulse(60, 60, 60, 190)).toBe(0)
        expect(hard / easy).toBeGreaterThan(160 / 110)
    })

    it("takes the highest real max heart rate", () => {
        const spiky = healthWorkout({ id: "x", session: null, max: 240 })
        expect(resolveMaxHeartRate(0, [healthWorkout(), spiky]).bpm).toBe(170)
        expect(resolveMaxHeartRate(185, [healthWorkout()]).bpm).toBe(185)
        expect(resolveMaxHeartRate(0, []).bpm).toBe(FALLBACK_MAX_HEART_RATE)
    })

    it("estimates a one-rep max", () => {
        expect(oneRepMax(100, 1)).toBe(100)
        expect(oneRepMax(90, 3)).toBeCloseTo(99, 3)
        expect(oneRepMax(-10, 8)).toBeNull()
    })

    it("fits a line", () => {
        const fit = fitLine([
            { x: 1, y: 2 },
            { x: 2, y: 4 },
            { x: 3, y: 6.1 }
        ])!
        expect(fit.slope).toBeCloseTo(2.05, 2)
        expect(fit.correlation).toBeGreaterThan(0.99)
        expect(
            fitLine([
                { x: 1, y: 2 },
                { x: 1, y: 3 },
                { x: 1, y: 4 }
            ])
        ).toBeNull()
    })
})

const session = (id: string, time: number, volume = 6000, sets = 20): SessionSummary => ({
    id,
    workout_time: iso(time),
    location_id: "l",
    location: "Gym",
    sets,
    exercises: 4,
    repetitions: 160,
    volume_kg: volume,
    heaviest_weight_kg: 100
})

describe("sessions over time", () => {
    it("compares work to heart", () => {
        const [load] = sessionLoads([session("s", start)], [healthWorkout({ length: 3600 })], [], 190)
        // 120 bpm for 60 minutes over 6 tonnes.
        expect(load.beatsPerTonne).toBeCloseTo(1200, 3)
        expect(load.setsPerHour).toBeCloseTo(20, 3)
        expect(load.kcalPerMinute).toBeCloseTo(2, 3)
    })

    it("compares each week with the four before", () => {
        const loads = sessionLoads(
            [session("a", start), session("b", start + 7 * 86_400_000)],
            [healthWorkout({ session: "a" }), healthWorkout({ id: "w2", session: "b" })],
            [],
            190
        )
        const weeks = weeklyLoads(loads, start + 7 * 86_400_000)
        expect(weeks).toHaveLength(2)
        expect(weeks[0].usual).toBeNull()
        expect(weeks[1].ratio).toBeCloseTo(1, 5)
    })
})

describe("against last time", () => {
    it("picks the latest earlier session with the exercise", () => {
        const picks = previousWorkouts(
            new Set(["bench", "squat"]),
            start,
            "s",
            [
                healthWorkout({ session: "s1", id: "w1", daysAgo: 7 }),
                healthWorkout({ session: "s2", id: "w2", daysAgo: 3 }),
                healthWorkout({ session: "s3", id: "w3", daysAgo: -3 }),
                healthWorkout()
            ],
            [
                set("1", "bench", 1, { session: "s1" }),
                set("2", "squat", 1, { session: "s1" }),
                set("3", "bench", 1, { session: "s2" }),
                set("4", "squat", 1, { session: "s3" })
            ]
        )
        expect(picks.get("bench")?.id).toBe("w2")
        expect(picks.get("squat")?.id).toBe("w1")
    })

    it("pairs sets by their number", () => {
        const effort = (height: number, weight: number, count: number) =>
            computeSessionEffort({
                workout: healthWorkout(),
                readings: readings([100, 200, 300], { height }),
                sets: Array.from({ length: count }, (_, i) =>
                    set(String(i + 1), "bench", i + 1, {
                        weight,
                        started: (i + 1) * 100 - 30,
                        completed: (i + 1) * 100
                    })
                ),
                names: bench,
                bestOneRepMax: {},
                maxHeartRate: 190,
                restingHeartRate: null
            })
        const [comparison] = compareWithPrevious(
            effort(145, 62.5, 3),
            new Map([["bench", { date: start, effort: effort(150, 60, 2) }]])
        )
        expect(comparison.rows.map((r) => r.index)).toEqual([1, 2, 3])
        expect(comparison.rows[2].then).toBeNull()
        expect(comparison.peakChange).toBeCloseTo(-5, 2)
        expect(comparison.weightChange).toBeCloseTo(2.5, 2)
        expect(comparison.durationChange).toBe(0)
        expect(verdict(comparison, (kg) => `${kg} kg`)?.easier).toBe(true)
    })

    it("has no comparison without a previous session", () => {
        const effort = computeSessionEffort({
            workout: healthWorkout(),
            readings: readings([100]),
            sets: [set("a", "bench", 1, { completed: 100 })],
            names: bench,
            bestOneRepMax: {},
            maxHeartRate: 190,
            restingHeartRate: null
        })
        expect(compareWithPrevious(effort, new Map())).toEqual([])
    })
})

describe("the training week", () => {
    it("keeps a streak through an empty current week", () => {
        // A Monday, with sessions in each of the three weeks before.
        const monday = new Date(2026, 0, 5, 1).getTime()
        const sessions = [-1, -8, -15].map((days) => session(String(days), monday + days * 86_400_000, 1000, 10))
        const week = trainingWeek(sessions, monday)
        expect(week.streak).toBe(3)
        expect(week.sessions).toBe(0)
        expect(week.lastWeekSessions).toBe(1)
        expect(week.days).toHaveLength(7)
        expect(week.recentVolumes).toHaveLength(12)
        expect(week.recentVolumes[11].volumeKg).toBe(0)
        expect(week.recentVolumes[10].volumeKg).toBe(1000)
    })
})

describe("an exercise's history", () => {
    const sessions = [
        session("a", Date.parse("2026-01-01T10:00:00Z")),
        session("b", Date.parse("2026-02-01T10:00:00Z"))
    ]
    const sets = [
        set("1", "bench", 1, { session: "a", reps: 5, weight: 80 }),
        set("2", "bench", 2, { session: "a", reps: 12, weight: 50 }),
        set("3", "bench", 1, { session: "b", reps: 5, weight: 80 }),
        set("4", "bench", 1, { session: "gone", reps: 1, weight: 200 })
    ]

    it("totals each session oldest first, without sets whose session is gone", () => {
        const history = exerciseSessions("bench", sets, sessions)
        expect(history.map((h) => h.sessionId)).toEqual(["a", "b"])
        expect(history.map((h) => h.volumeKg)).toEqual([5 * 80 + 12 * 50, 400])
    })

    it("keeps the first time each best was reached", () => {
        const records = exerciseRecords("bench", sets, sessions, (kg) => `${kg} kg`)
        expect(records.heaviest?.value).toBe(80)
        expect(records.heaviest?.date).toBe(Date.parse("2026-01-01T10:00:00Z"))
        expect(records.reps?.value).toBe(12)
        expect(records.volume?.value).toBe(5 * 80 + 12 * 50)
    })

    it("sorts sets into rep ranges", () => {
        expect([1, 5, 6, 12, 13].map(repRange)).toEqual([
            "strength",
            "strength",
            "hypertrophy",
            "hypertrophy",
            "endurance"
        ])
    })
})

describe("sleep", () => {
    const night = (date: string, core: number, deep: number, rem: number, awake: number): HealthDay => ({
        date,
        sleep_start: null,
        sleep_end: null,
        sleep_core_minutes: core,
        sleep_deep_minutes: deep,
        sleep_rem_minutes: rem,
        sleep_awake_minutes: awake,
        resting_heart_rate: null,
        hrv_sdnn_ms: null,
        respiratory_rate: null,
        vo2_max: null,
        sleeping_wrist_temperature_c: null,
        body_mass_kg: null,
        body_fat_pct: null,
        lean_body_mass_kg: null,
        steps: null
    })

    it("counts asleep without the time awake", () => {
        const day = night("2026-11-25", 240, 60, 90, 30)
        expect(sleepMinutes(day)).toBe(390)
        expect(sleepEfficiency(day)).toBeCloseTo(390 / 420, 5)
    })

    it("averages the last nights", () => {
        const summary = sleepSummary(
            [night("1", 200, 60, 60, 0), night("2", 300, 60, 60, 0), night("3", 400, 60, 60, 0)],
            2
        )
        expect(summary.nights).toBe(2)
        expect(summary.averageAsleep).toBe(470)
    })

    it("counts wakings between falling asleep and waking for good", () => {
        expect(
            wakings([
                [0, 10, "awake"],
                [10, 100, "core"],
                [100, 110, "awake"],
                [110, 200, "deep"],
                [200, 210, "awake"]
            ])
        ).toBe(1)
    })
})
