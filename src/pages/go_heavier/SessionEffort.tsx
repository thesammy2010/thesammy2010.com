import React, { useState } from "react"
import { Link, useParams } from "react-router-dom"

import { API_URL, ApiError } from "../../configs"
import { apiFetch } from "../../auth"
import {
    bestOneRepMax,
    compareWithPrevious,
    computeSessionEffort,
    ExerciseComparison,
    fitLine,
    fitStrength,
    hardestSet,
    maxHeartRateSetting,
    previousWorkouts,
    resolveMaxHeartRate,
    restInsight,
    SessionEffort as Effort,
    sessionAverage,
    SetEffort,
    timedSets,
    verdict,
    Zone,
    ZONE_LOWER_BOUND,
    ZONE_NAMES,
    zoneColour,
    ZONES
} from "../../components/go_heavier/effort"
import HealthPage, {
    Card,
    Metric,
    Pill,
    Segmented,
    ShareBar,
    useHealthLoad
} from "../../components/go_heavier/HealthPage"
import Plot, { Mark, niceTicks, paddedDomain } from "../../components/go_heavier/Plot"
import { formatSetWeight } from "../../components/go_heavier/format"
import {
    dayKey,
    exerciseColour,
    fetchHealthDays,
    fetchHealthWorkout,
    fetchHealthWorkouts,
    formatClockDuration as rest,
    formatPercent,
    formatSeconds,
    HealthWorkout,
    HeartRateReading
} from "../../components/go_heavier/health"
import { fetchSets, WorkoutSet } from "../../components/go_heavier/sets"
import { fetchAllSessions, SessionSummary } from "../../components/go_heavier/sessions"
import HeartCompareCard from "../../components/go_heavier/HeartCompareCard"

interface Exercise {
    id: string
    name: string
}

interface Loaded {
    workoutTime: string
    workout: HealthWorkout | null
    readings: HeartRateReading[]
    sets: WorkoutSet[]
    names: Record<string, string>
    best: Record<string, number>
    healthWorkouts: HealthWorkout[]
    resting: number | null
    // The last recorded session of each exercise, by exercise.
    previous: Map<string, { date: number; workout: HealthWorkout; readings: HeartRateReading[]; sets: WorkoutSet[] }>
    // Every set and session, to compare with any earlier workout.
    allSets: WorkoutSet[]
    sessions: SessionSummary[]
}

async function getJson<T>(path: string, fallback: string): Promise<T> {
    const response = await apiFetch(`${API_URL}/go-heavier${path}`)
    if (!response.ok) {
        throw new ApiError(response.status, fallback)
    }
    return response.json()
}

async function load(sessionId: string): Promise<Loaded> {
    const [session, all, workouts, exercises, days, sessions] = await Promise.all([
        getJson<{ workout_time: string }>(`/sessions/${sessionId}`, "Failed to load the session"),
        fetchSets(),
        fetchHealthWorkouts(),
        getJson<Exercise[]>("/exercises", "Failed to load exercises"),
        fetchHealthDays().catch(() => []),
        fetchAllSessions().catch(() => [] as SessionSummary[])
    ])
    const sets = all.filter((s) => s.session_id === sessionId)
    const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]))
    const workout = workouts.find((w) => w.session_id === sessionId) ?? null
    const readings = workout ? (await fetchHealthWorkout(workout.id)).heart_rate ?? [] : []

    // The last time each exercise was done with a workout recorded, to hold
    // each set up against.
    const previous: Loaded["previous"] = new Map()
    if (workout) {
        const picks = previousWorkouts(
            new Set(sets.map((s) => s.exercise_id)),
            Date.parse(workout.start_time),
            sessionId,
            workouts,
            all
        )
        const unique = Array.from(new Map(Array.from(picks.values()).map((w) => [w.id, w])).values())
        const fetched = new Map(
            await Promise.all(
                unique.map(
                    async (w) => [w.id, (await fetchHealthWorkout(w.id).catch(() => null))?.heart_rate ?? []] as const
                )
            )
        )
        picks.forEach((earlier, exerciseId) => {
            const earlierReadings = fetched.get(earlier.id) ?? []
            if (earlierReadings.length) {
                previous.set(exerciseId, {
                    date: Date.parse(earlier.start_time),
                    workout: earlier,
                    readings: earlierReadings,
                    sets: all.filter((s) => s.session_id === earlier.session_id)
                })
            }
        })
    }

    return {
        workoutTime: session.workout_time,
        workout,
        readings,
        sets,
        names,
        best: bestOneRepMax(all),
        healthWorkouts: workouts,
        resting: days.find((d) => d.date === dayKey(new Date(session.workout_time)))?.resting_heart_rate ?? null,
        previous,
        allSets: all,
        sessions
    }
}

const bpm = (value: number | null) => (value === null ? "—" : String(Math.round(value)))
const describe = (set: SetEffort | null) =>
    set ? `${set.set.repetitions} × ${formatSetWeight(set.set.weight_kg)}` : "—"

function Callout({ set }: { set: SetEffort }) {
    return (
        <>
            <strong>
                {set.exerciseName} · set {set.set.index}
            </strong>
            {set.set.repetitions} × {formatSetWeight(set.set.weight_kg)}
            {set.duration !== null && ` in ${rest(set.duration)}`}
            <br />
            {bpm(set.peak)} bpm{set.rise !== null && `, +${Math.round(set.rise)}`}
        </>
    )
}

function ExerciseLegend({ effort }: { effort: Effort }) {
    return (
        <div className="health-legend">
            {effort.exercises.map((e) => (
                <span key={e.exerciseId}>
                    <i className="health-swatch" style={{ background: exerciseColour(e.order) }} />
                    {e.name}
                </span>
            ))}
        </div>
    )
}

function SummaryCard({ effort, maxMeasured }: { effort: Effort; maxMeasured: boolean }) {
    const hardest = hardestSet(effort)
    const anyEstimated = effort.sets.some((s) => s.estimated)
    const allEstimated = effort.sets.length > 0 && effort.sets.every((s) => s.estimated)
    const rise = sessionAverage(effort, (s) => s.rise)
    const recovery = sessionAverage(effort, (s) => s.recovery)
    return (
        <Card
            title="🔥 How hard you went"
            colour="var(--health-heart)"
            subtitle={`${effort.sets.length} sets against a max of ${Math.round(effort.maxHeartRate)} bpm`}
        >
            <div className="health-metrics">
                <Metric label="Training load" value={Math.round(effort.trainingLoad)} colour="var(--health-load)" />
                <Metric
                    label="Avg set peak"
                    value={bpm(sessionAverage(effort, (s) => s.peak))}
                    unit="bpm"
                    colour="var(--health-heart)"
                />
                <Metric
                    label="Avg climb"
                    value={rise === null ? "—" : `+${Math.round(rise)}`}
                    unit="bpm"
                    colour="var(--health-climb)"
                />
                <Metric
                    label="Recovery / min"
                    value={recovery === null ? "—" : `−${Math.round(recovery)}`}
                    unit="bpm"
                    colour="var(--health-recovery)"
                />
            </div>
            {hardest && hardest.peak !== null && (
                <p className="health-note">
                    <strong style={{ color: hardest.zone ? zoneColour(hardest.zone) : undefined }}>
                        Hardest: {hardest.exerciseName}, set {hardest.set.index}.
                    </strong>{" "}
                    {hardest.set.repetitions} × {formatSetWeight(hardest.set.weight_kg)} took you to{" "}
                    {Math.round(hardest.peak)} bpm, {formatPercent(hardest.intensity)} of max.
                </p>
            )}
            {anyEstimated && (
                <p className="health-note">
                    🪄{" "}
                    {allEstimated
                        ? "No sets were timed, so each is placed where its heart rate peaked. Tap Start and End on each set in the app for exact times."
                        : "Sets that weren't timed are placed where their heart rate peaked."}
                </p>
            )}
            {!maxMeasured && (
                <p className="health-note">
                    Max heart rate set by hand, or a usual figure until a workout's recorded. Change it in{" "}
                    <Link to="/go-heavier/effort">Effort over time</Link>.
                </p>
            )}
        </Card>
    )
}

function TimelineCard({ effort, readings }: { effort: Effort; readings: HeartRateReading[] }) {
    const rates = readings.map(([, b]) => b)
    const low = (rates.length ? Math.min(...rates) : 60) - 10
    const high = Math.max(rates.length ? Math.max(...rates) : 180, effort.maxHeartRate * 0.9) + 5
    const last = readings.length ? readings[readings.length - 1][0] / 60 : 1
    const timed = timedSets(effort)
    const marks: Mark[] = [
        ...timed.map((s) => ({
            kind: "rect" as const,
            x0: s.start! / 60,
            x1: s.at / 60,
            y0: low,
            y1: high,
            colour: exerciseColour(s.exerciseOrder),
            opacity: 0.18
        })),
        ...([4, 5] as Zone[]).map((zone) => ({
            kind: "hline" as const,
            y: ZONE_LOWER_BOUND[zone] * effort.maxHeartRate,
            colour: zoneColour(zone),
            dashed: true,
            label: `Z${zone}`
        })),
        {
            kind: "area",
            points: readings.map(([s, b]): [number, number] => [s / 60, b]),
            colour: "var(--health-heart)",
            base: low
        },
        {
            kind: "line",
            points: readings.map(([s, b]): [number, number] => [s / 60, b]),
            colour: "var(--health-heart)"
        },
        ...effort.sets
            .filter((s) => s.peak !== null)
            .map((s) => ({
                kind: "dot" as const,
                x: (s.peakAt ?? s.at) / 60,
                y: s.peak!,
                colour: exerciseColour(s.exerciseOrder),
                size: 9,
                square: !s.estimated
            }))
    ]
    return (
        <Card
            title="📈 Every set on your heart rate"
            colour="var(--health-heart)"
            subtitle={
                timed.length ? "Shaded while each set was going; hover to pick one out" : "Hover to pick out a set"
            }
            className="wide"
        >
            <Plot
                label="Heart rate through the session with each set marked"
                height={220}
                x={[0, last]}
                y={[low, high]}
                yTicks={niceTicks(low, high, 4, String)}
                xTicks={niceTicks(0, last, 6, (m) => `${m}m`)}
                marks={marks}
                pick={(minute) => {
                    if (!effort.sets.length) {
                        return null
                    }
                    const set = effort.sets.reduce((best, s) =>
                        Math.abs((s.peakAt ?? s.at) / 60 - minute) < Math.abs((best.peakAt ?? best.at) / 60 - minute)
                            ? s
                            : best
                    )
                    return { x: (set.peakAt ?? set.at) / 60, content: <Callout set={set} /> }
                }}
            />
            <ExerciseLegend effort={effort} />
        </Card>
    )
}

function WorkRestCard({ effort }: { effort: Effort }) {
    const timed = timedSets(effort)
    if (!timed.length) {
        return null
    }
    const rests = timed.map((s) => s.restBefore).filter((r): r is number => r !== null)
    const averageRest = rests.length ? rests.reduce((a, b) => a + b, 0) / rests.length : null
    const averageDuration = sessionAverage(effort, (s) => s.duration)
    const underLoad = timed.reduce((sum, s) => sum + s.duration!, 0)
    const insight = restInsight(timed)
    const tallest = Math.max(...timed.map((s) => (s.restBefore ?? 0) + s.duration!), 60)
    const bands = timed.filter((s) => s.before !== null && s.peak !== null)
    const [low, high] = paddedDomain(
        bands.flatMap((s) => [s.before!, s.peak!]),
        0.1,
        [60, 180]
    )
    const n = timed.length
    return (
        <Card
            title="⏱️ Work and rest"
            colour="var(--health-climb)"
            subtitle={`${n} of ${effort.sets.length} sets timed with Start and End`}
        >
            <div className="health-metrics">
                <Metric label="Under load" value={rest(underLoad)} colour="var(--health-climb)" />
                <Metric label="Avg set" value={rest(averageDuration)} colour="var(--health-climb)" />
                <Metric label="Avg rest" value={rest(averageRest)} colour="var(--health-rest)" />
                <Metric
                    label="Work : rest"
                    value={averageRest && averageDuration ? `1 : ${(averageRest / averageDuration).toFixed(1)}` : "—"}
                />
            </div>
            <Plot
                label="Each set's rest then its work, in seconds"
                height={120}
                x={[0.4, n + 0.6]}
                y={[0, tallest]}
                yTicks={niceTicks(0, tallest, 3, (v) => rest(v))}
                marks={timed.flatMap((s, i) => [
                    ...(s.restBefore !== null
                        ? [
                              {
                                  kind: "bar" as const,
                                  x: i + 1,
                                  y0: 0,
                                  y1: s.restBefore,
                                  colour: "var(--health-rest)",
                                  width: 0.6,
                                  opacity: 0.4
                              }
                          ]
                        : []),
                    {
                        kind: "bar" as const,
                        x: i + 1,
                        y0: s.restBefore ?? 0,
                        y1: (s.restBefore ?? 0) + s.duration!,
                        colour: "var(--health-climb)",
                        width: 0.6
                    }
                ])}
                pick={(x) => {
                    const i = Math.min(Math.max(Math.round(x), 1), n) - 1
                    return {
                        x: i + 1,
                        content: (
                            <>
                                <strong>Set {timed[i].number}</strong>
                                rest {rest(timed[i].restBefore)} · set {rest(timed[i].duration)}
                            </>
                        )
                    }
                }}
            />
            {bands.length > 0 && (
                <Plot
                    label="Heart rate through each timed set"
                    height={120}
                    x={[0.4, n + 0.6]}
                    y={[low, high]}
                    yTicks={niceTicks(low, high, 3, String)}
                    marks={timed.flatMap((s, i) => [
                        ...(s.before !== null && s.peak !== null
                            ? [
                                  {
                                      kind: "bar" as const,
                                      x: i + 1,
                                      y0: s.before,
                                      y1: s.peak,
                                      colour: "var(--health-heart)",
                                      width: 0.35,
                                      opacity: 0.5
                                  }
                              ]
                            : []),
                        ...(s.averageDuring !== null
                            ? [{ kind: "dot" as const, x: i + 1, y: s.averageDuring, colour: "var(--health-heart)" }]
                            : [])
                    ])}
                />
            )}
            <p className="health-note">
                Top: rest then set, in seconds. Bottom: heart rate from the start of each set to its peak; the dot is
                its average while going.
            </p>
            {insight && <p className="health-note">💡 {insight}</p>}
        </Card>
    )
}

// A bar per set from where its heart rate started to where it peaked, over
// the zones, so a set that started high or climbed far stands out.
function ClimbCard({ effort }: { effort: Effort }) {
    const climbing = effort.sets.filter((s) => s.peak !== null)
    if (!climbing.length) {
        return null
    }
    const low = Math.min(...climbing.map((s) => s.before ?? s.peak!)) - 8
    const high = Math.max(...climbing.map((s) => s.peak!), effort.maxHeartRate * 0.9) + 4
    const width = climbing.length > 24 ? 0.4 : 0.55
    const zoneBands: Mark[] = ZONES.flatMap((zone) => {
        const bottom = Math.max(ZONE_LOWER_BOUND[zone] * effort.maxHeartRate, low)
        const top = Math.min(zone === 5 ? high : (ZONE_LOWER_BOUND[zone] + 0.1) * effort.maxHeartRate, high)
        return top > bottom
            ? [
                  {
                      kind: "rect" as const,
                      x0: 0,
                      x1: effort.sets.length + 1,
                      y0: bottom,
                      y1: top,
                      colour: zoneColour(zone),
                      opacity: 0.12
                  }
              ]
            : []
    })
    return (
        <Card title="📊 Each set's climb" colour="var(--health-climb)" subtitle="From the rest before it to its peak">
            <Plot
                label="Each set's heart rate from the rest before it to its peak"
                height={200}
                x={[0, effort.sets.length + 1]}
                y={[low, high]}
                yTicks={niceTicks(low, high, 4, String)}
                xTicks={niceTicks(1, effort.sets.length, 6, (v) => String(v))}
                marks={[
                    ...zoneBands,
                    ...climbing.map((s) => ({
                        kind: "bar" as const,
                        x: s.number,
                        y0: s.before ?? s.peak! - 1,
                        y1: s.peak!,
                        colour: exerciseColour(s.exerciseOrder),
                        width
                    }))
                ]}
                pick={(x) => {
                    const set = climbing.reduce((best, s) =>
                        Math.abs(s.number - x) < Math.abs(best.number - x) ? s : best
                    )
                    return { x: set.number, content: <Callout set={set} /> }
                }}
            />
            <p className="health-note">Sets in the order done, over the heart rate zones.</p>
            <div className="health-legend">
                {[...ZONES].reverse().map((zone) => (
                    <span key={zone}>
                        <i className="health-swatch" style={{ background: zoneColour(zone) }} />Z{zone}
                    </span>
                ))}
            </div>
        </Card>
    )
}

function ComparisonSection({ comparison }: { comparison: ExerciseComparison }) {
    const colour = exerciseColour(comparison.order)
    const said = verdict(comparison, formatSetWeight)
    const change = (
        value: number | null,
        unit: string,
        format: (v: number) => string = (v) => String(Math.round(v))
    ) =>
        value !== null && Math.abs(value) >= 1 ? (
            <div className="health-muted">
                {value > 0 ? "+" : "−"}
                {format(Math.abs(value))}
                {unit}
            </div>
        ) : null
    const indices = comparison.rows.map((r) => r.index)
    const line = (pick: (r: (typeof comparison.rows)[number]) => SetEffort | null) =>
        comparison.rows.flatMap((r) => {
            const set = pick(r)
            return set?.peak != null ? [[r.index, set.peak] as [number, number]] : []
        })
    const now = line((r) => r.now)
    const then = line((r) => r.then)
    const [low, high] = paddedDomain([...now, ...then].map(([, p]) => p))
    return (
        <div>
            <div className="health-header" style={{ marginBottom: "0.4rem" }}>
                <span>
                    <i className="health-swatch" style={{ background: colour }} /> <strong>{comparison.name}</strong>{" "}
                    <span className="health-muted">
                        vs{" "}
                        {new Date(comparison.previousDate).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short"
                        })}
                    </span>
                </span>
                {comparison.peakChange !== null && (
                    <Pill colour={comparison.peakChange <= 0 ? "var(--health-recovery)" : "var(--health-heart)"}>
                        {comparison.peakChange > 0 ? "+" : ""}
                        {Math.round(comparison.peakChange)} bpm
                    </Pill>
                )}
            </div>
            {now.length + then.length >= 2 && (
                <Plot
                    label={`${comparison.name}: each set's peak now and last time`}
                    height={110}
                    x={[Math.min(...indices) - 0.4, Math.max(...indices) + 0.4]}
                    y={[low, high]}
                    yTicks={niceTicks(low, high, 3, String)}
                    xTicks={indices.map((i) => ({ value: i, label: `Set ${i}` }))}
                    marks={[
                        { kind: "line", points: then, colour: "var(--theme-fg-4a5568)", dashed: true },
                        ...then.map(([x, y]) => ({
                            kind: "dot" as const,
                            x,
                            y,
                            colour: "var(--theme-fg-4a5568)",
                            size: 6
                        })),
                        { kind: "line", points: now, colour },
                        ...now.map(([x, y]) => ({ kind: "dot" as const, x, y, colour }))
                    ]}
                />
            )}
            <table className="health-table">
                <thead>
                    <tr>
                        <th>Set</th>
                        <th>Now</th>
                        <th>Last time</th>
                        <th className="num">Peak</th>
                        <th className="num">Length</th>
                    </tr>
                </thead>
                <tbody>
                    {comparison.rows.map((row) => (
                        <tr key={row.index}>
                            <td style={{ color: colour, fontWeight: 700 }}>{row.index}</td>
                            <td>{describe(row.now)}</td>
                            <td className="health-muted">{describe(row.then)}</td>
                            <td className="num">
                                {bpm(row.now?.peak ?? null)}
                                {change(row.peakChange, "")}
                            </td>
                            <td className="num">
                                {rest(row.now?.duration)}
                                {change(row.durationChange, "s")}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {said && (
                <p className="health-note">
                    {said.easier ? "💚" : "❤️‍🔥"} {said.text}
                </p>
            )}
        </div>
    )
}

function AgainstLastTimeCard({ comparisons }: { comparisons: ExerciseComparison[] }) {
    if (!comparisons.length) {
        return null
    }
    return (
        <Card
            title="🔁 Against last time"
            colour="var(--health-volume)"
            subtitle="Each set's peak heart rate next to the same set the last time you did it"
        >
            {comparisons.map((comparison) => (
                <ComparisonSection key={comparison.exerciseId} comparison={comparison} />
            ))}
        </Card>
    )
}

type Axis = "weight" | "volume" | "relative" | "reps" | "length"
type Response = "peak" | "rise" | "during"
const AXES: { value: Axis; label: string; unit: string }[] = [
    { value: "weight", label: "Weight", unit: "kg" },
    { value: "volume", label: "Volume", unit: "kg" },
    { value: "relative", label: "% of best", unit: "%" },
    { value: "reps", label: "Reps", unit: "reps" },
    { value: "length", label: "Length", unit: "s" }
]
const RESPONSES: { value: Response; label: string }[] = [
    { value: "peak", label: "Peak" },
    { value: "rise", label: "Climb" },
    { value: "during", label: "Average" }
]

function LoadVersusHeartCard({ effort }: { effort: Effort }) {
    const [axis, setAxis] = useState<Axis>("relative")
    const [response, setResponse] = useState<Response>("peak")
    const xOf = (s: SetEffort): number | null =>
        ({
            weight: s.set.weight_kg,
            volume: s.volumeKg,
            relative: s.relativeLoad === null ? null : s.relativeLoad * 100,
            reps: s.set.repetitions,
            length: s.duration
        })[axis]
    const yOf = (s: SetEffort): number | null => ({ peak: s.peak, rise: s.rise, during: s.averageDuring })[response]
    const points = effort.sets.flatMap((s) => {
        const [px, py] = [xOf(s), yOf(s)]
        return px === null || py === null ? [] : [{ set: s, x: px, y: py }]
    })
    const fit = fitLine(points)
    const axisInfo = AXES.find((a) => a.value === axis)!
    const responseLabel = RESPONSES.find((r) => r.value === response)!.label
    const [xLow, xHigh] = paddedDomain(points.map((p) => p.x))
    const [yLow, yHigh] = paddedDomain(points.map((p) => p.y))
    return (
        <Card
            title="⚖️ Heavier against harder"
            colour="var(--health-volume)"
            subtitle="Does more weight cost more heart?"
        >
            <Segmented label="Against" options={AXES} value={axis} onChange={setAxis} />
            <Segmented label="Heart rate" options={RESPONSES} value={response} onChange={setResponse} />
            {points.length === 0 ? (
                <p className="health-note">
                    {axis === "relative"
                        ? "No sets with weight on them to compare with your best."
                        : axis === "length" || response === "during"
                        ? "No sets timed with Start and End."
                        : "No sets to plot."}
                </p>
            ) : (
                <>
                    <Plot
                        label={`${responseLabel} heart rate against ${axisInfo.label.toLowerCase()}`}
                        height={180}
                        x={[xLow, xHigh]}
                        y={[yLow, yHigh]}
                        yTicks={niceTicks(yLow, yHigh, 4, String)}
                        xTicks={niceTicks(xLow, xHigh, 5, String)}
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
                                colour: exerciseColour(p.set.exerciseOrder),
                                size: 9
                            }))
                        ]}
                        pick={(x) => {
                            const p = points.reduce((best, q) => (Math.abs(q.x - x) < Math.abs(best.x - x) ? q : best))
                            return { x: p.x, content: <Callout set={p.set} /> }
                        }}
                    />
                    <p className="health-muted">
                        {axisInfo.label} ({axisInfo.unit}) across, {responseLabel.toLowerCase()} bpm up.
                    </p>
                    {fit && (
                        <p className="health-note">
                            {fit.slope > 0
                                ? `More ${axisInfo.label.toLowerCase()} ${fitStrength(
                                      fit
                                  )} meant a harder heart this session (r = ${fit.correlation.toFixed(2)}).`
                                : `Heart rate ${fitStrength(
                                      fit
                                  )} went the other way to ${axisInfo.label.toLowerCase()} this session (r = ${fit.correlation.toFixed(
                                      2
                                  )}): fatigue or rest likely mattered more.`}
                        </p>
                    )}
                    <ExerciseLegend effort={effort} />
                </>
            )}
        </Card>
    )
}

function ZonesCard({ effort }: { effort: Effort }) {
    const total = ZONES.reduce((sum, z) => sum + effort.zoneSeconds[z], 0)
    if (total <= 0) {
        return null
    }
    return (
        <Card title="🎯 Time in each zone" colour={zoneColour(4)} subtitle={`${formatSeconds(total)} in all`}>
            <div className="sleep-bar" role="img" aria-label="Share of the session in each heart rate zone">
                {ZONES.map((zone) => {
                    const share = effort.zoneSeconds[zone] / total
                    return <span key={zone} style={{ width: `${share * 100}%`, background: zoneColour(zone) }} />
                })}
            </div>
            <ul className="health-list">
                {[...ZONES].reverse().map((zone) => (
                    <li key={zone} className="health-row">
                        <i className="health-swatch" style={{ background: zoneColour(zone) }} />
                        <span className="health-row-main">
                            Zone {zone} · {ZONE_NAMES[zone]}
                        </span>
                        <span className="health-row-end">
                            {formatSeconds(effort.zoneSeconds[zone])}{" "}
                            <span className="health-muted">{formatPercent(effort.zoneSeconds[zone] / total)}</span>
                        </span>
                    </li>
                ))}
            </ul>
            <p className="health-note">
                Zones are shares of your max, {Math.round(effort.maxHeartRate)} bpm: hard from{" "}
                {Math.round(effort.maxHeartRate * 0.8)}, maximum from {Math.round(effort.maxHeartRate * 0.9)}.
            </p>
        </Card>
    )
}

function ByExerciseCard({ effort }: { effort: Effort }) {
    const peaks = effort.exercises.map((e) => e.averagePeak).filter((p): p is number => p !== null)
    const highest = peaks.length ? Math.max(...peaks) : 1
    const lowest = peaks.length ? Math.min(...peaks) : 0
    return (
        <Card title="🏋️ By exercise" subtitle="Average peak, climb and recovery per set">
            {effort.exercises.map((exercise) => (
                <div key={exercise.exerciseId}>
                    <div className="health-header" style={{ marginBottom: "0.3rem" }}>
                        <span>
                            <i className="health-swatch" style={{ background: exerciseColour(exercise.order) }} />{" "}
                            <strong>{exercise.name}</strong>
                        </span>
                        <span>{bpm(exercise.averagePeak)} bpm</span>
                    </div>
                    {/* Spread between the gentlest and hardest exercise, so the differences show. */}
                    <ShareBar
                        fraction={
                            exercise.averagePeak === null
                                ? 0
                                : 0.15 + (0.85 * (exercise.averagePeak - lowest + 1)) / (highest - lowest + 1)
                        }
                        colour={exerciseColour(exercise.order)}
                    />
                    <div className="health-pills" style={{ marginTop: "0.4rem" }}>
                        <Pill>
                            {exercise.sets} {exercise.sets === 1 ? "set" : "sets"}
                        </Pill>
                        <Pill colour="var(--health-climb)">climb +{bpm(exercise.averageRise)}</Pill>
                        <Pill colour="var(--health-recovery)">recovers −{bpm(exercise.averageRecovery)}</Pill>
                        <Pill colour="var(--health-rest)">rest {rest(exercise.averageRest)}</Pill>
                    </div>
                </div>
            ))}
        </Card>
    )
}

function RestCard({ effort }: { effort: Effort }) {
    const rested = effort.sets.filter((s) => s.restBefore !== null)
    const average = sessionAverage(effort, (s) => s.restBefore)
    if (rested.length < 2 || average === null) {
        return null
    }
    const most = Math.max(...rested.map((s) => s.restBefore! / 60), average / 60) * 1.1
    const started = rested.filter((s) => s.before !== null)
    const [low, high] = paddedDomain(started.map((s) => s.before!))
    const x: [number, number] = [0, effort.sets.length + 1]
    const short = rested.filter((s) => s.restBefore! < 75 && (s.before ?? 0) >= effort.maxHeartRate * 0.7)
    return (
        <Card
            title="⏲️ Rest before each set"
            colour="var(--health-rest)"
            subtitle={`Average ${rest(average)}; the dots are the heart rate you started at`}
        >
            <Plot
                label="Minutes of rest before each set"
                height={110}
                x={x}
                y={[0, most]}
                yTicks={niceTicks(0, most, 3, (v) => `${v}m`)}
                marks={[
                    ...rested.map((s) => ({
                        kind: "bar" as const,
                        x: s.number,
                        y0: 0,
                        y1: s.restBefore! / 60,
                        colour: "var(--health-rest)",
                        width: 0.55
                    })),
                    { kind: "hline", y: average / 60, colour: "var(--theme-fg-4a5568)", dashed: true }
                ]}
            />
            {started.length > 0 && (
                <Plot
                    label="The heart rate each set started from"
                    height={90}
                    x={x}
                    y={[low, high]}
                    yTicks={niceTicks(low, high, 2, String)}
                    marks={[
                        {
                            kind: "line",
                            points: started.map((s) => [s.number, s.before!] as [number, number]),
                            colour: "var(--health-heart)"
                        },
                        ...started.map((s) => ({
                            kind: "dot" as const,
                            x: s.number,
                            y: s.before!,
                            colour: "var(--health-heart)",
                            size: 6
                        }))
                    ]}
                />
            )}
            {short.length > 0 && (
                <p className="health-note">
                    ⚠️ {short.length} {short.length === 1 ? "set" : "sets"} started with your heart rate still above{" "}
                    {Math.round(effort.maxHeartRate * 0.7)} bpm after under 75 seconds' rest.
                </p>
            )}
        </Card>
    )
}

function SetListCard({ effort }: { effort: Effort }) {
    return (
        <Card title="🔢 Every set" className="wide">
            <ul className="health-list">
                {effort.sets.map((s) => (
                    <li key={s.set.id} className="health-row">
                        <span className="health-number" style={{ background: exerciseColour(s.exerciseOrder) }}>
                            {s.number}
                        </span>
                        <div className="health-row-main">
                            <span className="health-row-title">
                                {s.exerciseName} · {s.set.repetitions} × {formatSetWeight(s.set.weight_kg)}
                            </span>
                            <span className="health-muted">
                                {[
                                    s.rise !== null && (
                                        <span key="r" style={{ color: "var(--health-climb)" }}>
                                            +{Math.round(s.rise)}
                                        </span>
                                    ),
                                    s.recovery !== null && (
                                        <span key="c" style={{ color: "var(--health-recovery)" }}>
                                            −{Math.round(s.recovery)}/min
                                        </span>
                                    ),
                                    s.duration !== null && <span key="d">⏱ {rest(s.duration)}</span>,
                                    s.restBefore !== null && <span key="b">rest {rest(s.restBefore)}</span>,
                                    s.relativeLoad !== null && (
                                        <span key="l">{formatPercent(s.relativeLoad)} of best</span>
                                    ),
                                    s.estimated && (
                                        <span key="e" title="Time estimated from heart rate">
                                            🪄
                                        </span>
                                    )
                                ]
                                    .filter(Boolean)
                                    .flatMap((part, i) => (i ? [" · ", part] : [part]))}
                            </span>
                        </div>
                        <div className="health-row-end">
                            <div>{bpm(s.peak)}</div>
                            {s.zone && <Pill colour={zoneColour(s.zone)}>{ZONE_NAMES[s.zone]}</Pill>}
                        </div>
                    </li>
                ))}
            </ul>
        </Card>
    )
}

// How hard each set of a session was: the heart rate through it with every
// set marked, each set's climb from where it started, against how heavy it
// was, against last time, time in each zone, and exercise by exercise.
// Mirrors the app's SessionEffortView.
export default function SessionEffort() {
    const { id = "" } = useParams()
    const { state, refreshing, reload } = useHealthLoad<Loaded>(() => load(id), [id])

    return (
        <HealthPage
            state={state}
            refreshing={refreshing}
            onRefresh={reload}
            title="Effort"
            back={{ to: `/go-heavier/sessions/${id}`, label: "Session" }}
        >
            {(loaded) => {
                if (!loaded.workout || !loaded.readings.length) {
                    return (
                        <Card title="No heart rate for this session">
                            <p className="health-note">
                                Record your next session from Log a workout in the TheSammy2010 app with your Apple
                                Watch, and tap Start and End on each set, to see how hard each one was.
                            </p>
                        </Card>
                    )
                }
                const max = resolveMaxHeartRate(maxHeartRateSetting(), loaded.healthWorkouts)
                const effort = computeSessionEffort({
                    workout: loaded.workout,
                    readings: loaded.readings,
                    sets: loaded.sets,
                    names: loaded.names,
                    bestOneRepMax: loaded.best,
                    maxHeartRate: max.bpm,
                    restingHeartRate: loaded.resting
                })
                const previous = new Map(
                    Array.from(loaded.previous.entries()).map(([exerciseId, earlier]) => [
                        exerciseId,
                        {
                            date: earlier.date,
                            effort: computeSessionEffort({
                                workout: earlier.workout,
                                readings: earlier.readings,
                                sets: earlier.sets,
                                names: loaded.names,
                                bestOneRepMax: loaded.best,
                                maxHeartRate: max.bpm,
                                restingHeartRate: null
                            })
                        }
                    ])
                )
                return (
                    <>
                        <p className="health-muted" style={{ marginTop: "-0.6rem", marginBottom: "1rem" }}>
                            {new Date(loaded.workoutTime).toLocaleString("en-GB", {
                                weekday: "long",
                                day: "numeric",
                                month: "long",
                                hour: "2-digit",
                                minute: "2-digit"
                            })}
                        </p>
                        <div className="health-grid">
                            <SummaryCard effort={effort} maxMeasured={max.measured} />
                            <ZonesCard effort={effort} />
                            <TimelineCard effort={effort} readings={loaded.readings} />
                            <HeartCompareCard
                                workout={loaded.workout}
                                readings={loaded.readings}
                                maxHeartRate={max.bpm}
                                healthWorkouts={loaded.healthWorkouts}
                                sessions={loaded.sessions}
                                allSets={loaded.allSets}
                            />
                            <WorkRestCard effort={effort} />
                            <ClimbCard effort={effort} />
                            <AgainstLastTimeCard comparisons={compareWithPrevious(effort, previous)} />
                            <LoadVersusHeartCard effort={effort} />
                            <ByExerciseCard effort={effort} />
                            <RestCard effort={effort} />
                            <SetListCard effort={effort} />
                        </div>
                    </>
                )
            }}
        </HealthPage>
    )
}
