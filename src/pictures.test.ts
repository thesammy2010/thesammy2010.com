import { API_URL } from "./configs"
import { isUploaded, pictureSrc } from "./pictures"

describe("pictureSrc", () => {
    it("puts the API in front of an uploaded picture's path", () => {
        expect(pictureSrc("/go-heavier/pictures/abc")).toBe(`${API_URL}/go-heavier/pictures/abc`)
    })

    it("leaves a link as it is", () => {
        expect(pictureSrc("https://example.com/bench.png")).toBe("https://example.com/bench.png")
    })

    it("is null without a picture", () => {
        expect(pictureSrc(null)).toBeNull()
        expect(pictureSrc("")).toBeNull()
    })
})

describe("isUploaded", () => {
    it("is true only for a path on the API", () => {
        expect(isUploaded("/squash/pictures/abc")).toBe(true)
        expect(isUploaded("https://example.com/bench.png")).toBe(false)
        expect(isUploaded(undefined)).toBe(false)
    })
})
