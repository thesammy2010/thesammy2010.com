// One set as the API's /go-heavier/workouts returns it, and the requests
// the Health and effort pages make for them.
import { API_URL, ApiError } from "../../configs"
import { apiFetch } from "../../auth"
import { dedupeById } from "./pagination"

export interface WorkoutSet {
    id: string
    session_id: string
    exercise_id: string
    // Its number within its exercise in the session, from 1.
    index: number
    repetitions: number
    weight_kg: number
    bar_weight_kg: number | null
    supplementary_weight_kg: number | null
    notes: string | null
    created_at: string
    updated_at: string | null
    // From the app's Start and End buttons while logging. Null for sets
    // logged before there were any, or on the site; a set ended without
    // being started has only the finish.
    started_at?: string | null
    completed_at?: string | null
}

// How long a set took, in seconds, when both ends are known.
export function setDuration(set: Pick<WorkoutSet, "started_at" | "completed_at">): number | null {
    if (!set.started_at || !set.completed_at) {
        return null
    }
    return (Date.parse(set.completed_at) - Date.parse(set.started_at)) / 1000
}

const MAX_PAGES = 500

// Every set, or every set of one session, walking the pages until one comes
// back empty.
export async function fetchSets(sessionId?: string): Promise<WorkoutSet[]> {
    const all: WorkoutSet[] = []
    for (let page = 1; page <= MAX_PAGES; page++) {
        const params = new URLSearchParams({ page: String(page) })
        if (sessionId) {
            params.set("session_id", sessionId)
        }
        const response = await apiFetch(`${API_URL}/go-heavier/workouts?${params}`)
        if (!response.ok) {
            throw new ApiError(response.status, "Failed to load sets")
        }
        const items: WorkoutSet[] = await response.json()
        if (!items.length) {
            break
        }
        all.push(...items)
    }
    return dedupeById(all)
}
