import { clubLink } from "./clubs"

describe("clubLink", () => {
    it("opens on the copy of the site it was made on", () => {
        expect(clubLink("abc_-1", "https://local.thesammy2010.com:3000")).toBe(
            "https://local.thesammy2010.com:3000/squash/clubs/join/abc_-1"
        )
    })
})
