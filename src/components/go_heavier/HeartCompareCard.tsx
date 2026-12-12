import React, { useEffect, useState } from "react"

import { fetchHealthWorkout, formatClockDuration, HealthWorkout, HeartRateReading } from "./health"
import { Card } from "./HealthPage"
import Plot, { niceTicks } from "./Plot"
import { averageRestBySession, heartSummary, similar } from "./progress"
import { SessionSummary } from "./sessions"
import { WorkoutSet } from "./sets"
import "./Progress.css"

// Earlier workouts offered, newest first.
const SHOWN = 40
const EARLIER_COLOUR = "var(--health-rest)"

const dayLabel = (time: string) =>
    new Date(time).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })

// This session's heart rate over an earlier workout's, with the figures side
// by side. Mirrors the app's HeartRateCompareCard.
export default function HeartCompareCard({
    workout,
    readings,
    maxHeartRate,
    healthWorkouts,
    sessions,
    allSets
}: {
    workout: HealthWorkout
    readings: HeartRateReading[]
    maxHeartRate: number
    healthWorkouts: HealthWorkout[]
    sessions: SessionSummary[]
    allSets: WorkoutSet[]
}) {
    const exercisesBySession = new Map<string, Set<string>>()
    allSets.forEach((s) => {
        const own = exercisesBySession.get(s.session_id) ?? new Set<string>()
        own.add(s.exercise_id)
        exercisesBySession.set(s.session_id, own)
    })
    const mine = workout.session_id ? exercisesBySession.get(workout.session_id) : undefined
    const isSimilar = (other: HealthWorkout) => {
        const theirs = other.session_id ? exercisesBySession.get(other.session_id) : undefined
        return Boolean(mine && theirs && similar(mine, theirs))
    }
    const earlier = healthWorkouts
        .filter((w) => w.id !== workout.id && w.start_time < workout.start_time && w.heart_rate_avg !== null)
        .sort((a, b) => b.start_time.localeCompare(a.start_time))
        .slice(0, SHOWN)
    // The last workout of much the same exercises, or else the last one.
    const defaultPick = earlier.find(isSimilar) ?? earlier[0]
    const [picked, setPicked] = useState<string | undefined>(undefined)
    const selected = earlier.find((w) => w.id === (picked ?? defaultPick?.id))
    const [earlierReadings, setEarlierReadings] = useState<HeartRateReading[] | null>(null)

    useEffect(() => {
        if (!selected) {
            return
        }
        let cancelled = false
        setEarlierReadings(null)
        fetchHealthWorkout(selected.id).then(
            (detail) => !cancelled && setEarlierReadings(detail.heart_rate ?? []),
            () => !cancelled && setEarlierReadings([])
        )
        return () => {
            cancelled = true
        }
    }, [selected?.id]) // eslint-disable-line react-hooks/exhaustive-deps

    const place = (w: HealthWorkout) => sessions.find((s) => s.id === w.session_id)?.location
    const label = (w: HealthWorkout) =>
        [dayLabel(w.start_time), place(w), isSimilar(w) ? "same exercises" : null].filter(Boolean).join(" · ")

    if (!selected) {
        return (
            <Card title="↔️ Compare heart rate" colour="var(--health-heart)" subtitle="Against an earlier workout">
                <p className="health-muted">No earlier workout with heart rate to compare with yet.</p>
            </Card>
        )
    }

    const then = earlierReadings ?? []
    const now = heartSummary(workout, readings, maxHeartRate)
    const before = heartSummary(selected, then, maxHeartRate)
    const thisSession = sessions.find((s) => s.id === workout.session_id)
    const thatSession = sessions.find((s) => s.id === selected.session_id)
    const rests = averageRestBySession(allSets)
    const thisRest = workout.session_id ? rests.get(workout.session_id) : undefined
    const thatRest = selected.session_id ? rests.get(selected.session_id) : undefined

    const rates = readings.concat(then).map(([, b]) => b)
    const low = (rates.length ? Math.min(...rates) : 60) - 10
    const high = (rates.length ? Math.max(...rates) : 180) + 5
    const last = Math.max(...readings.concat(then).map(([s]) => s / 60), 1)
    const thatName = new Date(selected.start_time).toLocaleDateString("en-GB", { day: "numeric", month: "short" })

    // A row of figures: red where this was harder on the heart, green where
    // easier, plain where neither is better.
    const row = (
        title: string,
        mineValue: number | null | undefined,
        theirs: number | null | undefined,
        format: (v: number) => string,
        higherIsHarder: boolean | null
    ) => {
        const show = (v: number | null | undefined) => (v === null || v === undefined ? "—" : format(v))
        let change: React.ReactNode = null
        if (mineValue != null && theirs != null && format(mineValue) !== format(theirs)) {
            const up = mineValue > theirs
            const colour =
                higherIsHarder === null ? undefined : higherIsHarder === up ? "var(--health-heart)" : "var(--health-load)"
            change = (
                <span style={{ color: colour, fontWeight: 600 }}>
                    {up ? "+" : "−"}
                    {format(Math.abs(mineValue - theirs))}
                </span>
            )
        }
        return (
            <tr key={title}>
                <th scope="row">{title}</th>
                <td>
                    <strong>{show(mineValue)}</strong>
                </td>
                <td className="health-muted">{show(theirs)}</td>
                <td>{change}</td>
            </tr>
        )
    }
    const whole = (unit: string) => (v: number) => `${Math.round(v)}${unit}`

    return (
        <Card
            title="↔️ Compare heart rate"
            colour="var(--health-heart)"
            subtitle="Against an earlier workout"
            className="wide"
            action={
                <select
                    aria-label="Workout to compare with"
                    value={selected.id}
                    onChange={(e) => setPicked(e.target.value)}
                >
                    {earlier.map((w) => (
                        <option key={w.id} value={w.id}>
                            {label(w)}
                        </option>
                    ))}
                </select>
            }
        >
            <Plot
                label="This session's heart rate over the earlier workout's"
                height={200}
                x={[0, last]}
                y={[low, high]}
                yTicks={niceTicks(low, high, 4, String)}
                xTicks={niceTicks(0, last, 6, (m) => `${m}m`)}
                marks={[
                    {
                        kind: "line",
                        points: then.map(([s, b]): [number, number] => [s / 60, b]),
                        colour: EARLIER_COLOUR,
                        width: 1.5
                    },
                    {
                        kind: "line",
                        points: readings.map(([s, b]): [number, number] => [s / 60, b]),
                        colour: "var(--health-heart)",
                        width: 2
                    }
                ]}
            />
            <p className="health-muted">
                <span style={{ color: "var(--health-heart)" }}>━</span> This session{"   "}
                <span style={{ color: EARLIER_COLOUR }}>━</span> {thatName}
                {earlierReadings === null && " (loading…)"}
            </p>
            <table className="compare-table">
                <thead>
                    <tr>
                        <th />
                        <th>This</th>
                        <th>{thatName}</th>
                        <th />
                    </tr>
                </thead>
                <tbody>
                    {row("Avg heart", now.average, before.average, whole(" bpm"), true)}
                    {row("Peak", now.peak, before.peak, whole(" bpm"), true)}
                    {then.length > 0 && row("Zone 4+", now.hardSeconds / 60, before.hardSeconds / 60, whole(" min"), true)}
                    {row("Time", now.durationSeconds / 60, before.durationSeconds / 60, whole(" min"), null)}
                    {row("Calories", now.energyKcal, before.energyKcal, whole(" kcal"), null)}
                    {(thisRest !== undefined || thatRest !== undefined) &&
                        row("Avg rest", thisRest, thatRest, formatClockDuration, false)}
                    {thisSession && thatSession && row("Sets", thisSession.sets, thatSession.sets, whole(""), null)}
                    {thisSession &&
                        thatSession &&
                        row("Volume", thisSession.volume_kg / 1000, thatSession.volume_kg / 1000, (v) => `${v.toFixed(1)} t`, null)}
                </tbody>
            </table>
        </Card>
    )
}
