import React, { useState } from "react"
import { useSearchParams } from "react-router-dom"

import {
    allTransactions,
    financeApi,
    loadReferences,
    References,
    Transaction,
    TransactionInput,
    useFinanceLoad
} from "../../components/finance/api"
import FinancePage, { StatTile, Stepper } from "../../components/finance/FinancePage"
import TransactionForm from "../../components/finance/TransactionForm"
import {
    formatDayShort,
    formatGBP,
    formatMonth,
    monthRange,
    shiftMonth,
    spends,
    today
} from "../../components/finance/format"
import {
    addedGbp,
    allDue,
    Due,
    dueGbp,
    earlierMonths,
    makePlan,
    Month,
    monthKey,
    RecurringGroup,
    RecurringPlan,
    Suggestion,
    SUGGESTION_MONTHS
} from "../../components/finance/recurring"
import { TransactionRow } from "./Transactions"

interface Loaded {
    plan: RecurringPlan
    references: References
}

const monthSpends = ({ year, month }: Month) => allTransactions(monthRange(year, month))

async function load(month: Month, monthsBack: number): Promise<Loaded> {
    const earlier = earlierMonths(month, monthsBack)
    const [references, current, ...before] = await Promise.all([
        loadReferences(),
        monthSpends(month),
        ...earlier.map(monthSpends)
    ])
    const byMonth: Record<string, Transaction[]> = {}
    earlier.forEach((m, i) => {
        byMonth[monthKey(m)] = before[i]
    })
    const history: Record<string, Transaction[]> = {}
    earlier.slice(0, SUGGESTION_MONTHS).forEach((m) => {
        history[monthKey(m)] = byMonth[monthKey(m)]
    })
    const source = byMonth[monthKey(shiftMonth(month.year, month.month, -monthsBack))] ?? []
    return { plan: makePlan(month, current, source, history), references }
}

// What a form opened from here starts as: a spend to copy, or nothing.
type FormState = { kind: "copy"; request: TransactionInput } | { kind: "new" }

function RecurringList({
    plan,
    references,
    monthsBack,
    setMonthsBack,
    onChanged
}: {
    plan: RecurringPlan
    references: References
    monthsBack: number
    setMonthsBack: (back: number) => void
    onChanged: () => void
}) {
    const [form, setForm] = useState<FormState | null>(null)
    const [saving, setSaving] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const due = allDue(plan)
    const source = shiftMonth(plan.month.year, plan.month.month, -monthsBack)
    const day = today()

    const name = (spend: Transaction) =>
        references.merchants.find((m) => m.id === spend.merchant_id)?.name ?? spend.description ?? "Unknown merchant"
    const groupName = (group: RecurringGroup) => {
        const spend = group.due[0]?.source ?? group.added[0] ?? group.suggested[0]?.latest
        return spend ? name(spend) : "Unknown merchant"
    }
    const category = (id: string | null) => references.categories.find((c) => c.id === id)?.name

    // Each added one after another, stopping at the first that fails.
    // Whatever went in before a failure shows as added.
    const add = async (requests: TransactionInput[], key: string, confirmText?: string) => {
        if (confirmText && !window.confirm(confirmText)) {
            return
        }
        setSaving(key)
        setError(null)
        try {
            for (const request of requests) {
                await financeApi.createTransaction(request)
            }
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSaving(null)
            onChanged()
        }
    }

    const addButton = (key: string, label: string, requests: TransactionInput[]) => (
        <button
            type="button"
            className="finance-secondary-button finance-recurring-add"
            disabled={saving !== null}
            onClick={() => add(requests, key)}
            aria-label={label}
            title={label}
        >
            {saving === key ? "Adding..." : "Add"}
        </button>
    )

    const dueRow = (item: Due, showsName: boolean) => {
        const late = item.expectedOn < day
        const parts = [
            category(item.source.category_id) ?? "Uncategorised",
            references.paymentMethods.find((pm) => pm.id === item.source.payment_method_id)?.name,
            `${late ? "Due " : ""}${formatDayShort(item.expectedOn)}`
        ].filter(Boolean)
        return (
            <li key={item.id} className="finance-recurring-row">
                <button
                    type="button"
                    className="finance-recurring-main"
                    onClick={() => setForm({ kind: "copy", request: item.request })}
                >
                    <span className="finance-row-title">
                        {showsName
                            ? name(item.source)
                            : item.source.description ?? category(item.source.category_id) ?? name(item.source)}
                    </span>
                    <span className={`finance-row-meta ${late ? "finance-over" : ""}`}>{parts.join(" · ")}</span>
                </button>
                <span className="finance-row-amount">{formatGBP(item.source.amount_gbp)}</span>
                {addButton(item.id, `Add ${name(item.source)}`, [item.request])}
            </li>
        )
    }

    const suggestionRow = (suggestion: Suggestion) => (
        <li key={suggestion.id} className="finance-recurring-row">
            <button
                type="button"
                className="finance-recurring-main"
                onClick={() => setForm({ kind: "copy", request: suggestion.request })}
            >
                <span className="finance-row-title">{name(suggestion.latest)}</span>
                <span className="finance-row-meta">
                    {suggestion.amounts.map(formatGBP).join(", ")} · {formatDayShort(suggestion.expectedOn)}
                </span>
            </button>
            <span className="finance-row-amount">{formatGBP(suggestion.latest.amount_gbp)}</span>
            {addButton(suggestion.id, `Add ${name(suggestion.latest)} as recurring`, [suggestion.request])}
        </li>
    )

    const dueGroups = plan.groups.filter((g) => g.due.length > 0)
    const suggested = plan.groups.flatMap((g) => g.suggested)
    const addedGroups = plan.groups.filter((g) => g.added.length > 0)
    const sourceTitle = formatMonth(source.year, source.month)
    const monthTitle = formatMonth(plan.month.year, plan.month.month)

    return (
        <>
            <div className="stats-grid">
                <StatTile value={formatGBP(plan.groups.reduce((sum, g) => sum + addedGbp(g), 0))} label="In so far" />
                <StatTile value={formatGBP(dueGbp({ due }))} label={`Still to add · ${due.length}`} />
            </div>

            <div className="finance-card">
                <div className="finance-recurring-toolbar">
                    <label className="finance-filters-inline">
                        Copy from{" "}
                        <select
                            className="finance-input"
                            value={monthsBack}
                            onChange={(e) => setMonthsBack(Number(e.target.value))}
                        >
                            {[1, 2, 3, 4, 5, 6].map((back) => {
                                const m = shiftMonth(plan.month.year, plan.month.month, -back)
                                return (
                                    <option key={back} value={back}>
                                        {formatMonth(m.year, m.month)}
                                    </option>
                                )
                            })}
                        </select>
                    </label>
                    {due.length > 0 && (
                        <button
                            type="button"
                            className="finance-primary-button"
                            disabled={saving !== null}
                            onClick={() =>
                                add(
                                    due.map((d) => d.request),
                                    "all",
                                    `Add ${spends(due.length)}, ${formatGBP(dueGbp({ due }))}, to ${monthTitle}?`
                                )
                            }
                        >
                            {saving === "all" ? "Adding..." : `Add all ${due.length} from ${sourceTitle}`}
                        </button>
                    )}
                    <button type="button" className="finance-secondary-button" onClick={() => setForm({ kind: "new" })}>
                        ➕ Add a recurring spend
                    </button>
                </div>
                <p className="finance-muted">
                    Spends marked recurring in {sourceTitle} that aren't in {monthTitle} yet, each on the same day of
                    the month. Click one to change it before it's added.
                </p>
                {error && <p className="error-message">{error}</p>}
            </div>

            <div className="finance-columns">
                <div className="finance-stack">
                    <div className="finance-card">
                        <h4 className="top-list-title">Still to add</h4>
                        {dueGroups.length === 0 ? (
                            <p className="finance-muted">Everything from {sourceTitle} is in.</p>
                        ) : (
                            dueGroups.map((group) =>
                                group.due.length === 1 ? (
                                    <ul key={group.id} className="finance-recurring-list">
                                        {dueRow(group.due[0], true)}
                                    </ul>
                                ) : (
                                    <details key={group.id} className="finance-recurring-group">
                                        <summary>
                                            <span className="finance-row-title">
                                                {groupName(group)}
                                                <span className="finance-row-meta"> · {spends(group.due.length)}</span>
                                            </span>
                                            <span className="finance-row-amount">{formatGBP(dueGbp(group))}</span>
                                            {addButton(
                                                group.id,
                                                `Add all ${group.due.length} for ${groupName(group)}`,
                                                group.due.map((d) => d.request)
                                            )}
                                        </summary>
                                        <ul className="finance-recurring-list">
                                            {group.due.map((d) => dueRow(d, false))}
                                        </ul>
                                    </details>
                                )
                            )
                        )}
                    </div>

                    {suggested.length > 0 && (
                        <div className="finance-card">
                            <h4 className="top-list-title">Every month, but not marked recurring</h4>
                            <p className="finance-muted">
                                Spent at the same place, for much the same, once in each of the last {SUGGESTION_MONTHS}{" "}
                                months, and not yet in {monthTitle}.
                            </p>
                            <ul className="finance-recurring-list">{suggested.map(suggestionRow)}</ul>
                        </div>
                    )}
                </div>

                <div className="finance-card">
                    <h4 className="top-list-title">In {monthTitle} already</h4>
                    {addedGroups.length === 0 ? (
                        <p className="finance-muted">Nothing marked recurring yet.</p>
                    ) : (
                        addedGroups.map((group) => (
                            <section key={group.id} className="finance-day">
                                {group.added.length > 1 && (
                                    <header className="finance-day-head">
                                        <span>{groupName(group)}</span>
                                        <span>{formatGBP(addedGbp(group))}</span>
                                    </header>
                                )}
                                {group.added.map((spend) => (
                                    <TransactionRow key={spend.id} transaction={spend} references={references} />
                                ))}
                            </section>
                        ))
                    )}
                </div>
            </div>

            {form && (
                <TransactionForm
                    references={references}
                    template={form.kind === "copy" ? form.request : undefined}
                    recurring={form.kind === "new"}
                    onClose={() => setForm(null)}
                    onSaved={() => {
                        setForm(null)
                        onChanged()
                    }}
                />
            )}
        </>
    )
}

// A month's recurring spends: what's still to add from an earlier month -
// one at a time, a merchant's at once, or all of them - each of which can be
// changed before it goes in; what's in already; and spends that come round
// every month without being marked recurring, to add as such. Mirrors the
// app's RecurringView.
export default function Recurring() {
    const now = new Date()
    const [searchParams, setSearchParams] = useSearchParams()
    const month: Month = {
        year: Number(searchParams.get("year")) || now.getFullYear(),
        month: Number(searchParams.get("month")) || now.getMonth() + 1
    }
    // How many months back to copy from; last month unless changed.
    const [monthsBack, setMonthsBack] = useState(1)

    const { state, refreshing, reload } = useFinanceLoad<Loaded>(
        () => load(month, monthsBack),
        [month.year, month.month, monthsBack]
    )

    const setMonth = (next: Month) =>
        setSearchParams({ year: String(next.year), month: String(next.month) }, { replace: true })
    const isCurrentMonth = month.year === now.getFullYear() && month.month === now.getMonth() + 1

    return (
        <FinancePage state={state} refreshing={refreshing} onRefresh={reload} what="Recurring Spends">
            {({ plan, references }) => (
                <>
                    <div className="finance-header">
                        <h2 className="finance-title">Recurring</h2>
                        <Stepper
                            label={formatMonth(month.year, month.month)}
                            onPrev={() => setMonth(shiftMonth(month.year, month.month, -1))}
                            onNext={() => setMonth(shiftMonth(month.year, month.month, 1))}
                            nextDisabled={isCurrentMonth}
                        />
                    </div>
                    <RecurringList
                        plan={plan}
                        references={references}
                        monthsBack={monthsBack}
                        setMonthsBack={setMonthsBack}
                        onChanged={reload}
                    />
                </>
            )}
        </FinancePage>
    )
}
