import React from "react"
import { render, screen, waitFor } from "@testing-library/react"

import { squashApi } from "./api"
import { resetConfigForTests, useRatingSettledAfter } from "./config"
import { ratingToGo } from "./format"

function SettledAfter() {
    return <p>{useRatingSettledAfter()}</p>
}

describe("the squash config", () => {
    beforeEach(() => {
        localStorage.clear()
        resetConfigForTests()
    })
    afterEach(() => jest.restoreAllMocks())

    it("goes by the API's number once it's read, and keeps it for next time", async () => {
        jest.spyOn(squashApi, "config").mockResolvedValue({ rating_settled_after: 15 })

        render(<SettledAfter />)

        expect(await screen.findByText("15")).toBeInTheDocument()
        expect(JSON.parse(localStorage.getItem("squash.config") ?? "{}")).toEqual({ rating_settled_after: 15 })
    })

    it("keeps its own 20 when the API's can't be read", async () => {
        const config = jest.spyOn(squashApi, "config").mockRejectedValue(new Error("offline"))

        render(<SettledAfter />)

        await waitFor(() => expect(config).toHaveBeenCalledTimes(1))
        expect(screen.getByText("20")).toBeInTheDocument()
    })

    it("keeps its own 20 for an API that doesn't send it yet", async () => {
        jest.spyOn(squashApi, "config").mockResolvedValue({})

        render(<SettledAfter />)

        await waitFor(() => expect(localStorage.getItem("squash.config")).toBe("{}"))
        expect(screen.getByText("20")).toBeInTheDocument()
    })

    it("shows the last one read straight away, before reading it again", () => {
        localStorage.setItem("squash.config", JSON.stringify({ rating_settled_after: 12 }))
        jest.spyOn(squashApi, "config").mockReturnValue(new Promise(() => undefined))

        render(<SettledAfter />)

        expect(screen.getByText("12")).toBeInTheDocument()
    })
})

describe("ratingToGo with the API's number", () => {
    it("counts down to it", () => {
        expect(ratingToGo(12, 15)).toBe("Rated after 15 games · 3 to go")
        expect(ratingToGo(17, 15)).toBeNull()
    })
})
