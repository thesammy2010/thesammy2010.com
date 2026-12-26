import React, { useState } from "react"

import { AreaPrices, financeApi, MortgageRates, PropertyPoint, Rent } from "./api"
import { StatTile } from "./FinancePage"
import { formatDay, formatGBP, formatGBPShort, formatGBPWhole, labelFor, today } from "./format"
import LinesChart from "./LinesChart"
import { areaName, formatChange, HOME_TYPES, parseMoney, ratesOn } from "./netWorth"

const OWN = "var(--theme-fg-2c7a7b)"
const PUT_IN = "var(--theme-fg-f57c00)"
const RENT = "var(--theme-fg-1976d2)"
const INTEREST = "var(--theme-fg-c53030)"

function formatPercent(value: number | null): string {
    return value === null ? "—" : `${value.toFixed(1)}%`
}

// How a property has done: whether it's worth more than has gone into it,
// where the mortgage payments went, and what it yields. The sums are the
// API's.
export function PropertyCharts({ points, rates }: { points: PropertyPoint[]; rates: MortgageRates | null }) {
    const latest = points[points.length - 1]
    if (!latest) {
        return null
    }
    const days = points.map((point) => point.as_of)
    const hasRent = latest.rent_gbp > 0
    const result = latest.return_gbp
    const hasLoan = points.some((point) => point.owed_gbp !== 0)
    return (
        <>
            <div className="finance-tiles stats-grid">
                <StatTile value={formatGBPWhole(latest.equity_gbp)} label="You own" />
                {latest.put_in_gbp !== null && (
                    <StatTile value={formatGBPWhole(latest.put_in_gbp)} label="You've put in" />
                )}
                {result !== null && (
                    <StatTile value={formatChange(result)} label="Return so far" tone={result < 0 ? "over" : "under"} />
                )}
                {hasLoan && <StatTile value={formatPercent(latest.loan_to_value_percent)} label="Loan to value" />}
                {latest.rental_yield_percent !== null && (
                    <StatTile value={formatPercent(latest.rental_yield_percent)} label="Rental yield" />
                )}
            </div>
            <div className="finance-card">
                <h4 className="top-list-title">What it's worth</h4>
                <p className="finance-muted">
                    The average of each source's latest valuation, so it moves when a source is added too.
                    {hasLoan && " The gap between the lines is your equity."}
                </p>
                <LinesChart
                    label="What the property's worth over time"
                    days={days}
                    format={formatGBPWhole}
                    formatAxis={formatGBPShort}
                    series={[
                        { name: "Value", colour: OWN, values: points.map((point) => point.value_gbp) },
                        ...(hasLoan
                            ? [
                                  {
                                      name: "Owed",
                                      colour: INTEREST,
                                      values: points.map((point) => Math.abs(point.owed_gbp))
                                  }
                              ]
                            : [])
                    ]}
                />
            </div>
            {rates && <RatesChart days={days} rates={rates} />}
            {hasLoan && (
                <div className="finance-card">
                    <h4 className="top-list-title">Loan to value</h4>
                    <p className="finance-muted">
                        What you owe as a share of what it's worth. Lower is better, and mortgage rates tend to improve
                        every 5%.
                    </p>
                    <LinesChart
                        label="Loan to value over time"
                        days={days}
                        format={formatPercent}
                        formatAxis={formatPercent}
                        series={[
                            {
                                name: "Loan to value",
                                colour: PUT_IN,
                                values: points.map((point) => point.loan_to_value_percent)
                            }
                        ]}
                    />
                </div>
            )}
            {latest.put_in_gbp !== null && (
                <div className="finance-card">
                    <h4 className="top-list-title">What you've put in, and what you have</h4>
                    <p className="finance-muted">
                        You're ahead while the teal line is above the orange one. That's before buying costs, running
                        costs and tax.
                    </p>
                    <LinesChart
                        label="What's been put into the property and what it's come to"
                        days={days}
                        format={formatGBPWhole}
                        formatAxis={formatGBPShort}
                        series={[
                            {
                                name: hasRent ? "Equity and rent received" : "Equity",
                                colour: OWN,
                                values: points.map((point) => point.equity_gbp + point.rent_gbp)
                            },
                            {
                                name: "Deposit and mortgage payments",
                                colour: PUT_IN,
                                values: points.map((point) => point.put_in_gbp)
                            }
                        ]}
                    />
                </div>
            )}
            {latest.paid_gbp !== null && (
                <div className="finance-card">
                    <h4 className="top-list-title">Where your mortgage payments went</h4>
                    <p className="finance-muted">
                        Of {formatGBPWhole(latest.paid_gbp)} paid, {formatGBPWhole(latest.repaid_gbp)} came off what you
                        owe and {formatGBPWhole(latest.interest_gbp)} was interest.
                    </p>
                    <LinesChart
                        label="Mortgage payments to date, split into interest and what was paid off"
                        days={days}
                        format={formatGBPWhole}
                        formatAxis={formatGBPShort}
                        fromZero
                        series={[
                            { name: "Interest", colour: INTEREST, values: points.map((point) => point.interest_gbp) },
                            { name: "Paid off", colour: OWN, values: points.map((point) => point.repaid_gbp) },
                            ...(hasRent
                                ? [
                                      {
                                          name: "Rent received",
                                          colour: RENT,
                                          values: points.map((point) => point.rent_gbp)
                                      }
                                  ]
                                : [])
                        ]}
                    />
                </div>
            )}
            {points.filter((point) => point.rental_yield_percent !== null).length > 1 && (
                <div className="finance-card">
                    <h4 className="top-list-title">Rental yield</h4>
                    <p className="finance-muted">
                        {formatGBPWhole(latest.annual_rent_gbp)} a year at the past year's rate, as a share of what the
                        property is worth and before costs.
                    </p>
                    <YieldChart points={points} />
                </div>
            )}
        </>
    )
}

// To two places, as a quarter of a point matters
function formatRate(value: number): string {
    return `${value.toFixed(2)}%`
}

function RatesChart({ days, rates }: { days: string[]; rates: MortgageRates }) {
    const fixed = ratesOn(days, rates.fixed_5_year_60_ltv)
    const base = ratesOn(days, rates.bank_rate)
    const latest = rates.fixed_5_year_60_ltv[rates.fixed_5_year_60_ltv.length - 1]
    return (
        <div className="finance-card">
            <h4 className="top-list-title">Mortgage rates</h4>
            <p className="finance-muted">
                {latest &&
                    `The average five year fix at 60% loan to value was ${formatRate(
                        latest.rate_percent
                    )} on ${formatDay(latest.as_of)}. `}
                Cheaper fixes let buyers borrow more, which tends to push prices up, and loan to value down with them.
                From the Bank of England, not your own rate.
            </p>
            <LinesChart
                label="Mortgage rates over time"
                days={days}
                format={formatRate}
                formatAxis={formatPercent}
                series={[
                    { name: "Five year fix at 60% LTV", colour: PUT_IN, values: fixed },
                    { name: "Bank of England base rate", colour: RENT, values: base }
                ]}
            />
        </div>
    )
}

// What mortgages cost and what homes like it sell for, over long enough to
// see one move the other. Growth and rates share an axis, both being percent.
export function LongerView({ area, rates }: { area: AreaPrices; rates: MortgageRates | null }) {
    const days = area.points.map((point) => point.as_of)
    const homes = `${labelFor(HOME_TYPES, area.home_type).toLowerCase()} homes in ${areaName(area.area)}`
    return (
        <>
            <div className="finance-card">
                <h4 className="top-list-title">The longer view: prices nearby</h4>
                <p className="finance-muted">
                    What {homes} sold for on average, from the Land Registry, which is about two months behind. Yours
                    may well be worth more or less, but tends to move with them.
                </p>
                <LinesChart
                    label="Average prices nearby over time"
                    days={days}
                    format={formatGBPWhole}
                    formatAxis={formatGBPShort}
                    series={[{ name: "Average price", colour: OWN, values: area.points.map((p) => p.average_gbp) }]}
                />
            </div>
            {rates && (
                <div className="finance-card">
                    <h4 className="top-list-title">The longer view: rates and price growth</h4>
                    <p className="finance-muted">
                        When fixes get dearer, prices tend to slow, often most of a year later. It's a loose link, as
                        jobs, lending rules and tax move prices too. The fix is at 75% loan to value, as the Bank of
                        England's 60% average only starts in 2019.
                    </p>
                    <LinesChart
                        label="Price growth nearby and mortgage rates over time"
                        days={days}
                        format={formatPercent}
                        formatAxis={formatPercent}
                        series={[
                            {
                                name: "Prices nearby, change over a year",
                                colour: OWN,
                                values: area.points.map((point) => point.change_percent)
                            },
                            {
                                name: "Five year fix at 75% LTV",
                                colour: PUT_IN,
                                values: ratesOn(days, rates.fixed_5_year_75_ltv)
                            },
                            {
                                name: "Bank of England base rate",
                                colour: RENT,
                                values: ratesOn(days, rates.bank_rate)
                            }
                        ]}
                    />
                </div>
            )}
        </>
    )
}

function YieldChart({ points }: { points: PropertyPoint[] }) {
    // From when it was first let, rather than a long empty stretch
    const whileLet = points.slice(points.findIndex((point) => point.rental_yield_percent !== null))
    return (
        <LinesChart
            label="Rental yield over time"
            days={whileLet.map((point) => point.as_of)}
            format={formatPercent}
            formatAxis={formatPercent}
            fromZero
            series={[
                {
                    name: "Yield",
                    colour: RENT,
                    values: whileLet.map((point) => point.rental_yield_percent),
                    filled: true
                }
            ]}
        />
    )
}

export function Rents({ accountId, rents, onChanged }: { accountId: string; rents: Rent[]; onChanged: () => void }) {
    const [day, setDay] = useState(today())
    const [amount, setAmount] = useState("")
    const [confirming, setConfirming] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const run = async (action: () => Promise<unknown>) => {
        setSaving(true)
        setError(null)
        try {
            await action()
            setAmount("")
            onChanged()
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSaving(false)
            setConfirming(null)
        }
    }

    const save = (e: React.FormEvent) => {
        e.preventDefault()
        const value = parseMoney(amount)
        if (value === null || value <= 0) {
            setError("That isn't an amount of rent")
            return
        }
        run(() => financeApi.putRent(accountId, { received_on: day, amount_gbp: value }))
    }

    return (
        <div className="finance-card">
            <h4 className="top-list-title">Rent received</h4>
            <p className="finance-muted">Leave out deposits. Saving a day that's already here replaces it.</p>
            <form className="finance-inline-form" onSubmit={save}>
                <input
                    className="finance-input"
                    type="date"
                    value={day}
                    max={today()}
                    onChange={(e) => setDay(e.target.value)}
                    aria-label="Day received"
                    required
                />
                <input
                    className="finance-input finance-input-money"
                    type="text"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Rent"
                    aria-label="Rent"
                    required
                />
                <button type="submit" className="finance-secondary-button" disabled={saving}>
                    {saving ? "Saving..." : "Save"}
                </button>
            </form>
            {error && <p className="error-message">{error}</p>}
            {rents.length > 0 && (
                <div className="finance-table-wrapper finance-records">
                    <table className="finance-table">
                        <thead>
                            <tr>
                                <th>Day</th>
                                <th>Rent</th>
                                <th aria-label="Delete" />
                            </tr>
                        </thead>
                        <tbody>
                            {rents.map((rent) => (
                                <tr key={rent.id}>
                                    <th scope="row">{formatDay(rent.received_on)}</th>
                                    <td>{formatGBP(rent.amount_gbp)}</td>
                                    <td>
                                        {confirming === rent.id ? (
                                            <span className="finance-confirm">
                                                <button
                                                    className="finance-danger-button"
                                                    disabled={saving}
                                                    onClick={() => run(() => financeApi.deleteRent(accountId, rent.id))}
                                                >
                                                    Delete
                                                </button>
                                                <button
                                                    className="finance-text-button"
                                                    onClick={() => setConfirming(null)}
                                                >
                                                    Keep
                                                </button>
                                            </span>
                                        ) : (
                                            <button
                                                className="finance-text-button"
                                                onClick={() => setConfirming(rent.id)}
                                            >
                                                Delete
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}
