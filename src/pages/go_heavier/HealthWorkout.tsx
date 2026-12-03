import React from "react"
import { Link, useParams } from "react-router-dom"

import HealthPage, { Card, useHealthLoad } from "../../components/go_heavier/HealthPage"
import { HeartRateChart, SegmentRows, WorkoutFigures } from "../../components/go_heavier/HealthViews"
import {
    fetchHealthWorkout,
    formatClock,
    HealthWorkoutDetail,
    segmentHeartRates
} from "../../components/go_heavier/health"

// One workout from Health: its figures, heart rate, exercises, and the
// session it's linked to. Mirrors the app's HealthWorkoutView.
export default function HealthWorkout() {
    const { id = "" } = useParams()
    const { state, refreshing, reload } = useHealthLoad<HealthWorkoutDetail>(() => fetchHealthWorkout(id), [id])

    return (
        <HealthPage
            state={state}
            refreshing={refreshing}
            onRefresh={reload}
            title="Workout"
            back={{ to: "/go-heavier/health", label: "Health" }}
        >
            {(workout) => {
                const readings = workout.heart_rate ?? []
                const segments = segmentHeartRates(workout.segments ?? [], readings)
                return (
                    <div className="health-grid">
                        <Card
                            className="wide"
                            title={new Date(workout.start_time).toLocaleDateString("en-GB", {
                                weekday: "long",
                                day: "numeric",
                                month: "long"
                            })}
                            colour="var(--health-load)"
                            subtitle={`${formatClock(workout.start_time)} to ${formatClock(
                                workout.end_time
                            )}, recorded by ${workout.source_name ?? "Apple Health"}`}
                        >
                            <WorkoutFigures workout={workout} />
                            {workout.session_id ? (
                                <div className="health-actions">
                                    <Link
                                        className="health-button"
                                        to={`/go-heavier/sessions/${workout.session_id}/effort`}
                                    >
                                        🔥 How hard was each set?
                                    </Link>
                                    <Link
                                        className="health-button secondary"
                                        to={`/go-heavier/sessions/${workout.session_id}`}
                                    >
                                        Open the session
                                    </Link>
                                </div>
                            ) : (
                                <p className="health-note">
                                    Not linked to a session. It's linked by itself to one logged from two hours before
                                    it started until it ended.
                                </p>
                            )}
                        </Card>
                        {readings.length > 0 && (
                            <Card title="❤️ Heart rate" colour="var(--health-heart)" className="wide">
                                <HeartRateChart readings={readings} segments={segments} />
                            </Card>
                        )}
                        {segments.length > 0 && (
                            <Card title="By exercise">
                                <SegmentRows segments={segments} />
                            </Card>
                        )}
                    </div>
                )
            }}
        </HealthPage>
    )
}
