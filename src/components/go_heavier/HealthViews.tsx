import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"

import { canAccess } from "../../roles"
import { Card, HEALTH_ROUTE, Metric } from "./HealthPage"
import Plot, { niceTicks } from "./Plot"
import {
    dayKey,
    exerciseColour,
    fetchHealthDays,
    fetchHealthWorkout,
    fetchHealthWorkouts,
    formatBpm,
    formatClock,
    formatKcal,
    formatMinutes,
    formatSeconds,
    HealthDay,
    HealthWorkout,
    HeartRateReading,
    SegmentHeartRate,
    segmentHeartRates,
    SLEEP_STAGE_LABELS,
    SLEEP_STAGES,
    SleepStage,
    SleepStretch,
    sleepMinutes,
    stageMinutes,
    totalEnergy
} from "./health"

export const stageColour = (stage: SleepStage): string => `var(--health-sleep-${stage})`

// A night's stages as one bar, without when each came.
export function StageBar({ day }: { day: HealthDay }) {
    const parts = SLEEP_STAGES.map((stage) => ({ stage, minutes: stageMinutes(day, stage) ?? 0 }))
    const total = parts.reduce((sum, p) => sum + p.minutes, 0)
    if (!total) {
        return null
    }
    return (
        <div className="sleep-bar" role="img" aria-label="Time in each stage of sleep">
            {parts.map((p) => (
                <span
                    key={p.stage}
                    style={{ width: `${(p.minutes / total) * 100}%`, background: stageColour(p.stage) }}
                />
            ))}
        </div>
    )
}

export function StageLegend({ day }: { day: HealthDay }) {
    return (
        <div className="health-legend">
            {SLEEP_STAGES.map((stage) => (
                <span key={stage}>
                    <i className="health-swatch" style={{ background: stageColour(stage) }} />
                    {SLEEP_STAGE_LABELS[stage]} {formatMinutes(stageMinutes(day, stage))}
                </span>
            ))}
        </div>
    )
}

// The night stage by stage, awake at the top down to deep, as the Health
// app draws it.
export function Hypnogram({ stages, start, height = 150 }: { stages: SleepStretch[]; start: string; height?: number }) {
    const end = Math.max(...stages.map(([, e]) => e))
    const rowHeight = 100 / SLEEP_STAGES.length
    const startTime = Date.parse(start)
    const clock = (seconds: number) =>
        new Date(startTime + seconds * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    return (
        <div className="hypnogram" style={{ height }} role="img" aria-label="Stages of sleep through the night">
            <div className="hypnogram-rows">
                {SLEEP_STAGES.map((stage, row) => (
                    <span key={stage} className="hypnogram-row-label" style={{ top: `${(row + 0.5) * rowHeight}%` }}>
                        {SLEEP_STAGE_LABELS[stage]}
                    </span>
                ))}
            </div>
            <div className="hypnogram-plot">
                {stages.map(([from, to, stage], i) => (
                    <span
                        key={i}
                        style={{
                            left: `${(from / end) * 100}%`,
                            width: `max(${((to - from) / end) * 100}%, 2px)`,
                            top: `${SLEEP_STAGES.indexOf(stage) * rowHeight + rowHeight * 0.15}%`,
                            height: `${rowHeight * 0.7}%`,
                            background: stageColour(stage)
                        }}
                    />
                ))}
            </div>
            <div className="hypnogram-times">
                <span>{clock(0)}</span>
                <span>{clock(end / 2)}</span>
                <span>{clock(end)}</span>
            </div>
        </div>
    )
}

// "12m", for a minutes axis.
const minuteTicks = (seconds: number) => niceTicks(0, seconds / 60, 6, (m) => `${m}m`)

// A workout's heart rate across it, with each exercise of one recorded with
// the app shaded behind, in that exercise's colour.
export function HeartRateChart({
    readings,
    segments = [],
    height = 180
}: {
    readings: HeartRateReading[]
    segments?: SegmentHeartRate[]
    height?: number
}) {
    const rates = readings.map(([, bpm]) => bpm)
    const low = rates.length ? Math.floor(Math.min(...rates) / 10) * 10 - 10 : 40
    const high = rates.length ? Math.ceil(Math.max(...rates) / 10) * 10 + 10 : 180
    const last = readings.length ? readings[readings.length - 1][0] / 60 : 1
    return (
        <Plot
            label="Heart rate through the workout"
            height={height}
            x={[0, last]}
            y={[low, high]}
            yTicks={niceTicks(low, high, 4, String)}
            xTicks={minuteTicks(last * 60)}
            marks={[
                ...segments.map((part) => ({
                    kind: "rect" as const,
                    x0: part.start / 60,
                    x1: part.end / 60,
                    y0: low,
                    y1: high,
                    colour: exerciseColour(part.index)
                })),
                {
                    kind: "line" as const,
                    points: readings.map(([s, bpm]): [number, number] => [s / 60, bpm]),
                    colour: "var(--health-heart)"
                }
            ]}
            pick={(minute) => {
                if (!readings.length) {
                    return null
                }
                const nearest = readings.reduce((best, r) =>
                    Math.abs(r[0] / 60 - minute) < Math.abs(best[0] / 60 - minute) ? r : best
                )
                return {
                    x: nearest[0] / 60,
                    content: (
                        <>
                            <strong>{Math.round(nearest[1])} bpm</strong>
                            {Math.floor(nearest[0] / 60)}:{String(Math.round(nearest[0] % 60)).padStart(2, "0")} in
                        </>
                    )
                }
            }}
        />
    )
}

// The headline figures of a workout.
export function WorkoutFigures({ workout }: { workout: HealthWorkout }) {
    const effort =
        workout.effort_score !== null
            ? `${workout.effort_score}/10`
            : workout.estimated_effort_score !== null
            ? `${workout.estimated_effort_score.toFixed(1)}/10`
            : "—"
    return (
        <div className="health-metrics">
            <Metric label="Time" value={formatSeconds(workout.duration_seconds)} colour="var(--health-time)" />
            <Metric label="Active" value={formatKcal(workout.active_energy_kcal)} colour="var(--health-energy)" />
            <Metric label="Total" value={formatKcal(totalEnergy(workout))} colour="var(--health-energy)" />
            <Metric label="Avg heart rate" value={formatBpm(workout.heart_rate_avg)} colour="var(--health-heart)" />
            <Metric label="Max" value={formatBpm(workout.heart_rate_max)} colour="var(--health-heart)" />
            <Metric label="Effort" value={effort} />
        </div>
    )
}

// Each exercise's time and heart rate, in its chart colour.
export function SegmentRows({ segments }: { segments: SegmentHeartRate[] }) {
    return (
        <ul className="health-list">
            {segments.map((part) => (
                <li key={part.index} className="health-row">
                    <span className="health-stripe" style={{ background: exerciseColour(part.index) }} />
                    <div className="health-row-main">
                        <span className="health-row-title">{part.name}</span>
                        <span className="health-muted">{formatSeconds(part.end - part.start)}</span>
                    </div>
                    <div className="health-row-end">
                        {formatBpm(part.average)}
                        <div className="health-muted">max {formatBpm(part.max)}</div>
                    </div>
                </li>
            ))}
        </ul>
    )
}

interface SessionHealth {
    workout: HealthWorkout | null
    readings: HeartRateReading[]
    night: HealthDay | null
}

// On a session's page: the workout recorded during it, and the night
// before. Loaded on their own, so the session shows even when Health can't
// be read, and nothing shows to someone without access to it.
export function SessionHealthCards({ sessionId, workoutTime }: { sessionId: string; workoutTime: string }) {
    const [loaded, setLoaded] = useState<SessionHealth | null>(null)

    useEffect(() => {
        if (!canAccess("GET", HEALTH_ROUTE)) {
            return
        }
        let cancelled = false
        const load = async () => {
            const [workouts, days] = await Promise.all([
                fetchHealthWorkouts().catch(() => [] as HealthWorkout[]),
                fetchHealthDays().catch(() => [] as HealthDay[])
            ])
            const workout = workouts.find((w) => w.session_id === sessionId) ?? null
            const readings = workout ? (await fetchHealthWorkout(workout.id).catch(() => null))?.heart_rate ?? [] : []
            const night = days.find((d) => d.date === dayKey(new Date(workoutTime))) ?? null
            if (!cancelled) {
                setLoaded({ workout, readings, night })
            }
        }
        load()
        return () => {
            cancelled = true
        }
    }, [sessionId, workoutTime])

    if (!loaded) {
        return null
    }
    const { workout, readings, night } = loaded
    const asleep = night ? sleepMinutes(night) : null
    return (
        <>
            {workout && (
                <Card
                    title="⌚ Workout"
                    colour="var(--health-load)"
                    subtitle={`${formatClock(workout.start_time)} to ${formatClock(workout.end_time)}`}
                    action={
                        <Link className="health-back" to={`/go-heavier/health/workouts/${workout.id}`}>
                            Details ›
                        </Link>
                    }
                >
                    <WorkoutFigures workout={workout} />
                    {readings.length > 0 && (
                        <HeartRateChart
                            readings={readings}
                            segments={segmentHeartRates(workout.segments ?? [], readings)}
                            height={150}
                        />
                    )}
                    <div className="health-actions">
                        <Link className="health-button" to={`/go-heavier/sessions/${sessionId}/effort`}>
                            🔥 How hard was each set?
                        </Link>
                    </div>
                </Card>
            )}
            {night && asleep !== null && (
                <Card
                    title="🌙 The night before"
                    colour="var(--health-sleep-deep)"
                    action={
                        <Link className="health-back" to={`/go-heavier/health/sleep/${night.date}`}>
                            Details ›
                        </Link>
                    }
                >
                    <div className="health-header">
                        <span className="health-metric-value">{formatMinutes(asleep)}</span>
                        {night.resting_heart_rate !== null && (
                            <span className="health-muted">resting {formatBpm(night.resting_heart_rate)}</span>
                        )}
                    </div>
                    <StageBar day={night} />
                </Card>
            )}
        </>
    )
}
