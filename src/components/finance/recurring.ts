// A month's recurring spends: those already in, those from an earlier month
// still to add, and spends that come round every month without being marked
// recurring. Mirrors the app's RecurringPlan.swift. Spends are matched as
// the API's forecast matches them, on merchant and category, so the mortgage
// and the building insurance paid to the same lender are told apart; one
// with no merchant goes by its note.
import type { Transaction, TransactionInput } from "./api"
import { monthRange, shiftMonth } from "./format"

export interface Month {
    year: number
    month: number
}

// An earlier month's spend, to add again on the same day of this one.
export interface Due {
    id: string
    source: Transaction
    // "YYYY-MM-DD" in the month being planned.
    expectedOn: string
    request: TransactionInput
}

// A spend not marked recurring that's come round in each of the months
// looked at, for much the same amount.
export interface Suggestion {
    id: string
    // The latest of them.
    latest: Transaction
    // Its amount in each month looked at, most recent first.
    amounts: number[]
    expectedOn: string
    request: TransactionInput
}

// Everything for one merchant, or one note where there's no merchant.
export interface RecurringGroup {
    id: string
    merchantId: string | null
    added: Transaction[]
    due: Due[]
    suggested: Suggestion[]
}

export interface RecurringPlan {
    month: Month
    // By merchant, soonest due first, then the most spent.
    groups: RecurringGroup[]
}

// How close an amount has to be to count as the same spend again.
export const TOLERANCE = 0.15

// How many months before a suggestion needs a spend in each of.
export const SUGGESTION_MONTHS = 3

export function monthKey({ year, month }: Month): string {
    return `${year}-${String(month).padStart(2, "0")}`
}

export function isClose(a: number, b: number): boolean {
    const larger = Math.max(Math.abs(a), Math.abs(b))
    return larger === 0 || Math.abs(a - b) / larger <= TOLERANCE
}

// The same day of the month, or the month's last day if it's shorter.
export function sameDay(day: string, { year, month }: Month): string {
    const source = Number(day.split("-")[2]) || 1
    const last = Number(monthRange(year, month).before.split("-")[2])
    return `${monthKey({ year, month })}-${String(Math.min(source, last)).padStart(2, "0")}`
}

// What counts as the same spend from month to month.
function key(spend: Transaction): string {
    const note = spend.merchant_id === null ? (spend.description ?? "").toLowerCase().trim().split(/\s+/).join(" ") : ""
    return JSON.stringify([spend.merchant_id, note, spend.category_id])
}

// Grouped on screen by merchant alone, whatever the category.
function groupId(spend: Transaction): string {
    if (spend.merchant_id !== null) {
        return spend.merchant_id
    }
    return `note:${(spend.description ?? "").toLowerCase().trim().split(/\s+/).join(" ")}`
}

// The spend again on another day, marked recurring and belonging to nothing.
export function copyOf(spend: Transaction, on: string): TransactionInput {
    return {
        spent_on: on,
        amount_gbp: spend.amount_gbp,
        original_amount: spend.original_amount,
        original_currency: spend.original_currency,
        payment_method_id: spend.payment_method_id,
        merchant_id: spend.merchant_id,
        category_id: spend.category_id,
        description: spend.description,
        is_necessary: spend.is_necessary,
        is_recurring: true,
        with_partner: spend.with_partner,
        time_of_day: spend.time_of_day,
        related_to_id: null,
        relation: null
    }
}

export const dueGbp = (items: { due: Due[] }): number => items.due.reduce((sum, d) => sum + d.source.amount_gbp, 0)
export const addedGbp = (group: RecurringGroup): number => group.added.reduce((sum, s) => sum + s.amount_gbp, 0)

export function allDue(plan: RecurringPlan): Due[] {
    return plan.groups.flatMap((group) => group.due)
}

export function allSuggested(plan: RecurringPlan): Suggestion[] {
    return plan.groups.flatMap((group) => group.suggested)
}

/**
 * `current` is every spend in `month`; `source` every spend in the month
 * copied from; `history` every spend in the months suggestions are drawn
 * from, keyed by monthKey, which need to have come round in each of them.
 */
export function makePlan(
    month: Month,
    current: Transaction[],
    source: Transaction[],
    history: Record<string, Transaction[]> = {}
): RecurringPlan {
    const ownSpends = current.filter((spend) => spend.related_to_id === null)
    const groups = new Map<string, RecurringGroup>()
    const update = (spend: Transaction, change: (group: RecurringGroup) => void) => {
        const id = groupId(spend)
        let group = groups.get(id)
        if (!group) {
            group = { id, merchantId: spend.merchant_id, added: [], due: [], suggested: [] }
            groups.set(id, group)
        }
        change(group)
    }

    ownSpends
        .filter((spend) => spend.is_recurring === true)
        .forEach((spend) => update(spend, (g) => g.added.push(spend)))

    // Each source spend is matched to one this month with the same key: a
    // recurring one, or failing that one for much the same amount that
    // wasn't marked. What's left over is still to add.
    const unmatched = new Map<string, Transaction[]>()
    ownSpends.forEach((spend) => unmatched.set(key(spend), [...(unmatched.get(key(spend)) ?? []), spend]))
    const recurring = source
        .filter((spend) => spend.is_recurring === true && spend.related_to_id === null)
        .sort((a, b) => (a.spent_on !== b.spent_on ? (a.spent_on < b.spent_on ? -1 : 1) : b.amount_gbp - a.amount_gbp))
    recurring.forEach((spend) => {
        const candidates = unmatched.get(key(spend)) ?? []
        let index = candidates.findIndex((c) => c.is_recurring === true)
        if (index < 0) {
            index = candidates.findIndex((c) => isClose(c.amount_gbp, spend.amount_gbp))
        }
        if (index >= 0) {
            candidates.splice(index, 1)
            return
        }
        const expectedOn = sameDay(spend.spent_on, month)
        update(spend, (g) =>
            g.due.push({ id: spend.id, source: spend, expectedOn, request: copyOf(spend, expectedOn) })
        )
    })

    // Every month in history with a spend for the key, all close to their
    // middle one, and nothing for it yet this month.
    const months = Object.keys(history).sort().reverse()
    if (months.length >= 2) {
        const byMonth = months.map((m) => {
            const keyed = new Map<string, Transaction[]>()
            history[m]
                .filter((spend) => spend.related_to_id === null && spend.amount_gbp > 0)
                .forEach((spend) => keyed.set(key(spend), [...(keyed.get(key(spend)) ?? []), spend]))
            return keyed
        })
        const thisMonth = new Set(ownSpends.map(key))
        byMonth[0].forEach((latestSpends, candidate) => {
            if (thisMonth.has(candidate) || (groups.get(groupId(latestSpends[0]))?.due.length ?? 0) > 0) {
                return
            }
            const perMonth = byMonth.map((keyed) => keyed.get(candidate)).filter((s): s is Transaction[] => !!s)
            if (
                perMonth.length !== months.length ||
                // Only the ones never marked; those marked are copied as due already.
                !perMonth.every((spends) => spends.every((s) => s.is_recurring !== true)) ||
                // Once a month, not a regular haunt.
                !perMonth.every((spends) => spends.length === 1)
            ) {
                return
            }
            const spends = perMonth.map((s) => s[0])
            const amounts = spends.map((s) => s.amount_gbp)
            const middle = [...amounts].sort((a, b) => a - b)[Math.floor(amounts.length / 2)]
            if (!amounts.every((amount) => isClose(amount, middle))) {
                return
            }
            const latest = spends[0]
            const expectedOn = sameDay(latest.spent_on, month)
            update(latest, (g) =>
                g.suggested.push({ id: latest.id, latest, amounts, expectedOn, request: copyOf(latest, expectedOn) })
            )
        })
    }

    const firstDay = (group: RecurringGroup) =>
        [
            ...group.due.map((d) => d.expectedOn),
            ...(group.due.length ? [] : group.suggested.map((s) => s.expectedOn))
        ].sort()[0] ?? "9999"
    const ordered = Array.from(groups.values())
        .sort((a, b) => {
            const left = firstDay(a)
            const right = firstDay(b)
            if (left !== right) {
                return left < right ? -1 : 1
            }
            const difference = addedGbp(b) + dueGbp(b) - (addedGbp(a) + dueGbp(a))
            return difference !== 0 ? difference : a.id < b.id ? 1 : a.id > b.id ? -1 : 0
        })
        .map((group) => ({
            ...group,
            added: [...group.added].sort((a, b) => (a.spent_on < b.spent_on ? -1 : a.spent_on > b.spent_on ? 1 : 0)),
            due: [...group.due].sort((a, b) => (a.expectedOn < b.expectedOn ? -1 : a.expectedOn > b.expectedOn ? 1 : 0))
        }))
    return { month, groups: ordered }
}

// The months a plan for `month` reads, copying from `monthsBack` before.
export function earlierMonths(month: Month, monthsBack: number): Month[] {
    const count = Math.max(SUGGESTION_MONTHS, monthsBack)
    return Array.from({ length: count }, (_, i) => shiftMonth(month.year, month.month, -(i + 1)))
}
