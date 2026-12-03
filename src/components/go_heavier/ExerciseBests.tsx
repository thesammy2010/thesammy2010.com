import React from "react"

import { formatCount, formatSetWeight } from "./format"
import { formatPercent } from "./health"
import { Card, Metric, ShareBar } from "./HealthPage"
import { SessionSummary } from "./sessions"
import { ExerciseRecord, exerciseRecords, REP_RANGES, repRangeCounts, SetFigures } from "./training"

function Best({
    label,
    record,
    unit,
    colour
}: {
    label: string
    record: ExerciseRecord | null
    unit: string
    colour: string
}) {
    return (
        <div>
            <Metric label={label} value={record ? formatCount(record.value) : "—"} unit={unit} colour={colour} />
            {record && (
                <p className="health-muted">
                    {record.detail},{" "}
                    {new Date(record.date).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "2-digit"
                    })}
                </p>
            )}
        </div>
    )
}

// An exercise's personal bests, and how its sets split by reps. Mirrors the
// app's RecordsCard and RepRangeCard on an exercise.
export default function ExerciseBests({
    exerciseId,
    sets,
    sessions
}: {
    exerciseId: string
    sets: SetFigures[]
    sessions: SessionSummary[]
}) {
    const own = sets.filter((s) => s.exercise_id === exerciseId)
    if (!own.length) {
        return null
    }
    const records = exerciseRecords(exerciseId, own, sessions, formatSetWeight)
    const counts = repRangeCounts(own)
    const total = own.length
    return (
        <div className="health-grid session-health">
            <Card title="🏆 Personal bests" colour="var(--health-time)">
                <div className="health-metrics">
                    <Best label="Est. one-rep max" record={records.oneRepMax} unit="kg" colour="var(--health-heart)" />
                    <Best label="Heaviest" record={records.heaviest} unit="kg" colour="var(--health-load)" />
                    <Best label="Session volume" record={records.volume} unit="kg" colour="var(--health-volume)" />
                    <Best label="Most reps" record={records.reps} unit="reps" colour="var(--health-rest)" />
                </div>
            </Card>
            <Card title="🧱 How you train it" colour="var(--health-rest)" subtitle="Sets by how many reps">
                {REP_RANGES.map(({ range, reps, name }) => (
                    <div key={range}>
                        <div className="health-header" style={{ marginBottom: "0.25rem" }}>
                            <strong>{name}</strong>
                            <span className="health-muted">
                                {reps} reps · {formatPercent(counts[range] / total)}
                            </span>
                        </div>
                        <ShareBar fraction={counts[range] / total} colour="var(--health-rest)" />
                    </div>
                ))}
            </Card>
        </div>
    )
}
