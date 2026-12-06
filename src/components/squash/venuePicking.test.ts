import { Match, Venue } from "./api"
import { recentVenueIds, venueChoices, venueMatches, venueNamed } from "./venuePicking"

const venue = (id: string, name: string, is_active = true) =>
    ({ id, name, address: null, notes: null, is_active }) as Venue
const match = (venue_id: string | null, daysAgo: number, status = "completed") =>
    ({ venue_id, status, played_at: new Date(Date.UTC(2026, 11, 6) - daysAgo * 86_400_000).toISOString() }) as Match
const now = new Date(Date.UTC(2026, 11, 6))

test("venues by when they were last played at, leaving out those to come", () => {
    const matches = [
        match("harrow", 5),
        match("vale", 1),
        match("harrow", 2),
        match("queens", -1, "scheduled"),
        match(null, 0)
    ]
    expect(recentVenueIds(matches, now)).toEqual(["vale", "harrow"])
})

test("offers where you've played first, then the rest by name, not those no longer used", () => {
    const venues = [venue("b", "Balham"), venue("z", "Zed"), venue("h", "Harrow"), venue("o", "Old", false)]
    expect(venueChoices(venues, ["z", "h"]).map((v) => v.id)).toEqual(["z", "h", "b"])
    // Unless it's the one the match is already at
    expect(venueChoices(venues, [], "o").map((v) => v.id)).toEqual(["b", "h", "o", "z"])
})

test("finds a venue by its exact name, ignoring case and spaces at the ends", () => {
    const venues = [venue("h", "Harrow Leisure Centre")]
    expect(venueNamed(venues, "  harrow leisure centre ")?.id).toBe("h")
    expect(venueNamed(venues, "Harrow")).toBeUndefined()
    expect(venueNamed(venues, " ")).toBeUndefined()
})

test("searches venues by name or postcode, with or without its space", () => {
    const harrow = { ...venue("h", "Harrow Leisure Centre"), address: "Christchurch Avenue, Harrow HA3 5BD" }
    expect(venueMatches(harrow, "")).toBe(true)
    expect(venueMatches(harrow, "leisure")).toBe(true)
    expect(venueMatches(harrow, "HA3 5BD")).toBe(true)
    expect(venueMatches(harrow, "ha35bd")).toBe(true)
    expect(venueMatches(harrow, "SW1")).toBe(false)
    expect(venueMatches(venue("s", "Somewhere"), "HA3")).toBe(false)
})
