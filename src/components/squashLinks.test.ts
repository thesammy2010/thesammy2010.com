import { squashUrlFor } from "./squashLinks"

const BASE = "https://squash.thesammy2010.com"

describe("squashUrlFor", () => {
    it("sends /squash to the squash site's home", () => {
        expect(squashUrlFor("/squash", "", "", BASE)).toBe(`${BASE}/`)
        expect(squashUrlFor("/squash/", "", "", BASE)).toBe(`${BASE}/`)
    })

    it("keeps the rest of the path, the query and the fragment", () => {
        expect(squashUrlFor("/squash/matches/m1/games/2", "?x=1", "#top", BASE)).toBe(
            `${BASE}/matches/m1/games/2?x=1#top`
        )
        expect(squashUrlFor("/squash/invite/abc%20Be%20my%20friend", "", "", BASE)).toBe(
            `${BASE}/invite/abc%20Be%20my%20friend`
        )
    })

    it("keeps the path of the app's own pages", () => {
        expect(squashUrlFor("/privacy", "", "", BASE)).toBe(`${BASE}/privacy`)
        expect(squashUrlFor("/support", "", "", BASE)).toBe(`${BASE}/support`)
        expect(squashUrlFor("/how2squash/", "", "", BASE)).toBe(`${BASE}/how2squash/`)
    })
})
