// What the net worth pages work out for themselves: labels, and turning
// what's typed into the balances the API takes. The sums are the API's.
import type {
    Account,
    AccountGroup,
    AccountInput,
    AccountKind,
    AccountWorth,
    BalanceInput,
    HomeType,
    NetWorthPoint,
    RatePoint,
    TaxWrapper
} from "./api"
import { formatDayShort, formatGBPWhole, parseDay } from "./format"

export const ACCOUNT_KINDS: { value: AccountKind; label: string }[] = [
    { value: "current", label: "Current account" },
    { value: "savings", label: "Savings" },
    { value: "investment", label: "Investment" },
    { value: "pension", label: "Pension" },
    { value: "crypto", label: "Crypto" },
    { value: "property", label: "Property" },
    { value: "credit_card", label: "Credit card" },
    { value: "instalments", label: "Instalments" },
    { value: "shared_expense", label: "Shared expenses" },
    { value: "loan", label: "Loan" },
    { value: "student_loan", label: "Student loan" },
    { value: "mortgage", label: "Mortgage" }
]

export const TAX_WRAPPERS: { value: TaxWrapper; label: string }[] = [
    { value: "isa", label: "ISA" },
    { value: "lisa", label: "Lifetime ISA" },
    { value: "sipp", label: "SIPP" },
    { value: "other", label: "Tax free another way" }
]

export const HOME_TYPES: { value: HomeType; label: string }[] = [
    { value: "detached", label: "Detached" },
    { value: "semi_detached", label: "Semi-detached" },
    { value: "terraced", label: "Terraced" },
    { value: "flat", label: "Flat or maisonette" }
]

// An area as the UK House Price Index has it in its addresses, from its name:
// "Kingston upon Hull" is kingston-upon-hull. And near enough back again.
export function areaSlug(name: string): string {
    return name
        .toLowerCase()
        .replace(/['’.]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
}

export function areaName(slug: string): string {
    return slug
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
}

// In the order the API gives them
export const ACCOUNT_GROUPS: { value: AccountGroup; label: string }[] = [
    { value: "cash", label: "Cash" },
    { value: "investments", label: "Investments" },
    { value: "pensions", label: "Pensions" },
    { value: "crypto", label: "Crypto" },
    { value: "property", label: "Property" },
    { value: "short_term_debt", label: "Short-term debt" },
    { value: "long_term_debt", label: "Long-term debt" }
]

// Kinds typed in as what's owed, as statements show it, rather than with a
// minus sign. Not shared expenses, which go either way as a matter of course.
const OWED: AccountKind[] = ["credit_card", "instalments", "loan", "student_loan", "mortgage"]

export function isOwed(kind: AccountKind): boolean {
    return OWED.includes(kind)
}

// Kinds whose growth is worth telling from what's paid in
export function tracksGrowth(kind: AccountKind): boolean {
    return kind === "investment" || kind === "pension" || kind === "crypto"
}

export function holdsCash(kind: AccountKind): boolean {
    return kind === "investment" || kind === "pension"
}

export function canBeSecured(kind: AccountKind): boolean {
    return kind === "mortgage" || kind === "loan"
}

// A typed amount such as "£1,234.50", null when blank or not a number
export function parseMoney(text: string): number | null {
    const cleaned = text.replace(/[£,\s]/g, "")
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) {
        return null
    }
    return Math.round(Number(cleaned) * 100) / 100
}

// Between the API's signed amount and the one typed for a kind. The same
// both ways, and never -0.
export function flipIfOwed(kind: AccountKind, amount: number): number {
    return isOwed(kind) && amount !== 0 ? -amount : amount
}

// "19 Jul", with the year when it isn't this one, as a balance can be old
export function formatAsOf(day: string, now = new Date()): string {
    const year = day.slice(0, 4)
    return year === String(now.getFullYear()) ? formatDayShort(day) : `${formatDayShort(day)} ${year}`
}

// "+£120" / "-£30"
export function formatChange(value: number | null | undefined): string {
    const text = formatGBPWhole(value)
    return value && Math.round(value) > 0 ? `+${text}` : text
}

export interface Draft {
    amount: string
    cash: string
    contributed: string
}

export const EMPTY_DRAFT: Draft = { amount: "", cash: "", contributed: "" }

/**
 * The balances to send from what's been typed, leaving out accounts with
 * nothing typed, or the first thing wrong with it.
 */
export function readDrafts(
    accounts: Pick<Account, "id" | "kind" | "provider" | "name">[],
    drafts: Record<string, Draft>
): { balances: BalanceInput[] } | { error: string } {
    const balances: BalanceInput[] = []
    for (const account of accounts) {
        const draft = drafts[account.id] ?? EMPTY_DRAFT
        const label = `${account.provider} ${account.name}`
        const values = [draft.amount, draft.cash, draft.contributed].map((text) => ({
            blank: !text.trim(),
            value: parseMoney(text)
        }))
        if (values.every((v) => v.blank)) {
            continue
        }
        if (values.some((v) => !v.blank && v.value === null)) {
            return { error: `${label} has something that isn't an amount` }
        }
        const [amount, cash, contributed] = values.map((v) => v.value)
        if (amount === null) {
            return { error: `${label} needs a balance too` }
        }
        balances.push({
            account_id: account.id,
            amount_gbp: flipIfOwed(account.kind, amount),
            cash_gbp: cash,
            contributed_gbp: contributed
        })
    }
    return { balances }
}

export function toInput(account: Account): AccountInput {
    const { id, created_at, updated_at, ...input } = account
    return input
}

export function byGroup(accounts: AccountWorth[]): { group: AccountGroup; label: string; accounts: AccountWorth[] }[] {
    return ACCOUNT_GROUPS.map(({ value, label }) => ({
        group: value,
        label,
        accounts: accounts
            .filter((account) => account.group === value)
            .sort((a, b) => Math.abs(b.amount_gbp) - Math.abs(a.amount_gbp))
    })).filter((group) => group.accounts.length > 0)
}

// Days since 1970, for a chart's x axis. Rounded, as a day in local time can
// be 23 or 25 hours.
export function dayNumber(day: string): number {
    return Math.round(parseDay(day).getTime() / 86400000)
}

// Net worth's change over the last twelve points, a month apart, or null
// with less than a year of them
export function changeOverYear(points: NetWorthPoint[]): number | null {
    const last = points[points.length - 1]
    const before = points[points.length - 13]
    return last && before ? last.total_gbp - before.total_gbp : null
}

// The rate on each day, being the latest given by then, or null before the
// first
export function ratesOn(days: string[], rates: RatePoint[]): (number | null)[] {
    return days.map((day) => {
        const known = rates.filter((rate) => rate.as_of <= day)
        return known.length ? known[known.length - 1].rate_percent : null
    })
}
