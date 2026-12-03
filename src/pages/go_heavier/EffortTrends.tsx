import React, { useState } from "react"
import { Link } from "react-router-dom"

import {
    fitLine,
    maxHeartRateSetting,
    mean,
    movingAverage,
    resolveMaxHeartRate,
    SessionLoad,
    sessionLoads,
    setMaxHeartRateSetting,
    WeeklyLoad,
    weeklyLoads
} from "../../components/go_heavier/effort"
import HealthPage, {
    Card,
    Metric,
    Pill,
    Segmented,
    ShareBar,
    useHealthLoad
} from "../../components/go_heavier/HealthPage"
import Plot, { niceTicks, paddedDomain } from "../../components/go_heavier/Plot"
import {
    fetchHealthDays,
    fetchHealthWorkouts,
    formatBpm,
    formatMinutes,
    HealthDay,
    HealthWorkout
} from "../../components/go_heavier/health"
import { fetchAllSessions, SessionSummary } from "../../components/go_heavier/sessions"

interface Loaded {
    sessions: SessionSummary[]
    workouts: HealthWorkout[]
    days: HealthDay[]
}

const shortDate = (time: number) => new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short" })

function ratioTone(ratio: number): { colour: string; words: string } {
    if (ratio >= 1.3) {
        return { colour: "var(--health-heart)", words: "A big step up" }
    }
    if (ratio >= 1.1) {
        return { colour: "var(--health-climb)", words: "Building" }
    }
    if (ratio < 0.8) {
        return { colour: "var(--health-rest)", words: "Easier than usual" }
    }
    return { colour: "var(--health-load)", words: "About usual" }
}

function WeeklyLoadCard({ weeks }: { weeks: WeeklyLoad[] }) {
    const current = weeks[weeks.length - 1]
    if (!current) {
        return null
    }
    const most = Math.max(...weeks.map((w) => Math.max(w.load, w.usual ?? 0)), 1) * 1.1
    const tone = current.ratio !== null ? ratioTone(current.ratio) : null
    const every = Math.max(Math.ceil(weeks.length / 6), 1)
    return (
        <Card
            title="📊 Training load by week"
            colour="var(--health-load)"
            subtitle="Against the four weeks before (the line)"
        >
            <div className="health-header">
                <Metric label="This week" value={Math.round(current.load)} colour="var(--health-load)" />
                {tone && current.ratio !== null && (
                    <div style={{ textAlign: "right" }}>
                        <Pill colour={tone.colour}>{current.ratio.toFixed(1)}× usual</Pill>
                        <div className="health-muted">{tone.words}</div>
                    </div>
                )}
            </div>
            <Plot
                label="Training load each week, against the four weeks before"
                height={160}
                x={[-0.5, weeks.length - 0.5]}
                y={[0, most]}
                yTicks={niceTicks(0, most, 3, String)}
                xTicks={weeks
                    .map((w, i) => ({ value: i, label: shortDate(w.week) }))
                    .filter((_, i) => (weeks.length - 1 - i) % every === 0)}
                marks={[
                    ...weeks.map((w, i) => ({
                        kind: "bar" as const,
                        x: i,
                        y0: 0,
                        y1: w.load,
                        colour: "var(--health-load)",
                        width: 0.65,
                        opacity: i === weeks.length - 1 ? 1 : 0.7
                    })),
                    {
                        kind: "line",
                        points: weeks.flatMap((w, i) => (w.usual === null ? [] : [[i, w.usual] as [number, number]])),
                        colour: "var(--theme-fg-4a5568)",
                        dashed: true
                    }
                ]}
                pick={(x) => {
                    const i = Math.min(Math.max(Math.round(x), 0), weeks.length - 1)
                    const w = weeks[i]
                    return {
                        x: i,
                        content: (
                            <>
                                <strong>{Math.round(w.load)}</strong>
                                Week of {shortDate(w.week)} · {w.sessions} {w.sessions === 1 ? "session" : "sessions"}
                                {w.ratio !== null && (
                                    <>
                                        <br />
                                        {w.ratio.toFixed(1)}× usual
                                    </>
                                )}
                            </>
                        )
                    }
                }}
            />
        </Card>
    )
}

type Measure = "load" | "heart" | "beats" | "burn" | "pace"
const MEASURES: {
    value: Measure
    label: string
    colour: string
    explanation: string
    higherIsBetter: boolean | null
    of: (l: SessionLoad) => number | null
    decimals: number
}[] = [
    {
        value: "load",
        label: "Load",
        colour: "var(--health-load)",
        explanation: "Training load: time weighted by how hard your heart worked.",
        higherIsBetter: null,
        of: (l) => l.trainingLoad,
        decimals: 0
    },
    {
        value: "heart",
        label: "Avg bpm",
        colour: "var(--health-heart)",
        explanation: "Average heart rate across the workout.",
        higherIsBetter: null,
        of: (l) => l.averageHeartRate,
        decimals: 0
    },
    {
        value: "beats",
        label: "Beats/t",
        colour: "var(--health-volume)",
        explanation: "Heartbeats for each tonne lifted. Lower is the same work for less: getting fitter.",
        higherIsBetter: false,
        of: (l) => l.beatsPerTonne,
        decimals: 0
    },
    {
        value: "burn",
        label: "kcal/min",
        colour: "var(--health-energy)",
        explanation: "Calories a minute, moving and at rest.",
        higherIsBetter: null,
        of: (l) => l.kcalPerMinute,
        decimals: 1
    },
    {
        value: "pace",
        label: "Sets/hr",
        colour: "var(--health-rest)",
        explanation: "Sets an hour: how tightly you packed them.",
        higherIsBetter: true,
        of: (l) => l.setsPerHour,
        decimals: 1
    }
]

// One measure, session by session, with its running average.
function PerSessionCard({ loads }: { loads: SessionLoad[] }) {
    const [measure, setMeasure] = useState<Measure>("load")
    const info = MEASURES.find((m) => m.value === measure)!
    const points = loads.flatMap((l) => {
        const v = info.of(l)
        return v === null ? [] : [{ date: l.date, value: v }]
    })
    const averaged = movingAverage(
        points.map((p) => p.value),
        5
    )
    const format = (v: number) => v.toFixed(info.decimals)
    let change: { text: string; better: boolean } | null = null
    if (points.length >= 6 && info.higherIsBetter !== null) {
        const recent = mean(points.slice(-3).map((p) => p.value)) ?? 0
        const earlier =
            mean(
                points
                    .slice(0, -3)
                    .slice(-5)
                    .map((p) => p.value)
            ) ?? 0
        if (earlier > 0) {
            const pct = ((recent - earlier) / earlier) * 100
            change = {
                text: `${pct > 0 ? "+" : ""}${Math.round(pct)}% vs before`,
                better: info.higherIsBetter ? pct > 0 : pct < 0
            }
        }
    }
    const [low, high] = paddedDomain(points.map((p) => p.value))
    const first = points[0]?.date ?? 0
    const last = points[points.length - 1]?.date ?? 1
    return (
        <Card title="📈 Session by session" colour={info.colour}>
            <Segmented label="Measure" options={MEASURES} value={measure} onChange={setMeasure} />
            {points.length > 0 && (
                <>
                    <div className="health-header">
                        <Metric label="Latest" value={format(points[points.length - 1].value)} colour={info.colour} />
                        {change && (
                            <Pill colour={change.better ? "var(--health-recovery)" : "var(--health-heart)"}>
                                {change.text}
                            </Pill>
                        )}
                    </div>
                    <Plot
                        label={`${info.label} for each session`}
                        height={160}
                        x={[first, Math.max(last, first + 1)]}
                        y={[low, high]}
                        yTicks={niceTicks(low, high, 3, (v) => format(v))}
                        xTicks={[
                            { value: first, label: shortDate(first) },
                            { value: last, label: shortDate(last) }
                        ]}
                        marks={[
                            ...points.map((p) => ({
                                kind: "dot" as const,
                                x: p.date,
                                y: p.value,
                                colour: info.colour,
                                size: 6,
                                opacity: 0.6
                            })),
                            {
                                kind: "line",
                                points: points.map((p, i) => [p.date, averaged[i]] as [number, number]),
                                colour: info.colour
                            }
                        ]}
                        pick={(x) => {
                            const p = points.reduce((best, q) =>
                                Math.abs(q.date - x) < Math.abs(best.date - x) ? q : best
                            )
                            return {
                                x: p.date,
                                content: (
                                    <>
                                        <strong>{format(p.value)}</strong>
                                        {shortDate(p.date)}
                                    </>
                                )
                            }
                        }}
                    />
                </>
            )}
            <p className="health-note">{info.explanation} The line is the average of the last five.</p>
        </Card>
    )
}

// Volume against average heart rate: sessions below the line did as much for less.
function HeartForWorkCard({ loads }: { loads: SessionLoad[] }) {
    const points = loads.flatMap((l) =>
        l.averageHeartRate !== null && l.session.volume_kg > 0
            ? [{ load: l, x: l.session.volume_kg / 1000, y: l.averageHeartRate }]
            : []
    )
    if (points.length < 3) {
        return null
    }
    const fit = fitLine(points)
    const newest = points[points.length - 1].load.date
    const oldest = points[0].load.date
    const [xLow, xHigh] = paddedDomain(points.map((p) => p.x))
    const [yLow, yHigh] = paddedDomain(points.map((p) => p.y))
    const last = points[points.length - 1]
    return (
        <Card
            title="💜 Heart for the work"
            colour="var(--health-volume)"
            subtitle="Each session's volume against its average heart rate; brighter is more recent"
        >
            <Plot
                label="Each session's volume against its average heart rate"
                height={180}
                x={[xLow, xHigh]}
                y={[yLow, yHigh]}
                yTicks={niceTicks(yLow, yHigh, 4, String)}
                xTicks={niceTicks(xLow, xHigh, 5, (v) => `${v}t`)}
                marks={[
                    ...(fit
                        ? [
                              {
                                  kind: "line" as const,
                                  points: [
                                      [xLow, fit.intercept + fit.slope * xLow],
                                      [xHigh, fit.intercept + fit.slope * xHigh]
                                  ] as [number, number][],
                                  colour: "var(--theme-fg-4a5568)",
                                  dashed: true
                              }
                          ]
                        : []),
                    ...points.map((p) => ({
                        kind: "dot" as const,
                        x: p.x,
                        y: p.y,
                        colour: "var(--health-volume)",
                        size: 8,
                        opacity: 0.25 + 0.75 * (newest > oldest ? (p.load.date - oldest) / (newest - oldest) : 1)
                    }))
                ]}
                pick={(x) => {
                    const p = points.reduce((best, q) => (Math.abs(q.x - x) < Math.abs(best.x - x) ? q : best))
                    return {
                        x: p.x,
                        content: (
                            <>
                                <strong>{shortDate(p.load.date)}</strong>
                                {p.x.toFixed(1)}t · {Math.round(p.y)} bpm
                            </>
                        )
                    }
                }}
            />
            <p className="health-muted">Volume in tonnes across, average bpm up.</p>
            {fit && (
                <p className="health-note">
                    {(() => {
                        const expected = fit.intercept + fit.slope * last.x
                        return last.y < expected
                            ? `Your latest session was ${Math.round(
                                  expected - last.y
                              )} bpm easier on your heart than usual for its volume.`
                            : `Your latest session was ${Math.round(
                                  last.y - expected
                              )} bpm harder on your heart than usual for its volume.`
                    })()}
                </p>
            )}
        </Card>
    )
}

function RecentSessionsCard({ loads }: { loads: SessionLoad[] }) {
    const most = Math.max(...loads.map((l) => l.trainingLoad ?? 0), 1)
    return (
        <Card title="🕘 Recent sessions" subtitle="Open one to see each set">
            <ul className="health-list">
                {loads.map((l) => (
                    <li key={l.session.id}>
                        <Link className="health-row" to={`/go-heavier/sessions/${l.session.id}/effort`}>
                            <div className="health-row-main">
                                <span className="health-row-title">
                                    {new Date(l.date).toLocaleDateString("en-GB", {
                                        weekday: "short",
                                        day: "numeric",
                                        month: "short"
                                    })}
                                </span>
                                <span className="health-muted">
                                    {l.session.location} · {l.session.sets} sets · {formatMinutes(l.minutes)}
                                </span>
                                <ShareBar fraction={(l.trainingLoad ?? 0) / most} colour="var(--health-load)" />
                            </div>
                            <div className="health-row-end">
                                <div style={{ color: "var(--health-load)" }}>
                                    {l.trainingLoad === null ? "—" : Math.round(l.trainingLoad)}
                                </div>
                                <div style={{ color: "var(--health-heart)" }}>{formatBpm(l.averageHeartRate)}</div>
                            </div>
                        </Link>
                    </li>
                ))}
            </ul>
        </Card>
    )
}

function MaxHeartRateCard({
    max,
    setting,
    onChange
}: {
    max: { bpm: number; measured: boolean }
    setting: number
    onChange: (bpm: number) => void
}) {
    const shown = setting > 0 ? setting : Math.round(max.bpm)
    return (
        <Card
            title="❤️ Max heart rate"
            colour="var(--health-heart)"
            subtitle={
                setting > 0
                    ? "Set by hand"
                    : max.measured
                    ? "The highest any workout reached"
                    : "A usual figure, until a workout's recorded"
            }
        >
            <div className="health-actions" style={{ alignItems: "center" }}>
                <button
                    type="button"
                    className="health-button secondary"
                    onClick={() => onChange(Math.max(shown - 1, 140))}
                >
                    −
                </button>
                <input
                    className="health-input"
                    type="number"
                    min={140}
                    max={220}
                    value={shown}
                    aria-label="Max heart rate in bpm"
                    onChange={(e) => {
                        const value = Number(e.target.value)
                        if (value >= 140 && value <= 220) {
                            onChange(value)
                        }
                    }}
                />
                <span>bpm</span>
                <button
                    type="button"
                    className="health-button secondary"
                    onClick={() => onChange(Math.min(shown + 1, 220))}
                >
                    +
                </button>
                {setting > 0 && (
                    <button type="button" className="health-button secondary" onClick={() => onChange(0)}>
                        Work it out from my workouts
                    </button>
                )}
            </div>
            <p className="health-note">
                Zones and training load are measured against it. Kept in this browser; the app has its own.
            </p>
        </Card>
    )
}

// Every session with a workout recorded during it, side by side: training
// load week by week, how much heart each session cost for what was lifted,
// and whether that's coming down. Mirrors the app's EffortTrendsView.
export default function EffortTrends() {
    const [setting, setSetting] = useState(maxHeartRateSetting())
    const { state, refreshing, reload } = useHealthLoad<Loaded>(async () => {
        const [sessions, workouts, days] = await Promise.all([
            fetchAllSessions(),
            fetchHealthWorkouts(),
            fetchHealthDays()
        ])
        return { sessions, workouts, days }
    }, [])

    const changeSetting = (bpm: number) => {
        setMaxHeartRateSetting(bpm)
        setSetting(bpm)
    }

    return (
        <HealthPage
            state={state}
            refreshing={refreshing}
            onRefresh={reload}
            title="Effort over time"
            back={{ to: "/go-heavier/health", label: "Health" }}
        >
            {({ sessions, workouts, days }) => {
                const max = resolveMaxHeartRate(setting, workouts)
                const loads = sessionLoads(sessions, workouts, days, max.bpm)
                if (!loads.length) {
                    return (
                        <Card title="Nothing recorded yet">
                            <p className="health-note">
                                Sessions show here once a workout from your Apple Watch is linked to them. Record one
                                from Log a workout in the TheSammy2010 app.
                            </p>
                        </Card>
                    )
                }
                return (
                    <div className="health-grid">
                        <WeeklyLoadCard weeks={weeklyLoads(loads).slice(-16)} />
                        <PerSessionCard loads={loads} />
                        <HeartForWorkCard loads={loads} />
                        <RecentSessionsCard loads={loads.slice(-10).reverse()} />
                        <MaxHeartRateCard max={max} setting={setting} onChange={changeSetting} />
                    </div>
                )
            }}
        </HealthPage>
    )
}
