import { inviteLink } from "./friends"

describe("inviteLink", () => {
    it("points at the website it's made on", () => {
        expect(inviteLink("abc", "https://local.thesammy2010.com:3000")).toBe(
            "https://local.thesammy2010.com:3000/squash/invite/abc"
        )
        expect(inviteLink("abc", "https://thesammy2010.com")).toBe("https://thesammy2010.com/squash/invite/abc")
    })
})
