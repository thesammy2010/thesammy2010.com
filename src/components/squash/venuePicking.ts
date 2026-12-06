import { Match, Venue } from "./api"

// Venue ids from matches, the one last played at first. Arranged matches
// still to come, and those with nowhere set, don't count.
export function recentVenueIds(matches: Match[], now: Date = new Date()): string[] {
    const seen = new Map<string, number>()
    for (const match of matches) {
        if (match.status === "scheduled" || !match.venue_id || !match.played_at) {
            continue
        }
        const played = new Date(match.played_at).getTime()
        if (played > now.getTime()) {
            continue
        }
        seen.set(match.venue_id, Math.max(seen.get(match.venue_id) ?? 0, played))
    }
    return Array.from(seen.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id)
}

// Those to offer, where you've played lately first and then the rest by
// name: active ones, and the one already set even if it no longer is.
export function venueChoices(venues: Venue[], recent: string[], current?: string | null): Venue[] {
    const offered = venues.filter((v) => v.is_active || v.id === current)
    const rank = (v: Venue) => {
        const i = recent.indexOf(v.id)
        return i === -1 ? recent.length : i
    }
    return [...offered].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

// The venue a typed name means: exactly that name, ignoring case and spaces
// at either end, so picking from the list or typing it in both work.
export function venueNamed(venues: Venue[], typed: string): Venue | undefined {
    const name = typed.trim().toLocaleLowerCase()
    return name ? venues.find((v) => v.name.toLocaleLowerCase() === name) : undefined
}

// Whether a venue matches a search, by name or address. Spaces are ignored
// in the address, so "ha35bd" finds "HA3 5BD".
export function venueMatches(venue: Venue, search: string): boolean {
    const typed = search.trim().toLocaleLowerCase()
    if (!typed) {
        return true
    }
    if (venue.name.toLocaleLowerCase().includes(typed)) {
        return true
    }
    const squashed = (text: string) => text.replace(/\s+/g, "").toLocaleLowerCase()
    return !!venue.address && squashed(venue.address).includes(squashed(typed))
}
