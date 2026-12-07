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

// Whether a venue matches a search, by name, town or address. Spaces are
// ignored, so "ha35bd" finds "HA3 5BD" and "stalbans" finds "St. Albans".
export function venueMatches(venue: Venue, search: string): boolean {
    const squashed = (text: string) => text.replace(/[\s.]+/g, "").toLocaleLowerCase()
    const typed = squashed(search)
    if (!typed) {
        return true
    }
    return [venue.name, venue.town, venue.address].some((text) => !!text && squashed(text).includes(typed))
}

// What picks a venue out in a list beside its name: its town, then its
// address.
export function venueDetail(venue: Venue): string | null {
    return [venue.town, venue.address].filter(Boolean).join(" · ") || null
}

// The closest venue still played at, and how far in metres, of those that
// say where they are.
export function nearestVenue(venues: Venue[], latitude: number, longitude: number): [Venue, number] | null {
    const radians = (degrees: number) => (degrees * Math.PI) / 180
    let best: [Venue, number] | null = null
    for (const venue of venues) {
        if (!venue.is_active || venue.latitude == null || venue.longitude == null) {
            continue
        }
        // Haversine, on a round Earth: near enough for a few miles.
        const dLat = radians(venue.latitude - latitude)
        const dLng = radians(venue.longitude - longitude)
        const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(radians(latitude)) * Math.cos(radians(venue.latitude)) * Math.sin(dLng / 2) ** 2
        const metres = 2 * 6_371_000 * Math.asin(Math.sqrt(a))
        if (!best || metres < best[1]) {
            best = [venue, metres]
        }
    }
    return best
}
