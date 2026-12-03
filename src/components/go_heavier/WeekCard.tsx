import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"

import { canAccess } from "../../roles"
import { formatTonnes } from "./format"
import { fetchHealthDays, formatBpm, formatMinutes, HealthDay, sleepMinutes } from "./health"
import { Card, HEALTH_ROUTE, Metric } from "./HealthPage"
import Plot from "./Plot"
import { fetchAllSessions, SessionSummary } from "./sessions"
import { trainingWeek } from "./training"

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"]

// The latest night with sleep and the latest resting heart rate and HRV,
// for someone who can read Health.
function RecoveryGlance({ days }: { days: HealthDay[] }) {
    const lastNight = [...days].reverse().find((d) => sleepMinutes(d) !== null)
    const latest = [...days].reverse().find((d) => d.resting_heart_rate !== null || d.hrv_sdnn_ms !== null)
    if (!lastNight && !latest) {
        return null
    }
    return (
        <Card
            title="❤️ Recovery"
            colour="var(--health-sleep-deep)"
            action={
                <Link className="health-back" to="/go-heavier/health">
                    Health ›
                </Link>
            }
        >
            <div className="health-metrics">
                <Metric label="Sleep" value={formatMinutes(lastNight ? sleepMinutes(lastNight) : null)} />
                <Metric label="Resting" value={formatBpm(latest?.resting_heart_rate)} colour="var(--health-heart)" />
                <Metric
                    label="HRV"
                    value={latest?.hrv_sdnn_ms == null ? "—" : `${Math.round(latest.hrv_sdnn_ms)} ms`}
                    colour="var(--health-hrv)"
                />
            </div>
        </Card>
    )
}

// This week at a glance: which days, how much, against last week, and the
// streak of weeks trained. Mirrors the app's dashboard WeekCard.
export default function WeekCard() {
    const [sessions, setSessions] = useState<SessionSummary[] | null>(null)
    const [days, setDays] = useState<HealthDay[]>([])

    useEffect(() => {
        let cancelled = false
        fetchAllSessions().then(
            (all) => !cancelled && setSessions(all),
            () => undefined
        )
        if (canAccess("GET", HEALTH_ROUTE)) {
            fetchHealthDays().then(
                (all) => !cancelled && setDays(all),
                () => undefined
            )
        }
        return () => {
            cancelled = true
        }
    }, [])

    if (!sessions) {
        return null
    }
    const week = trainingWeek(sessions)
    const most = Math.max(...week.recentVolumes.map((w) => w.volumeKg), 1)
    const change = week.volumeKg - week.lastWeekVolumeKg
    return (
        <div className="health-grid dashboard-week">
            <Card
                title="📅 This week"
                colour="var(--health-load)"
                subtitle={
                    week.streak > 0
                        ? `${week.streak} ${week.streak === 1 ? "week" : "weeks"} in a row`
                        : "Train this week to start a streak"
                }
            >
                <div className="health-week">
                    {week.days.map((day, i) => (
                        <div
                            key={day.date}
                            className={`health-week-day ${day.trained ? "trained" : ""} ${day.isToday ? "today" : ""}`}
                        >
                            <span className="health-week-mark" />
                            {WEEKDAYS[i]}
                        </div>
                    ))}
                </div>
                <div className="health-metrics">
                    <Metric label="Sessions" value={week.sessions} colour="var(--health-load)" />
                    <Metric label="Sets" value={week.sets} colour="var(--health-rest)" />
                    <Metric label="Volume" value={formatTonnes(week.volumeKg)} colour="var(--health-volume)" />
                </div>
                <p className="health-note">
                    Last week: {week.lastWeekSessions} {week.lastWeekSessions === 1 ? "session" : "sessions"},{" "}
                    {formatTonnes(week.lastWeekVolumeKg)}
                    {week.lastWeekVolumeKg > 0 &&
                        ` (${change >= 0 ? "+" : "−"}${formatTonnes(Math.abs(change))} this week so far)`}
                </p>
                <Plot
                    label="Volume over the last twelve weeks"
                    height={60}
                    x={[-0.5, week.recentVolumes.length - 0.5]}
                    y={[0, most]}
                    marks={week.recentVolumes.map((w, i) => ({
                        kind: "bar" as const,
                        x: i,
                        y0: 0,
                        y1: w.volumeKg,
                        colour: "var(--health-volume)",
                        width: 0.7,
                        opacity: i === week.recentVolumes.length - 1 ? 1 : 0.55
                    }))}
                    pick={(x) => {
                        const i = Math.min(Math.max(Math.round(x), 0), week.recentVolumes.length - 1)
                        const w = week.recentVolumes[i]
                        return {
                            x: i,
                            content: (
                                <>
                                    <strong>{formatTonnes(w.volumeKg)}</strong>
                                    Week of{" "}
                                    {new Date(w.week).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                                </>
                            )
                        }
                    }}
                />
            </Card>
            <RecoveryGlance days={days} />
        </div>
    )
}
