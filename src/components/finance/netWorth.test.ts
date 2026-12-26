import type { Account, AccountWorth, NetWorthPoint } from "./api"
import {
    areaName,
    areaSlug,
    byGroup,
    changeOverYear,
    dayNumber,
    flipIfOwed,
    formatAsOf,
    formatChange,
    parseMoney,
    ratesOn,
    readDrafts
} from "./netWorth"

const bank = { id: "bank", kind: "current", provider: "Bank", name: "Current" } as Account
const card = { id: "card", kind: "credit_card", provider: "Bank", name: "Card" } as Account

describe("parseMoney", () => {
    it("reads amounts as they're copied from a bank", () => {
        expect(parseMoney("£1,234.50")).toBe(1234.5)
        expect(parseMoney(" -20 ")).toBe(-20)
        expect(parseMoney("0")).toBe(0)
    })

    it("gives null for anything else", () => {
        expect(parseMoney("")).toBeNull()
        expect(parseMoney("12abc")).toBeNull()
        expect(parseMoney("1e5")).toBeNull()
    })
})

describe("flipIfOwed", () => {
    it("turns what's owed negative, and an overpaid card positive", () => {
        expect(flipIfOwed("mortgage", 100)).toBe(-100)
        expect(flipIfOwed("credit_card", -5)).toBe(5)
        expect(flipIfOwed("shared_expense", -5)).toBe(-5)
        expect(Object.is(flipIfOwed("credit_card", 0), 0)).toBe(true)
    })
})

describe("readDrafts", () => {
    it("sends only the accounts with something typed", () => {
        const drafts = { card: { amount: "50", cash: "", contributed: "" } }

        expect(readDrafts([bank, card], drafts)).toEqual({
            balances: [{ account_id: "card", amount_gbp: -50, cash_gbp: null, contributed_gbp: null }]
        })
    })

    it("sends a zero", () => {
        const result = readDrafts([bank], { bank: { amount: "0", cash: "", contributed: "" } })

        expect(result).toEqual({
            balances: [{ account_id: "bank", amount_gbp: 0, cash_gbp: null, contributed_gbp: null }]
        })
    })

    it("names the account with something wrong", () => {
        expect(readDrafts([bank], { bank: { amount: "ten", cash: "", contributed: "" } })).toEqual({
            error: "Bank Current has something that isn't an amount"
        })
        expect(readDrafts([bank], { bank: { amount: "", cash: "", contributed: "9" } })).toEqual({
            error: "Bank Current needs a balance too"
        })
    })
})

it("groups accounts, the biggest first either side of zero", () => {
    const worth = (name: string, group: string, amount_gbp: number) => ({ name, group, amount_gbp }) as AccountWorth
    const groups = byGroup([
        worth("small debt", "long_term_debt", -1),
        worth("big debt", "long_term_debt", -9),
        worth("savings", "cash", 5)
    ])

    expect(groups.map((g) => [g.label, g.accounts.map((a) => a.name)])).toEqual([
        ["Cash", ["savings"]],
        ["Long-term debt", ["big debt", "small debt"]]
    ])
})

it("shows which way a change went", () => {
    expect([formatChange(120), formatChange(-30), formatChange(0.2), formatChange(null)]).toEqual([
        "+£120",
        "-£30",
        "£0",
        "—"
    ])
})

it("gives the year of a day that isn't in this one", () => {
    const now = new Date(2026, 5, 1)

    expect(formatAsOf("2026-03-01", now)).toBe("1 Mar")
    expect(formatAsOf("2025-03-01", now)).toBe("1 Mar 2025")
})

it("counts days evenly over a clock change", () => {
    expect(dayNumber("2026-03-30") - dayNumber("2026-03-28")).toBe(2)
})

it("compares with twelve months before, once there are that many", () => {
    const points = Array.from({ length: 13 }, (_, i) => ({ total_gbp: i * 10 }) as NetWorthPoint)

    expect(changeOverYear(points)).toBe(120)
    expect(changeOverYear(points.slice(1))).toBeNull()
})

describe("ratesOn", () => {
    it("carries each rate forward until the next", () => {
        const rates = [
            { as_of: "2026-01-31", rate_percent: 4 },
            { as_of: "2026-03-05", rate_percent: 4.5 }
        ]
        expect(ratesOn(["2026-01-30", "2026-01-31", "2026-02-28", "2026-03-31"], rates)).toEqual([null, 4, 4, 4.5])
    })
})

describe("areaSlug", () => {
    it("is how the price index has it", () => {
        expect(areaSlug(" Kingston upon Hull ")).toBe("kingston-upon-hull")
        expect(areaSlug("King's Lynn")).toBe("kings-lynn")
        expect(areaName("kingston-upon-hull")).toBe("Kingston Upon Hull")
    })
})
