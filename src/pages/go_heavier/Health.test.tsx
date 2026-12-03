import React from "react"
import { render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"

import Health from "./Health"
import SessionEffort from "./SessionEffort"
import EffortTrends from "./EffortTrends"
import SleepNight from "./SleepNight"

jest.mock("../../roles", () => ({
    canAccess: () => true,
    useCanAccess: () => true,
    isSignedIn: () => true,
    isAccessReady: () => true,
    subscribeAccess: () => () => {},
    subscribeAccessReady: () => () => {}
}))

jest.mock("../../auth", () => ({
    apiFetch: jest.fn()
}))

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { apiFetch } = require("../../auth")

const start = Date.parse("2026-11-30T18:00:00Z")
const at = (seconds: number) => new Date(start + seconds * 1000).toISOString()

// 100 bpm, climbing to 150 at the end of each set.
const readings: [number, number][] = []
for (let s = 0; s <= 900; s += 5) {
    const bump = [120, 300, 480, 660].reduce((best, peak) => {
        const d = s - peak
        return Math.max(best, d <= 0 && d > -30 ? 50 * (1 + d / 30) : d > 0 && d < 60 ? 50 * (1 - d / 60) : 0)
    }, 0)
    readings.push([s, 100 + bump])
}

const workout = {
    id: "w",
    session_id: "s",
    session_linked_manually: false,
    activity_type: "traditionalStrengthTraining",
    start_time: at(0),
    end_time: at(900),
    duration_seconds: 900,
    active_energy_kcal: 120,
    basal_energy_kcal: 30,
    heart_rate_avg: 118,
    heart_rate_min: 95,
    heart_rate_max: 172,
    average_mets: null,
    effort_score: 7,
    estimated_effort_score: null,
    indoor: true,
    time_zone: null,
    source_name: "Apple Watch",
    device_model: null,
    segments: [
        [60, 330, "Bench"],
        [400, 700, "Squat"]
    ],
    created_at: at(0),
    updated_at: null
}

const set = (id: string, exercise: string, index: number, started: number | null, completed: number | null) => ({
    id,
    session_id: "s",
    exercise_id: exercise,
    index,
    repetitions: 8,
    weight_kg: 60 + index * 2.5,
    bar_weight_kg: null,
    supplementary_weight_kg: null,
    notes: null,
    created_at: at(-60),
    updated_at: null,
    started_at: started === null ? null : at(started),
    completed_at: completed === null ? null : at(completed)
})

const sets = [
    set("b1", "bench", 1, 90, 120),
    set("b2", "bench", 2, 270, 300),
    set("q1", "squat", 1, null, null),
    set("q2", "squat", 2, null, null)
]

const day = {
    date: "2026-11-30",
    sleep_start: "2026-11-29T23:00:00Z",
    sleep_end: "2026-11-30T07:00:00Z",
    sleep_core_minutes: 240,
    sleep_deep_minutes: 70,
    sleep_rem_minutes: 100,
    sleep_awake_minutes: 20,
    sleep_in_bed_minutes: 470,
    sleep_stages: [
        [0, 600, "awake"],
        [600, 9000, "core"],
        [9000, 13000, "deep"],
        [13000, 14000, "awake"],
        [14000, 28800, "rem"]
    ],
    sleep_heart_rate_avg: 55,
    sleep_heart_rate_min: 48,
    sleep_source: "Apple Watch",
    resting_heart_rate: 52,
    hrv_sdnn_ms: 61,
    respiratory_rate: 14.2,
    vo2_max: null,
    sleeping_wrist_temperature_c: null,
    body_mass_kg: 80.4,
    body_fat_pct: null,
    lean_body_mass_kg: null,
    steps: 9000
}

const session = {
    id: "s",
    workout_time: at(0),
    location_id: "l",
    location: "Gym",
    sets: 4,
    exercises: 2,
    repetitions: 32,
    volume_kg: 2000,
    heaviest_weight_kg: 65
}

// Each list's first page, then an empty one.
function respond(url: string) {
    const { pathname, searchParams } = new URL(url)
    const page = Number(searchParams.get("page") ?? "1")
    const paged = (items: unknown[]) => (page === 1 ? items : [])
    const routes: Record<string, unknown> = {
        "/go-heavier/health/workouts": paged([workout]),
        "/go-heavier/health/workouts/w": { ...workout, heart_rate: readings },
        "/go-heavier/health/days": paged([day]),
        "/go-heavier/workouts": paged(sets),
        "/go-heavier/sessions": paged([session]),
        "/go-heavier/sessions/s": session,
        "/go-heavier/exercises": [
            { id: "bench", name: "Bench" },
            { id: "squat", name: "Squat" }
        ]
    }
    const body = routes[pathname]
    return Promise.resolve({
        ok: body !== undefined,
        status: body === undefined ? 404 : 200,
        json: () => Promise.resolve(body)
    })
}

function renderAt(path: string, route: string, element: React.ReactElement) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path={route} element={element} />
            </Routes>
        </MemoryRouter>
    )
}

describe("the Health pages", () => {
    beforeEach(() => {
        apiFetch.mockReset()
        apiFetch.mockImplementation(respond)
        window.localStorage.clear()
    })

    it("shows last night, sleep, recovery and the workouts", async () => {
        renderAt("/go-heavier/health", "/go-heavier/health", <Health />)
        expect(await screen.findByText(/Sleep$/)).toBeInTheDocument()
        expect(screen.getByText(/Recovery/)).toBeInTheDocument()
        expect(screen.getByText(/Effort over time/)).toBeInTheDocument()
        expect(screen.getAllByText("6h 50m").length).toBeGreaterThan(0)
    })

    it("shows a night", async () => {
        renderAt("/go-heavier/health/sleep/2026-11-30", "/go-heavier/health/sleep/:date", <SleepNight />)
        expect(await screen.findByText("Woke up")).toBeInTheDocument()
        expect(screen.getByText("Once")).toBeInTheDocument()
        expect(screen.getByText("14.2 /min")).toBeInTheDocument()
    })

    it("works out each set's effort, timed or placed by heart rate", async () => {
        renderAt("/go-heavier/sessions/s/effort", "/go-heavier/sessions/:id/effort", <SessionEffort />)
        expect(await screen.findByText(/How hard you went/)).toBeInTheDocument()
        expect(screen.getByText(/Work and rest/)).toBeInTheDocument()
        expect(screen.getByText(/2 of 4 sets timed/)).toBeInTheDocument()
        expect(screen.getByText(/Sets that weren't timed are placed/)).toBeInTheDocument()
        expect(screen.getByText(/Every set$/)).toBeInTheDocument()
    })

    it("shows effort over time", async () => {
        renderAt("/go-heavier/effort", "/go-heavier/effort", <EffortTrends />)
        expect(await screen.findByText(/Training load by week/)).toBeInTheDocument()
        expect(screen.getByText(/Recent sessions/)).toBeInTheDocument()
        expect(screen.getByText("The highest any workout reached")).toBeInTheDocument()
    })
})
