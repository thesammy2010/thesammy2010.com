import React from "react"
import { render, screen, within } from "@testing-library/react"

import { FigureRow } from "./api"
import FigureTable, { toneClass } from "./FigureTable"

const rows: FigureRow[] = [
    {
        key: "last_30_days",
        label: "Last 30 days",
        figures: [
            { key: "games", label: "Games", value: "3" },
            { key: "games_won", label: "Games won", value: "67%", detail: "2 of 3" },
            { key: "points_won", label: "Points won", value: "28" }
        ]
    },
    {
        key: "all_time",
        label: "All time",
        figures: [
            { key: "games", label: "Games", value: "4" },
            { key: "games_won", label: "Games won", value: "75%", detail: "3 of 4" },
            { key: "points_won", label: "Points won", value: "39" }
        ]
    }
]

describe("FigureTable", () => {
    it("draws the API's rows as they come, the first row's labels as headings", () => {
        render(<FigureTable rows={rows} />)

        // The empty corner is hidden, so not a heading
        expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
            "Games",
            "Games won",
            "Points won"
        ])
        const allTime = screen.getByRole("row", { name: /All time/ })
        expect(within(allTime).getByText("75%")).toHaveAttribute("title", "3 of 4")
        expect(within(allTime).getByText("39")).toBeInTheDocument()
    })

    it("draws nothing with no rows", () => {
        const { container } = render(<FigureTable rows={[]} />)

        expect(container).toBeEmptyDOMElement()
    })

    it("colours a win or a loss, and nothing for a tone it doesn't know", () => {
        expect(toneClass("win")).toBe("squash-tone-win")
        expect(toneClass("loss")).toBe("squash-tone-loss")
        expect(toneClass("neutral")).toBe("")
        expect(toneClass("sparkly")).toBe("")
        expect(toneClass(null)).toBe("")
    })
})
