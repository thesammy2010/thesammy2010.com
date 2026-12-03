// Apple Health data the TheSammy2010 app sends the API, read back: workouts
// recorded on the watch, linked to the sessions they were recorded during,
// and each day's sleep and measurements. Mirrors the app's HealthModels.swift
// and the API's src/schemas/go_heavier/health.py. Admin-only on the API.
import { API_URL, ApiError } from "../../configs"
import { apiFetch } from "../../auth"
import { EM_DASH } from "./format"
import { dedupeById } from "./pagination"

// [seconds since the workout's start, bpm]
export type HeartRateReading = [number, number]
// [seconds since start, seconds since start, exercise name]
export type WorkoutSegment = [number, number, string]

export type SleepStage = "awake" | "rem" | "core" | "deep"
// [seconds since sleep_start, seconds since sleep_start, stage]
export type SleepStretch = [number, number, SleepStage]

// Ordered from awake down to deep, as a hypnogram stacks them.
export const SLEEP_STAGES: SleepStage[] = ["awake", "rem", "core", "deep"]

export const SLEEP_STAGE_LABELS: Record<SleepStage, string> = {
    awake: "Awake",
    rem: "REM",
    core: "Core",
    deep: "Deep"
}

export interface HealthWorkout {
    // The HealthKit workout's UUID.
    id: string
    session_id: string | null
    session_linked_manually: boolean
    activity_type: string
    start_time: string
    end_time: string
    // Excludes pauses.
    duration_seconds: number
    active_energy_kcal: number | null
    basal_energy_kcal: number | null
    heart_rate_avg: number | null
    heart_rate_min: number | null
    heart_rate_max: number | null
    average_mets: number | null
    // The 1-10 rating given on the watch, and Apple's own estimate.
    effort_score: number | null
    estimated_effort_score: number | null
    indoor: boolean | null
    time_zone: string | null
    source_name: string | null
    device_model: string | null
    // For one recorded with the app's Record button, which exercise each
    // part was spent on.
    segments?: WorkoutSegment[] | null
    created_at: string
    updated_at: string | null
}

export interface HealthWorkoutDetail extends HealthWorkout {
    heart_rate: HeartRateReading[] | null
}

// What Apple Health knows about one day: the night's sleep that ended on it
// and that day's measurements.
export interface HealthDay {
    // The local calendar date, "YYYY-MM-DD". For sleep, the date it was woken
    // up on.
    date: string
    sleep_start: string | null
    sleep_end: string | null
    sleep_core_minutes: number | null
    sleep_deep_minutes: number | null
    sleep_rem_minutes: number | null
    sleep_awake_minutes: number | null
    sleep_in_bed_minutes?: number | null
    sleep_stages?: SleepStretch[] | null
    sleep_heart_rate_avg?: number | null
    sleep_heart_rate_min?: number | null
    sleep_source?: string | null
    resting_heart_rate: number | null
    hrv_sdnn_ms: number | null
    respiratory_rate: number | null
    vo2_max: number | null
    sleeping_wrist_temperature_c: number | null
    body_mass_kg: number | null
    body_fat_pct: number | null
    lean_body_mass_kg: number | null
    steps: number | null
}

export const totalEnergy = (workout: HealthWorkout): number | null =>
    workout.active_energy_kcal === null ? null : workout.active_energy_kcal + (workout.basal_energy_kcal ?? 0)

// Core, deep and REM, without the time awake in between.
export function sleepMinutes(day: HealthDay): number | null {
    const stages = [day.sleep_core_minutes, day.sleep_deep_minutes, day.sleep_rem_minutes].filter(
        (m): m is number => m !== null && m !== undefined
    )
    return stages.length ? stages.reduce((a, b) => a + b, 0) : null
}

export function stageMinutes(day: HealthDay, stage: SleepStage): number | null {
    const value = {
        awake: day.sleep_awake_minutes,
        rem: day.sleep_rem_minutes,
        core: day.sleep_core_minutes,
        deep: day.sleep_deep_minutes
    }[stage]
    return value ?? null
}

// Asleep as a share of the time from falling asleep to waking.
export function sleepEfficiency(day: HealthDay): number | null {
    const asleep = sleepMinutes(day)
    if (!asleep) {
        return null
    }
    return asleep / (asleep + (day.sleep_awake_minutes ?? 0))
}

// The "YYYY-MM-DD" a time falls on, in this browser's time zone: the
// HealthDay a session took place on.
export function dayKey(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Midday on a HealthDay's date, so it sits in the middle of its day on a chart.
export function dayDate(key: string): Date {
    const [year, month, day] = key.split("-").map(Number)
    return new Date(year, month - 1, day, 12)
}

const mean = (values: number[]): number | null =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

export interface SleepSummary {
    nights: number
    averageAsleep: number | null
    averageStages: Record<SleepStage, number | null>
    averageEfficiency: number | null
}

// The last `count` nights with any sleep, from days oldest first.
export function sleepSummary(days: HealthDay[], count: number): SleepSummary {
    const nights = days.filter((day) => sleepMinutes(day) !== null).slice(-count)
    const pick = (value: (day: HealthDay) => number | null) =>
        mean(nights.map(value).filter((v): v is number => v !== null))
    return {
        nights: nights.length,
        averageAsleep: pick(sleepMinutes),
        averageStages: {
            awake: pick((d) => stageMinutes(d, "awake")),
            rem: pick((d) => stageMinutes(d, "rem")),
            core: pick((d) => stageMinutes(d, "core")),
            deep: pick((d) => stageMinutes(d, "deep"))
        },
        averageEfficiency: pick(sleepEfficiency)
    }
}

// Times awake between falling asleep and waking for good.
export function wakings(stages: SleepStretch[]): number {
    return stages.slice(1, -1).filter((stretch) => stretch[2] === "awake").length
}

// Heart rate during each exercise of a recorded workout.
export interface SegmentHeartRate {
    start: number
    end: number
    name: string
    average: number | null
    max: number | null
    // Its place in the workout, for its colour.
    index: number
}

export function segmentHeartRates(segments: WorkoutSegment[], readings: HeartRateReading[]): SegmentHeartRate[] {
    return segments.map(([start, end, name], index) => {
        const during = readings.filter(([s]) => s >= start && s <= end).map(([, bpm]) => bpm)
        return {
            start,
            end,
            name,
            average: mean(during),
            max: during.length ? Math.max(...during) : null,
            index
        }
    })
}

// Exercises cycle through these, so neighbours differ; each is a
// --health-exercise-N token in theme.css.
export const EXERCISE_COLOURS = 6
export const exerciseColour = (order: number): string => `var(--health-exercise-${order % EXERCISE_COLOURS})`

// MARK: Formatting

// "7h 12m", or "45m" under an hour.
export function formatMinutes(minutes: number | null | undefined): string {
    if (minutes === null || minutes === undefined) {
        return EM_DASH
    }
    const total = Math.round(minutes)
    const hours = Math.floor(total / 60)
    const rest = total % 60
    return hours > 0 ? `${hours}h ${String(rest).padStart(2, "0")}m` : `${rest}m`
}

export const formatSeconds = (seconds: number | null | undefined): string =>
    seconds === null || seconds === undefined ? EM_DASH : formatMinutes(seconds / 60)

const unit = (suffix: string) => (value: number | null | undefined) =>
    value === null || value === undefined ? EM_DASH : `${Math.round(value)} ${suffix}`

export const formatBpm = unit("bpm")
export const formatKcal = unit("kcal")
export const formatMs = unit("ms")

export const formatPercent = (share: number | null | undefined): string =>
    share === null || share === undefined ? EM_DASH : `${Math.round(share * 100)}%`

// "2:10", for a rest or a set's length.
export function formatClockDuration(seconds: number | null | undefined): string {
    if (seconds === null || seconds === undefined) {
        return EM_DASH
    }
    const total = Math.round(seconds)
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

// "23:14"
export function formatClock(value: string | null | undefined): string {
    if (!value) {
        return EM_DASH
    }
    return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
}

// "Tue 25 Nov" for a HealthDay's date.
export const formatDayKey = (key: string): string =>
    dayDate(key).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })

// MARK: Requests

const MAX_PAGES = 200

async function get<T>(path: string, fallback: string): Promise<T> {
    const response = await apiFetch(`${API_URL}/go-heavier/health${path}`)
    if (!response.ok) {
        throw new ApiError(response.status, fallback)
    }
    return response.json()
}

// Every page, oldest first as the API lists them; an empty page is the end.
async function allPages<T>(path: string, fallback: string): Promise<T[]> {
    const all: T[] = []
    for (let page = 1; page <= MAX_PAGES; page++) {
        const items = await get<T[]>(`${path}?page=${page}`, fallback)
        if (!items.length) {
            break
        }
        all.push(...items)
    }
    return all
}

export const fetchHealthWorkouts = async (): Promise<HealthWorkout[]> =>
    dedupeById(await allPages<HealthWorkout>("/workouts", "Failed to load Health workouts"))

export const fetchHealthWorkout = (id: string): Promise<HealthWorkoutDetail> =>
    get<HealthWorkoutDetail>(`/workouts/${id}`, "Failed to load the workout")

// Days have no id of their own, so a page walk's overlap is deduped on the date.
export async function fetchHealthDays(): Promise<HealthDay[]> {
    const days = await allPages<HealthDay>("/days", "Failed to load Health days")
    const seen = new Set<string>()
    return days.filter((day) => !seen.has(day.date) && seen.add(day.date) !== undefined)
}
