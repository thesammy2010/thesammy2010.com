import React from "react"
import { useParams } from "react-router-dom"

import HealthPage, { Card, useHealthLoad } from "../../components/go_heavier/HealthPage"
import { Hypnogram, StageBar, StageLegend } from "../../components/go_heavier/HealthViews"
import {
    fetchHealthDays,
    formatBpm,
    formatClock,
    formatDayKey,
    formatMinutes,
    formatMs,
    formatPercent,
    HealthDay,
    sleepEfficiency,
    sleepMinutes,
    sleepSummary,
    wakings
} from "../../components/go_heavier/health"

// "38m more than usual"
function comparison(difference: number): string {
    if (Math.abs(difference) < 5) {
        return "About as usual for the last two weeks"
    }
    return `${formatMinutes(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than usual`
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <tr>
            <th scope="row">{label}</th>
            <td className="num">{value}</td>
        </tr>
    )
}

// One night: its stages, how it compares with the two weeks before, and the
// body's measurements. Mirrors the app's SleepNightView.
export default function SleepNight() {
    const { date = "" } = useParams()
    const { state, refreshing, reload } = useHealthLoad<HealthDay[]>(() => fetchHealthDays(), [])

    return (
        <HealthPage
            state={state}
            refreshing={refreshing}
            onRefresh={reload}
            title={formatDayKey(date)}
            back={{ to: "/go-heavier/health", label: "Health" }}
        >
            {(days) => {
                const day = days.find((d) => d.date === date)
                if (!day) {
                    return (
                        <Card>
                            <p className="health-note">No sleep recorded that night.</p>
                        </Card>
                    )
                }
                const recent = sleepSummary(
                    days.filter((d) => d.date < date),
                    14
                )
                const asleep = sleepMinutes(day)
                return (
                    <div className="health-grid">
                        <Card className="wide">
                            <div>
                                <div className="health-big">{formatMinutes(asleep)}</div>
                                <p className="health-muted">
                                    asleep, {formatClock(day.sleep_start)} to {formatClock(day.sleep_end)}
                                    {asleep !== null && recent.averageAsleep !== null && recent.nights >= 3 && (
                                        <> · {comparison(asleep - recent.averageAsleep)}</>
                                    )}
                                </p>
                            </div>
                            {day.sleep_stages && day.sleep_stages.length > 0 && day.sleep_start ? (
                                <Hypnogram stages={day.sleep_stages} start={day.sleep_start} height={200} />
                            ) : (
                                <StageBar day={day} />
                            )}
                            <StageLegend day={day} />
                        </Card>
                        <Card title="Night">
                            <table className="health-table">
                                <tbody>
                                    <Row label="In bed" value={formatMinutes(day.sleep_in_bed_minutes)} />
                                    <Row label="Asleep" value={formatPercent(sleepEfficiency(day))} />
                                    {day.sleep_stages && (
                                        <Row
                                            label="Woke up"
                                            value={
                                                wakings(day.sleep_stages) === 1
                                                    ? "Once"
                                                    : `${wakings(day.sleep_stages)} times`
                                            }
                                        />
                                    )}
                                    <Row label="Recorded by" value={day.sleep_source ?? "—"} />
                                </tbody>
                            </table>
                        </Card>
                        <Card title="Body">
                            <table className="health-table">
                                <tbody>
                                    <Row label="Heart rate asleep" value={formatBpm(day.sleep_heart_rate_avg)} />
                                    <Row label="Lowest" value={formatBpm(day.sleep_heart_rate_min)} />
                                    <Row label="Resting heart rate" value={formatBpm(day.resting_heart_rate)} />
                                    <Row label="HRV" value={formatMs(day.hrv_sdnn_ms)} />
                                    {day.respiratory_rate !== null && (
                                        <Row label="Breathing" value={`${day.respiratory_rate.toFixed(1)} /min`} />
                                    )}
                                    {day.sleeping_wrist_temperature_c !== null && (
                                        <Row
                                            label="Wrist temperature"
                                            value={`${day.sleeping_wrist_temperature_c.toFixed(1)} °C`}
                                        />
                                    )}
                                </tbody>
                            </table>
                        </Card>
                    </div>
                )
            }}
        </HealthPage>
    )
}
