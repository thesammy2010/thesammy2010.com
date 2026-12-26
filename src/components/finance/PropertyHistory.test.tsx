import { render, screen } from "@testing-library/react"
import React from "react"

import type { PropertyPoint } from "./api"
import { LongerView, PropertyCharts } from "./PropertyHistory"

const point = (as_of: string, changes: Partial<PropertyPoint> = {}): PropertyPoint => ({
    as_of,
    value_gbp: 100000,
    owed_gbp: -80000,
    equity_gbp: 20000,
    loan_to_value_percent: 80,
    paid_gbp: 1000,
    repaid_gbp: 400,
    interest_gbp: 600,
    rent_gbp: 0,
    put_in_gbp: 21000,
    return_gbp: -1000,
    annual_rent_gbp: null,
    rental_yield_percent: null,
    ...changes
})

describe("PropertyCharts", () => {
    it("shows a loss as one, and nothing about rent without any", () => {
        render(<PropertyCharts rates={null} points={[point("2026-01-31"), point("2026-02-28")]} />)
        expect(screen.getByText("-£1,000")).toHaveClass("finance-over")
        expect(screen.getByText(/£400 came off what you owe and £600 was interest/)).toBeInTheDocument()
        expect(screen.getByRole("img", { name: "Loan to value over time" })).toBeInTheDocument()
        expect(screen.queryByText("Rental yield")).toBeNull()
        expect(screen.queryByText("Rent received")).toBeNull()
    })

    it("charts the yield once it's let", () => {
        const rented = { rent_gbp: 1500, annual_rent_gbp: 6000, rental_yield_percent: 6 }
        render(
            <PropertyCharts
                rates={null}
                points={[point("2026-01-31"), point("2026-02-28", rented), point("2026-03-31", rented)]}
            />
        )
        expect(screen.getByRole("img", { name: "Rental yield over time" })).toBeInTheDocument()
        expect(screen.getByText("Equity and rent received")).toBeInTheDocument()
    })

    it("sets the Bank of England's rates beside the loan to value", () => {
        const rates = {
            bank_rate: [{ as_of: "2025-12-18", rate_percent: 3.75 }],
            fixed_5_year_60_ltv: [{ as_of: "2026-01-31", rate_percent: 3.82 }],
            fixed_5_year_75_ltv: []
        }
        render(<PropertyCharts rates={rates} points={[point("2026-01-31"), point("2026-02-28")]} />)
        expect(screen.getByRole("img", { name: "Mortgage rates over time" })).toBeInTheDocument()
        expect(screen.getByText(/was 3.82% on/)).toBeInTheDocument()
    })

    it("has no loan to value for one owned outright", () => {
        const owned = { owed_gbp: 0, loan_to_value_percent: 0 }
        render(<PropertyCharts rates={null} points={[point("2026-01-31", owned), point("2026-02-28", owned)]} />)
        expect(screen.getByRole("img", { name: "What the property's worth over time" })).toBeInTheDocument()
        expect(screen.queryByText("Loan to value")).toBeNull()
    })

    it("leaves out what can't be told without a deposit or a mortgage", () => {
        const unknown = { put_in_gbp: null, return_gbp: null, paid_gbp: null, repaid_gbp: null, interest_gbp: null }
        render(<PropertyCharts rates={null} points={[point("2026-01-31", unknown), point("2026-02-28", unknown)]} />)
        expect(screen.getByText("You own")).toBeInTheDocument()
        expect(screen.queryByText("You've put in")).toBeNull()
        expect(screen.queryByText("Where your mortgage payments went")).toBeNull()
    })
})

describe("LongerView", () => {
    const area = {
        area: "kingston-upon-hull",
        home_type: "terraced" as const,
        points: [
            { as_of: "2026-01-31", average_gbp: 100000, change_percent: 2 },
            { as_of: "2026-02-28", average_gbp: 101000, change_percent: 3 }
        ]
    }

    it("still has prices when the Bank of England's rates are down", () => {
        render(<LongerView area={area} rates={null} />)
        expect(screen.getByText(/terraced homes in Kingston Upon Hull/)).toBeInTheDocument()
        expect(screen.queryByRole("img", { name: /mortgage rates/ })).toBeNull()
    })

    it("sets growth beside rates", () => {
        const rates = {
            bank_rate: [{ as_of: "2025-12-18", rate_percent: 3.75 }],
            fixed_5_year_60_ltv: [],
            fixed_5_year_75_ltv: [{ as_of: "2026-01-31", rate_percent: 3.94 }]
        }
        render(<LongerView area={area} rates={rates} />)
        expect(screen.getByRole("img", { name: /mortgage rates/ })).toBeInTheDocument()
    })
})
