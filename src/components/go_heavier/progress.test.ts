import { HealthWorkout, HeartRateReading } from "./health"
import {
    averageRestBySession,
    beaten,
    heartSummary,
    lastTimeByExercise,
    liftBests,
    recentRecords,
    recordsInSession,
    suggestionItem,
    workoutSuggestions
} from "./progress"
import { SessionSummary } from "./sessions"
import { WorkoutSet } from "./sets"

const NOW = Date.parse("2026-12-12T09:00:00Z")
const DAY = 86_400_000

const session = (id: string, daysAgo: number): SessionSummary => ({
    id,
    workout_time: new Date(NOW - daysAgo * DAY).toISOString(),
    location_id: "l",
    location: "Gym",
    sets: 0,
    exercises: 0,
    repetitions: 0,
    volume_kg: 0,
    heaviest_weight_kg: null
})

const set = (
    sessionId: string,
    exercise: string,
    reps: number,
    weight: number,
    index = 1,
    started?: number,
    ended?: number
): WorkoutSet => ({
    id: `${sessionId}-${exercise}-${index}`,
    session_id: sessionId,
    exercise_id: exercise,
    index,
    repetitions: reps,
    weight_kg: weight,
    bar_weight_kg: null,
    supplementary_weight_kg: null,
    notes: null,
    created_at: new Date(NOW + index * 60_000).toISOString(),
    updated_at: null,
    started_at: started === undefined ? null : new Date(NOW + started * 1000).toISOString(),
    completed_at: ended === undefined ? null : new Date(NOW + ended * 1000).toISOString()
})

describe("records", () => {
    const bests = liftBests([set("a", "squat", 5, 100)]).get("squat")

    it("counts a heavier weight first", () => {
        expect(beaten(bests, 102.5, 1)).toEqual({ kind: "heaviest", weightKg: 102.5, was: 100 })
    })

    it("counts more reps at the same weight as a better estimate", () => {
        expect(beaten(bests, 100, 6)).toMatchObject({ kind: "oneRepMax", estimate: 120 })
    })

    it("doesn't count matching a best, the first time, or no weight", () => {
        expect(beaten(bests, 100, 5)).toBeNull()
        expect(beaten(undefined, 100, 5)).toBeNull()
        expect(beaten(bests, -10, 20)).toBeNull()
    })

    it("marks a session's records against what came before only", () => {
        const sessions = [session("old", 7), session("today", 0), session("later", -3)]
        const today = [set("today", "squat", 5, 105, 1), set("today", "squat", 5, 105, 2), set("today", "bench", 5, 80)]
        const history = [set("old", "squat", 5, 100), set("later", "squat", 5, 140), ...today]

        const records = recordsInSession(today, NOW, history, sessions)

        expect(Array.from(records.keys())).toEqual(["today-squat-1"])
    })

    it("lists recent records newest first", () => {
        const sessions = [session("a", 40), session("b", 10), session("c", 2)]
        const sets = [set("a", "squat", 5, 100), set("b", "squat", 5, 105), set("c", "squat", 5, 110)]

        const found = recentRecords(sets, sessions, NOW - 30 * DAY)

        expect(found.map((f) => f.session.id)).toEqual(["c", "b"])
    })
})

describe("last time and rests", () => {
    it("takes the latest session's sets in order", () => {
        const sessions = [session("a", 7), session("b", 2)]
        const last = lastTimeByExercise(
            [set("a", "squat", 5, 90), set("b", "squat", 6, 100, 2), set("b", "squat", 8, 100, 1)],
            sessions
        ).get("squat")

        expect(last?.sets.map((s) => s.repetitions)).toEqual([8, 6])
    })

    it("averages rests from the set before, leaving out long breaks", () => {
        const sets = [
            set("s", "squat", 5, 100, 1, 0, 30),
            set("s", "squat", 5, 100, 2, 150, 180),
            set("s", "curl", 10, 12, 1, 240, 270),
            set("s", "curl", 10, 12, 2, 1470, 1500)
        ]

        expect(averageRestBySession(sets).get("s")).toBe(90)
    })
})

describe("suggestions", () => {
    const sessions = [session("legs", 7), session("push", 2), session("pull", 1)]
    const sets = [
        set("legs", "squat", 10, 100, 1),
        set("legs", "squat", 10, 100, 2),
        set("legs", "lunge", 8, 20, 3),
        set("push", "bench", 6, 80, 1),
        set("push", "press", 8, 40, 2),
        set("pull", "row", 10, 60, 1),
        set("pull", "curl", 12, 12, 2)
    ]
    const names = new Map([["squat", "Squat"], ["lunge", "Lunge"]])

    it("offers the workout longest since it was done, never the last one", () => {
        const suggestions = workoutSuggestions(sessions, sets, names, NOW)

        expect(suggestions.map((s) => s.basedOn.id)).toEqual(["legs", "push"])
        expect(suggestions[0].items.map((i) => i.exerciseId)).toEqual(["squat", "lunge"])
    })

    it("goes heavier once every set hit the reps, else adds a rep", () => {
        const [squat, lunge] = workoutSuggestions(sessions, sets, names, NOW)[0].items

        expect(squat).toMatchObject({ step: "heavier", weightKg: 102.5, repetitions: 8, sets: 2 })
        expect(lunge).toMatchObject({ step: "moreReps", weightKg: 20, repetitions: 9 })
    })

    it("goes up in smaller steps for light weights", () => {
        expect(suggestionItem("curl", "Curl", { date: NOW, sets: [set("s", "curl", 12, 12)] })?.weightKg).toBe(13)
    })
})

describe("heart summary", () => {
    const workout = { heart_rate_avg: null, heart_rate_max: null, duration_seconds: 600, active_energy_kcal: 90 } as HealthWorkout

    it("counts time in zone four and up, a gap for a minute at most", () => {
        const readings: HeartRateReading[] = [
            [0, 120],
            [30, 165],
            [60, 170],
            [90, 130],
            [100, 180],
            [700, 180]
        ]

        expect(heartSummary(workout, readings, 200).hardSeconds).toBe(60 + 60)
    })

    it("falls back to the readings for the average and peak", () => {
        const summary = heartSummary(workout, [[0, 100], [10, 140]], 200)

        expect(summary).toMatchObject({ average: 120, peak: 140 })
    })
})
