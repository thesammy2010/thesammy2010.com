import React, { useState } from "react"
import { Link } from "react-router-dom"

import HealthPage, { Card, Metric, Segmented, useHealthLoad } from "../../components/go_heavier/HealthPage"
import { Hypnogram, StageBar, StageLegend, stageColour } from "../../components/go_heavier/HealthViews"
import Plot, { niceTicks, paddedDomain } from "../../components/go_heavier/Plot"
import { formatWeight } from "../../components/go_heavier/format"
import {
    dayDate,
    dayKey,
    fetchHealthDays,
    fetchHealthWorkouts,
    formatBpm,
    formatClock,
    formatDayKey,
    formatKcal,
    formatMinutes,
    formatMs,
    formatPercent,
    formatSeconds,
    HealthDay,
    HealthWorkout,
    SLEEP_STAGES,
    sleepMinutes,
    sleepSummary,
    stageMinutes,
    totalEnergy
} from "../../components/go_heavier/health"

interface Loaded {
    days: HealthDay[]
    workouts: HealthWorkout[]
}

const DAY = 86_400_000

// "Nov", for a time axis across days.
function dateTicks(from: number, to: number, count: number) {
    const step = Math.max(Math.round((to - from) / count / DAY), 1) * DAY
    const ticks = []
    for (let t = from; t <= to; t += step) {
        ticks.push({ value: t, label: new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) })
    }
    return ticks
}

function LastNightCard({ day }: { day: HealthDay }) {
    const isToday = day.date === dayKey(new Date())
    const stages = day.sleep_stages
    return (
        <Card
            title={`🌙 ${isToday ? "Last night" : formatDayKey(day.date)}`}
            colour={stageColour("deep")}
            action={
                <Link className="health-back" to={`/go-heavier/health/sleep/${day.date}`}>
                    Details ›
                </Link>
            }
        >
            <div>
                <div className="health-big">{formatMinutes(sleepMinutes(day))}</div>
                <p className="health-muted">
                    {formatClock(day.sleep_start)} to {formatClock(day.sleep_end)}
                </p>
            </div>
            {stages && stages.length > 0 && day.sleep_start ? (
                <Hypnogram stages={stages} start={day.sleep_start} height={130} />
            ) : (
                <StageBar day={day} />
            )}
            <StageLegend day={day} />
            <div className="health-metrics">
                <Metric
                    label="Asleep heart rate"
                    value={formatBpm(day.sleep_heart_rate_avg)}
                    colour="var(--health-heart)"
                />
                <Metric label="Resting" value={formatBpm(day.resting_heart_rate)} colour="var(--health-heart)" />
                <Metric label="HRV" value={formatMs(day.hrv_sdnn_ms)} colour="var(--health-hrv)" />
            </div>
        </Card>
    )
}

// Night after night, each a bar stacked by stage, with the average across them.
export function SleepHistoryChart({ days }: { days: HealthDay[] }) {
    const nights = days.filter((d) => sleepMinutes(d) !== null)
    if (!nights.length) {
        return null
    }
    const asleepStages = SLEEP_STAGES.filter((s) => s !== "awake")
    const hours = nights.map((d) => (sleepMinutes(d) ?? 0) / 60)
    const average = hours.reduce((a, b) => a + b, 0) / hours.length
    const high = Math.ceil(Math.max(...hours, average) + 0.5)
    const width = 0.7
    const marks = nights.flatMap((day, i) => {
        let base = 0
        return asleepStages.map((stage) => {
            const h = (stageMinutes(day, stage) ?? 0) / 60
            const bar = { kind: "bar" as const, x: i, y0: base, y1: base + h, colour: stageColour(stage), width }
            base += h
            return bar
        })
    })
    const every = Math.max(Math.ceil(nights.length / 7), 1)
    return (
        <Plot
            label="Hours asleep each night, by stage"
            height={150}
            x={[-0.5, nights.length - 0.5]}
            y={[0, high]}
            yTicks={niceTicks(0, high, 4, (v) => `${v}h`)}
            xTicks={nights
                .map((d, i) => ({ value: i, label: formatDayKey(d.date).split(" ").slice(1).join(" ") }))
                .filter((_, i) => i % every === 0)}
            marks={[
                ...marks,
                {
                    kind: "hline",
                    y: average,
                    colour: "var(--theme-fg-4a5568)",
                    dashed: true,
                    label: `avg ${formatMinutes(average * 60)}`
                }
            ]}
            pick={(x) => {
                const i = Math.min(Math.max(Math.round(x), 0), nights.length - 1)
                return {
                    x: i,
                    content: (
                        <>
                            <strong>{formatMinutes(sleepMinutes(nights[i]))}</strong>
                            {formatDayKey(nights[i].date)}
                        </>
                    )
                }
            }}
        />
    )
}

function SleepCard({ days }: { days: HealthDay[] }) {
    const [nights, setNights] = useState(14)
    const recent = days.filter((d) => sleepMinutes(d) !== null).slice(-nights)
    if (!recent.length) {
        return null
    }
    const summary = sleepSummary(recent, nights)
    return (
        <Card title="🛏️ Sleep" colour={stageColour("core")}>
            <Segmented
                label="Nights"
                value={nights}
                onChange={setNights}
                options={[
                    { value: 14, label: "2 weeks" },
                    { value: 30, label: "Month" },
                    { value: 90, label: "3 months" }
                ]}
            />
            <SleepHistoryChart days={recent} />
            <div className="health-metrics">
                <Metric label="Average asleep" value={formatMinutes(summary.averageAsleep)} />
                <Metric label="Deep" value={formatMinutes(summary.averageStages.deep)} />
                <Metric label="REM" value={formatMinutes(summary.averageStages.rem)} />
                <Metric label="Asleep in bed" value={formatPercent(summary.averageEfficiency)} />
            </div>
        </Card>
    )
}

// A value day by day, with its average dashed across.
function Trend({
    title,
    points,
    unit,
    colour
}: {
    title: string
    points: [number, number][]
    unit: string
    colour: string
}) {
    const values = points.map(([, v]) => v)
    const average = values.reduce((a, b) => a + b, 0) / values.length
    const [low, high] = paddedDomain(values)
    return (
        <div>
            <div className="health-header" style={{ marginBottom: "0.3rem" }}>
                <strong>{title}</strong>
                <span>
                    <strong style={{ color: colour }}>
                        {Math.round(values[values.length - 1])} {unit}
                    </strong>{" "}
                    <span className="health-muted">avg {Math.round(average)}</span>
                </span>
            </div>
            <Plot
                label={`${title} by day`}
                height={90}
                x={[points[0][0], Math.max(points[points.length - 1][0], points[0][0] + DAY)]}
                y={[low, high]}
                yTicks={niceTicks(low, high, 2, (v) => String(Math.round(v)))}
                marks={[
                    { kind: "line", points, colour },
                    { kind: "hline", y: average, colour: "var(--theme-fg-4a5568)", dashed: true }
                ]}
                pick={(x) => {
                    const nearest = points.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))
                    return {
                        x: nearest[0],
                        content: (
                            <>
                                <strong>
                                    {Math.round(nearest[1])} {unit}
                                </strong>
                                {formatDayKey(dayKey(new Date(nearest[0])))}
                            </>
                        )
                    }
                }}
            />
        </div>
    )
}

// Resting heart rate and HRV over the last two months: lower resting and
// higher HRV are the body recovered.
function RecoveryCard({ days }: { days: HealthDay[] }) {
    const points = (value: (d: HealthDay) => number | null): [number, number][] =>
        days.flatMap((d) => {
            const v = value(d)
            return v === null ? [] : [[dayDate(d.date).getTime(), v] as [number, number]]
        })
    const resting = points((d) => d.resting_heart_rate)
    const hrv = points((d) => d.hrv_sdnn_ms)
    if (!resting.length && !hrv.length) {
        return null
    }
    return (
        <Card title="❤️ Recovery" colour="var(--health-heart)">
            {resting.length > 0 && (
                <Trend title="Resting heart rate" points={resting} unit="bpm" colour="var(--health-heart)" />
            )}
            {hrv.length > 0 && (
                <Trend title="Heart rate variability" points={hrv} unit="ms" colour="var(--health-hrv)" />
            )}
            <p className="health-note">Lower resting heart rate and higher HRV than usual mean you've recovered.</p>
        </Card>
    )
}

function WeightCard({ days }: { days: HealthDay[] }) {
    const weighed = days
        .flatMap((d) =>
            d.body_mass_kg === null ? [] : [[dayDate(d.date).getTime(), d.body_mass_kg] as [number, number]]
        )
        .slice(-90)
    if (weighed.length < 2) {
        return null
    }
    const [first, latest] = [weighed[0], weighed[weighed.length - 1]]
    const change = latest[1] - first[1]
    const values = weighed.map(([, kg]) => kg)
    const low = Math.floor(Math.min(...values) - 1)
    const high = Math.ceil(Math.max(...values) + 1)
    return (
        <Card title="⚖️ Weight" colour="var(--health-weight)">
            <div>
                <span className="health-metric-value">{formatWeight(latest[1])}</span>{" "}
                <span className="health-muted">
                    {change >= 0 ? "+" : "−"}
                    {formatWeight(Math.abs(change))} since{" "}
                    {new Date(first[0]).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </span>
            </div>
            <Plot
                label="Weight by day"
                height={110}
                x={[first[0], latest[0]]}
                y={[low, high]}
                yTicks={niceTicks(low, high, 3, String)}
                xTicks={dateTicks(first[0], latest[0], 4)}
                marks={[
                    { kind: "line", points: weighed, colour: "var(--health-weight)" },
                    ...weighed.map(([t, kg]) => ({
                        kind: "dot" as const,
                        x: t,
                        y: kg,
                        colour: "var(--health-weight)",
                        size: 5
                    }))
                ]}
            />
        </Card>
    )
}

function WorkoutsCard({ workouts }: { workouts: HealthWorkout[] }) {
    if (!workouts.length) {
        return null
    }
    return (
        <Card title="🏋️ Workouts" colour="var(--health-load)" subtitle="The latest recorded on your Apple Watch">
            <ul className="health-list">
                {workouts.map((workout) => (
                    <li key={workout.id}>
                        <Link className="health-row" to={`/go-heavier/health/workouts/${workout.id}`}>
                            <div className="health-row-main">
                                <span className="health-row-title">
                                    {new Date(workout.start_time).toLocaleString("en-GB", {
                                        weekday: "short",
                                        day: "numeric",
                                        month: "short",
                                        hour: "2-digit",
                                        minute: "2-digit"
                                    })}
                                </span>
                                <span className="health-muted">
                                    {formatSeconds(workout.duration_seconds)}
                                    {workout.segments && (
                                        <span style={{ color: "var(--health-load)" }}> · Recorded with the app</span>
                                    )}
                                    {!workout.session_id && (
                                        <span style={{ color: "var(--health-energy)" }}> · No session</span>
                                    )}
                                </span>
                            </div>
                            <div className="health-row-end">
                                <div style={{ color: "var(--health-energy)" }}>{formatKcal(totalEnergy(workout))}</div>
                                <div style={{ color: "var(--health-heart)" }}>{formatBpm(workout.heart_rate_avg)}</div>
                            </div>
                        </Link>
                    </li>
                ))}
            </ul>
        </Card>
    )
}

// What Apple Health has sent the API from the TheSammy2010 app, read back:
// last night, sleep over the last weeks, recovery, weight, and the workouts
// recorded. Mirrors the app's HealthView.
export default function Health() {
    const { state, refreshing, reload } = useHealthLoad<Loaded>(async () => {
        const [days, workouts] = await Promise.all([fetchHealthDays(), fetchHealthWorkouts()])
        return { days, workouts }
    }, [])

    return (
        <HealthPage state={state} refreshing={refreshing} onRefresh={reload} title="Health">
            {({ days, workouts }) => {
                const lastNight = [...days].reverse().find((d) => sleepMinutes(d) !== null)
                if (!days.length && !workouts.length) {
                    return (
                        <Card>
                            <p className="health-note">
                                Nothing from Apple Health yet. Turn on Apple Health in the TheSammy2010 app's Account
                                tab to send your sleep and workouts here.
                            </p>
                        </Card>
                    )
                }
                return (
                    <div className="health-grid">
                        {lastNight && <LastNightCard day={lastNight} />}
                        <SleepCard days={days} />
                        <RecoveryCard days={days.slice(-60)} />
                        <WeightCard days={days} />
                        {workouts.some((w) => w.session_id) && (
                            <Card
                                title="🔥 Effort over time"
                                colour="var(--health-heart)"
                                subtitle="Training load, and how hard each session was for what you lifted"
                                action={
                                    <Link className="health-back" to="/go-heavier/effort">
                                        Open ›
                                    </Link>
                                }
                            />
                        )}
                        <WorkoutsCard workouts={workouts.slice(-12).reverse()} />
                    </div>
                )
            }}
        </HealthPage>
    )
}
