// The API's GET /squash/config (its ADR 0017): switches and the numbers
// behind rules, so a change reaches the website with an API deploy. Kept in
// this browser for the next visit, read afresh once a page load, and the
// website's own numbers stand in until it's been read.
import { useSyncExternalStore } from "react"
import { SquashConfig, squashApi } from "./api"
import { RATING_SETTLED_AFTER } from "./format"

const KEY = "squash.config"
const listeners = new Set<() => void>()
let saved: SquashConfig | null = null
let fetched = false

function read(): SquashConfig {
    if (saved) return saved
    try {
        saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as SquashConfig
    } catch {
        // Blocked storage, as in a private window, or something unreadable.
        saved = {}
    }
    return saved
}

export function saveConfig(config: SquashConfig): void {
    saved = config
    try {
        localStorage.setItem(KEY, JSON.stringify(config))
    } catch {
        // Kept for this visit only.
    }
    listeners.forEach((listener) => listener())
}

// Once a page load, on first use. A failure, such as someone not yet let
// in, keeps what was last read.
function refresh(): void {
    if (fetched) return
    fetched = true
    squashApi
        .config()
        .then(saveConfig)
        .catch(() => undefined)
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener)
    refresh()
    return () => listeners.delete(listener)
}

export function useSquashConfig(): SquashConfig {
    return useSyncExternalStore(subscribe, read, read)
}

// How many rated games a rating is provisional for: the API's, else 20.
export function useRatingSettledAfter(): number {
    return useSquashConfig().rating_settled_after ?? RATING_SETTLED_AFTER
}

// For the tests: forget what's been read, as a new page load would.
export function resetConfigForTests(): void {
    saved = null
    fetched = false
}
