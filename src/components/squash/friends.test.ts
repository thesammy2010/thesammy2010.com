import { inviteLink, linkCode } from "./friends"

describe("inviteLink", () => {
    it("points at the website it's made on", () => {
        expect(inviteLink("abc", "https://local.thesammy2010.com:3000")).toBe(
            "https://local.thesammy2010.com:3000/squash/invite/abc"
        )
        expect(inviteLink("abc", "https://thesammy2010.com")).toBe("https://thesammy2010.com/squash/invite/abc")
    })
})

describe("linkCode", () => {
    it("is the code alone", () => {
        expect(linkCode("8yRiqNiLlx0SuoxZ3Gki1g")).toBe("8yRiqNiLlx0SuoxZ3Gki1g")
    })

    it("leaves out a message stuck on after a space", () => {
        expect(linkCode("8yRiqNiLlx0SuoxZ3Gki1g Be my friend on How2Squash. No app yet? Get it here: https:")).toBe(
            "8yRiqNiLlx0SuoxZ3Gki1g"
        )
        expect(linkCode("8yRiqNiLlx0SuoxZ3Gki1g%20Be%20my%20friend")).toBe("8yRiqNiLlx0SuoxZ3Gki1g")
    })

    it("keeps the dashes and underscores codes have", () => {
        expect(linkCode("wvk-BEsJ3vDZ956Ms4Mavw")).toBe("wvk-BEsJ3vDZ956Ms4Mavw")
        expect(linkCode("a_b")).toBe("a_b")
    })
})
