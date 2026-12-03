import type { Merchant, Transaction } from "./api"
import { alike, duplicateGroups } from "./merchantDuplicates"
import { allDue, allSuggested, dueGbp, makePlan, monthKey, sameDay } from "./recurring"

const november = { year: 2026, month: 11 }

function spend(
    id: string,
    on: string,
    amount: number,
    {
        merchant = "netflix",
        category = "subs",
        recurring = true,
        note = null,
        relatedTo = null
    }: {
        merchant?: string | null
        category?: string | null
        recurring?: boolean | null
        note?: string | null
        relatedTo?: string | null
    } = {}
): Transaction {
    return {
        id,
        spent_on: on,
        amount_gbp: amount,
        original_amount: null,
        original_currency: null,
        payment_method_id: "card",
        merchant_id: merchant,
        category_id: category,
        description: note,
        is_necessary: null,
        is_recurring: recurring,
        with_partner: null,
        time_of_day: null,
        related_to_id: relatedTo,
        relation: relatedTo ? "fee" : null,
        created_at: "",
        updated_at: ""
    }
}

describe("a month's recurring spends", () => {
    it("has last month's recurring spend due on the same day", () => {
        const plan = makePlan(november, [], [spend("a", "2026-10-14", 10.99)])
        const due = allDue(plan)

        expect(due.map((d) => d.expectedOn)).toEqual(["2026-11-14"])
        expect(due[0].request.spent_on).toBe("2026-11-14")
        expect(due[0].request.is_recurring).toBe(true)
        expect(dueGbp({ due })).toBe(10.99)
    })

    it("doesn't have one added already as due", () => {
        const plan = makePlan(november, [spend("b", "2026-11-14", 12.99)], [spend("a", "2026-10-14", 10.99)])

        expect(allDue(plan)).toEqual([])
        expect(plan.groups[0].added.map((s) => s.id)).toEqual(["b"])
    })

    it("counts one added without marking if the amount's much the same", () => {
        const plan = makePlan(
            november,
            [spend("b", "2026-11-14", 11.5, { recurring: null })],
            [spend("a", "2026-10-14", 10.99)]
        )

        expect(allDue(plan)).toEqual([])
    })

    it("doesn't count an unmarked spend for a different amount", () => {
        const plan = makePlan(
            november,
            [spend("b", "2026-11-02", 64, { merchant: "tesco", category: "groceries", recurring: null })],
            [spend("a", "2026-10-01", 20, { merchant: "tesco", category: "groceries" })]
        )

        expect(allDue(plan).map((d) => d.id)).toEqual(["a"])
    })

    it("groups two from one merchant and counts them apart", () => {
        const plan = makePlan(
            november,
            [spend("c", "2026-11-01", 1800, { merchant: "bank", category: "mortgage" })],
            [
                spend("a", "2026-10-01", 1800, { merchant: "bank", category: "mortgage" }),
                spend("b", "2026-10-05", 30, { merchant: "bank", category: "insurance" })
            ]
        )

        expect(plan.groups).toHaveLength(1)
        expect(plan.groups[0].due.map((d) => d.id)).toEqual(["b"])
        expect(plan.groups[0].added.map((s) => s.id)).toEqual(["c"])
    })

    it("uses the last day of a shorter month", () => {
        expect(sameDay("2026-01-31", { year: 2026, month: 2 })).toBe("2026-02-28")
    })

    it("doesn't copy a fee", () => {
        const plan = makePlan(november, [], [spend("f", "2026-10-14", 1, { relatedTo: "a" })])

        expect(allDue(plan)).toEqual([])
    })

    it("suggests one every month for much the same", () => {
        const plan = makePlan(november, [], [], {
            [monthKey({ year: 2026, month: 10 })]: [
                spend("g3", "2026-10-03", 32, { merchant: "gym", category: "fitness", recurring: null })
            ],
            [monthKey({ year: 2026, month: 9 })]: [
                spend("g2", "2026-09-03", 32, { merchant: "gym", category: "fitness", recurring: null })
            ],
            [monthKey({ year: 2026, month: 8 })]: [
                spend("g1", "2026-08-04", 30, { merchant: "gym", category: "fitness", recurring: null })
            ]
        })
        const suggested = allSuggested(plan)

        expect(suggested.map((s) => s.id)).toEqual(["g3"])
        expect(suggested[0].amounts).toEqual([32, 32, 30])
        expect(suggested[0].request.spent_on).toBe("2026-11-03")
        expect(suggested[0].request.is_recurring).toBe(true)
    })

    it("doesn't suggest one missing a month or varying", () => {
        const plan = makePlan(november, [], [], {
            "2026-10": [
                spend("g3", "2026-10-03", 32, { merchant: "gym", recurring: null }),
                spend("p3", "2026-10-09", 80, { merchant: "pub", recurring: null })
            ],
            "2026-09": [spend("p2", "2026-09-09", 12, { merchant: "pub", recurring: null })],
            "2026-08": [
                spend("g1", "2026-08-03", 32, { merchant: "gym", recurring: null }),
                spend("p1", "2026-08-09", 40, { merchant: "pub", recurring: null })
            ]
        })

        expect(allSuggested(plan)).toEqual([])
    })

    it("doesn't suggest one already in this month", () => {
        const plan = makePlan(november, [spend("g", "2026-11-03", 32, { merchant: "gym", recurring: null })], [], {
            "2026-10": [spend("g2", "2026-10-03", 32, { merchant: "gym", recurring: null })],
            "2026-09": [spend("g1", "2026-09-03", 32, { merchant: "gym", recurring: null })]
        })

        expect(allSuggested(plan)).toEqual([])
    })
})

describe("merchants that look like one", () => {
    const merchant = (name: string): Merchant => ({ id: name, name })

    it("groups names differing in case, spacing or filler", () => {
        const groups = duplicateGroups(
            ["Tesco", "TESCO Ltd", "Tescos", "Tesco Express", "Sainsbury's", "Pret"].map(merchant)
        )

        expect(groups.map((group) => group.map((m) => m.name))).toEqual([
            ["Tesco", "Tesco Express", "TESCO Ltd", "Tescos"]
        ])
    })

    it("finds names a typo apart or one the start of the other", () => {
        expect(alike("Deliveroo", "Delivero")).toBe(true)
        expect(alike("Sainsburys", "Sainsbury's")).toBe(true)
        expect(alike("Uber", "Uber Eats")).toBe(true)
    })

    it("tells different places apart", () => {
        expect(alike("Boots", "Booths")).toBe(false)
        expect(alike("Pret", "Prez")).toBe(false)
        expect(alike("Tesco", "Tesla")).toBe(false)
        expect(alike("The Ivy", "Ivybridge Station")).toBe(false)
    })
})
