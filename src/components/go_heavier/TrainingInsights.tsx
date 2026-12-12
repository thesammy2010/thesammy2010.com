import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"

import { API_URL } from "../../configs"
import { apiFetch } from "../../auth"
import { formatSetWeight } from "./format"
import { Card, Segmented } from "./HealthPage"
import { describeRecord, PersonalBest, recentRecords, workoutSuggestions, WorkoutSuggestion } from "./progress"
import { fetchAllSessions, SessionSummary } from "./sessions"
import { fetchSets, WorkoutSet } from "./sets"
import "./Progress.css"

interface Exercise {
    id: string
    name: string
    muscle_group: string | null
}

interface Loaded {
    sessions: SessionSummary[]
    sets: WorkoutSet[]
    exercises: Exercise[]
}

const RECORD_DAYS = 30
const RECORDS_SHOWN = 8

const shortDate = (time: number | string) =>
    new Date(time).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })

const relative = (time: number): string => {
    const days = Math.round((Date.now() - time) / 86_400_000)
    return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`
}

// Named after the muscles it works most, else its first exercise.
function suggestionLabel(suggestion: WorkoutSuggestion, groups: Map<string, string | null>, index: number): string {
    const counts = new Map<string, number>()
    suggestion.items.forEach((item) => {
        const group = groups.get(item.exerciseId)
        if (group) {
            counts.set(group, (counts.get(group) ?? 0) + 1)
        }
    })
    const top = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 2)
        .map(([group]) => group.charAt(0).toUpperCase() + group.slice(1))
    return top.length ? top.join(" & ") : suggestion.items[0]?.name ?? `Option ${index + 1}`
}

// A recent workout whose turn it is again, each exercise nudged on from last
// time. Mirrors the app's SuggestionCard.
function SuggestionCard({ suggestions, exercises }: { suggestions: WorkoutSuggestion[]; exercises: Exercise[] }) {
    const [picked, setPicked] = useState(0)
    const suggestion = suggestions[Math.min(picked, suggestions.length - 1)]
    const groups = new Map(exercises.map((e) => [e.id, e.muscle_group]))
    const often = suggestion.timesDone > 1 ? `, done ${suggestion.timesDone} times lately` : ""
    return (
        <Card
            title="✨ Suggested next"
            colour="var(--health-load)"
            subtitle={`Like ${shortDate(suggestion.basedOn.workout_time)} at ${suggestion.basedOn.location}${often}`}
            action={
                <Link className="health-back" to={`/go-heavier/sessions/${suggestion.basedOn.id}`}>
                    That session ›
                </Link>
            }
        >
            {suggestions.length > 1 && (
                <Segmented
                    label="Suggested workout"
                    value={picked}
                    onChange={setPicked}
                    options={suggestions.map((s, i) => ({ value: i, label: suggestionLabel(s, groups, i) }))}
                />
            )}
            <ul className="progress-list">
                {suggestion.items.map((item) => (
                    <li key={item.exerciseId}>
                        <div>
                            <Link to={`/go-heavier/exercises/${item.exerciseId}`}>
                                <strong>{item.name}</strong>
                            </Link>
                            <p className="health-muted">
                                Last: {item.lastRepetitions} × {formatSetWeight(item.lastWeightKg)}, {relative(item.lastDone)}
                            </p>
                        </div>
                        <div className="progress-target">
                            <strong>
                                {item.sets} × {item.repetitions}
                            </strong>
                            <span className={item.step === "heavier" ? "progress-up" : "progress-reps"}>
                                {item.step === "heavier" ? "↑" : "+1 rep"} {formatSetWeight(item.weightKg)}
                            </span>
                        </div>
                    </li>
                ))}
            </ul>
            <p className="health-muted">
                Hit the reps on every set last time and the weight goes up; otherwise one more rep. Start it from
                the app to log it set by set.
            </p>
        </Card>
    )
}

function RecordsCard({
    records,
    names
}: {
    records: { set: WorkoutSet; session: SessionSummary; record: PersonalBest }[]
    names: Map<string, string>
}) {
    return (
        <Card title="🏆 Recent records" colour="var(--health-time)" subtitle={`Personal bests in the last ${RECORD_DAYS} days`}>
            {records.length === 0 ? (
                <p className="health-muted">No new bests lately. The next heavier set will show here.</p>
            ) : (
                <ul className="progress-list">
                    {records.slice(0, RECORDS_SHOWN).map(({ set, session, record }) => {
                        const { title, detail } = describeRecord(record, formatSetWeight)
                        return (
                            <li key={set.id}>
                                <div>
                                    <Link to={`/go-heavier/exercises/${set.exercise_id}`}>
                                        <strong>{names.get(set.exercise_id) ?? "Exercise"}</strong>
                                    </Link>
                                    <p className="health-muted">
                                        {title}, {detail}
                                    </p>
                                </div>
                                <div className="progress-target">
                                    <strong>
                                        {set.repetitions} × {formatSetWeight(set.weight_kg)}
                                    </strong>
                                    <Link className="health-muted" to={`/go-heavier/sessions/${session.id}`}>
                                        {shortDate(session.workout_time)}
                                    </Link>
                                </div>
                            </li>
                        )
                    })}
                </ul>
            )}
        </Card>
    )
}

// What every set logged says about what's next: a suggested workout and the
// records set lately. Loads the whole history, so it comes in after the rest
// of the dashboard and shows nothing if that fails.
export default function TrainingInsights() {
    const [loaded, setLoaded] = useState<Loaded | null>(null)

    useEffect(() => {
        let cancelled = false
        Promise.all([
            fetchAllSessions(),
            fetchSets(),
            apiFetch(`${API_URL}/go-heavier/exercises`).then((r) => (r.ok ? r.json() : []))
        ]).then(
            ([sessions, sets, exercises]) => !cancelled && setLoaded({ sessions, sets, exercises }),
            () => undefined
        )
        return () => {
            cancelled = true
        }
    }, [])

    if (!loaded) {
        return null
    }
    const names = new Map(loaded.exercises.map((e) => [e.id, e.name]))
    const suggestions = workoutSuggestions(loaded.sessions, loaded.sets, names)
    const records = recentRecords(loaded.sets, loaded.sessions, Date.now() - RECORD_DAYS * 86_400_000)
    return (
        <div className="health-grid dashboard-week">
            {suggestions.length > 0 && <SuggestionCard suggestions={suggestions} exercises={loaded.exercises} />}
            <RecordsCard records={records} names={names} />
        </div>
    )
}
