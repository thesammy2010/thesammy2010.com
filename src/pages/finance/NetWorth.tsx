import React, { useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import AccountForm from "../../components/finance/AccountForm"
import {
    Account,
    AccountWorth,
    financeApi,
    NetWorth as NetWorthData,
    NetWorthPoint,
    PropertyWorth,
    useFinanceLoad
} from "../../components/finance/api"
import FinancePage, { StatTile } from "../../components/finance/FinancePage"
import { formatGBP, formatGBPWhole, labelFor } from "../../components/finance/format"
import {
    ACCOUNT_GROUPS,
    ACCOUNT_KINDS,
    byGroup,
    changeOverYear,
    formatAsOf,
    formatChange,
    toInput
} from "../../components/finance/netWorth"
import WorthChart from "../../components/finance/WorthChart"

interface NetWorthPageData {
    worth: NetWorthData
    points: NetWorthPoint[]
    accounts: Account[]
}

type Series = "total_gbp" | "without_property_gbp" | "liquid_gbp"

const SERIES: { value: Series; label: string }[] = [
    { value: "total_gbp", label: "Everything" },
    { value: "without_property_gbp", label: "Without property" },
    { value: "liquid_gbp", label: "Liquid" }
]

function History({ points }: { points: NetWorthPoint[] }) {
    const [series, setSeries] = useState<Series>("total_gbp")
    const [lastYear, setLastYear] = useState(false)
    const shown = lastYear ? points.slice(-13) : points
    const split = [...points].reverse().find((point) => point.growth_gbp !== null)

    return (
        <div className="finance-card">
            <div className="finance-chart-head">
                <h4 className="top-list-title">Over time</h4>
                <select
                    className="finance-input"
                    value={series}
                    onChange={(e) => setSeries(e.target.value as Series)}
                    aria-label="What to chart"
                >
                    {SERIES.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                {points.length > 13 && (
                    <button type="button" className="finance-text-button" onClick={() => setLastYear(!lastYear)}>
                        {lastYear ? "Show all" : "Show the last year"}
                    </button>
                )}
            </div>
            <WorthChart
                label={`${labelFor(SERIES, series)}, month by month`}
                points={shown.map((point) => ({ day: point.as_of, value: point[series] }))}
            />
            {split && (
                <p className="finance-muted finance-chart-note">
                    In the month to {formatAsOf(split.as_of)}, {formatChange(split.paid_in_gbp)} was paid in and{" "}
                    {formatChange(split.growth_gbp)} was growth, across the accounts that record what's paid in.
                </p>
            )}
        </div>
    )
}

function Groups({ worth }: { worth: NetWorthData }) {
    const widest = Math.max(...worth.groups.map((group) => Math.abs(group.total_gbp)), 1)
    return (
        <div className="finance-card">
            <h4 className="top-list-title">What it's made of</h4>
            <ol className="top-list">
                {worth.groups.map(({ group, total_gbp }) => (
                    <li key={group} className="top-list-item">
                        <div className="top-list-head">
                            <span className="top-list-name">{labelFor(ACCOUNT_GROUPS, group)}</span>
                            <span className={`top-list-metric ${total_gbp < 0 ? "finance-over" : ""}`}>
                                {formatGBPWhole(total_gbp)}
                            </span>
                        </div>
                        <div className="top-list-bar-track">
                            <div
                                className={`top-list-bar ${total_gbp < 0 ? "finance-bar-over" : ""}`}
                                style={{ width: `${(Math.abs(total_gbp) / widest) * 100}%` }}
                            />
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    )
}

function Property({ property }: { property: PropertyWorth }) {
    return (
        <div className="finance-card">
            <h4 className="top-list-title">
                <Link className="finance-link" to={`/finance/net-worth/accounts/${property.account_id}`}>
                    {property.name}
                </Link>
            </h4>
            <dl className="finance-fields">
                <dt>Worth</dt>
                <dd>{formatGBPWhole(property.value_gbp)}</dd>
                <dt>Owed on it</dt>
                <dd>{formatGBPWhole(Math.abs(property.owed_gbp))}</dd>
                <dt>Equity</dt>
                <dd className="finance-cell-strong">{formatGBPWhole(property.equity_gbp)}</dd>
                {property.gain_gbp !== null && (
                    <>
                        <dt>Gain</dt>
                        <dd>
                            <span className={property.gain_gbp < 0 ? "finance-over" : "finance-under"}>
                                {formatChange(property.gain_gbp)}
                            </span>{" "}
                            on the {formatGBPWhole(property.deposit_gbp)} deposit, mortgage paid off included
                        </dd>
                    </>
                )}
            </dl>
            <h5 className="finance-subheading">Average of</h5>
            <ul className="finance-simple-list">
                {property.valuations.map((valuation) => (
                    <li key={valuation.id}>
                        <span>
                            {valuation.source}
                            <span className="finance-muted"> · {formatAsOf(valuation.as_of)}</span>
                        </span>
                        <span>{formatGBPWhole(valuation.amount_gbp)}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

// Whether each student loan counts, to switch here rather than from its form,
// as it's the one people go back and forth on.
function StudentLoans({ accounts, onChanged }: { accounts: Account[]; onChanged: () => void }) {
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const loans = accounts.filter((account) => account.kind === "student_loan" && !account.closed_on)

    const change = async (loan: Account, counts: boolean) => {
        setSaving(true)
        setError(null)
        try {
            await financeApi.updateAccount(loan.id, { ...toInput(loan), counts_in_net_worth: counts })
            onChanged()
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <>
            {loans.map((loan) => (
                <label key={loan.id} className="finance-checkbox">
                    <input
                        type="checkbox"
                        checked={loan.counts_in_net_worth}
                        disabled={saving}
                        onChange={(e) => change(loan, e.target.checked)}
                    />
                    <span>Count the {loans.length > 1 ? `${loan.provider} ` : ""}student loan</span>
                </label>
            ))}
            {error && <p className="error-message">{error}</p>}
        </>
    )
}

function AccountRow({ account }: { account: AccountWorth }) {
    return (
        <Link className="finance-row" to={`/finance/net-worth/accounts/${account.account_id}`}>
            <span className="finance-row-main">
                <span className="finance-row-title">
                    {account.provider} · {account.name}
                    {!account.counts_in_net_worth && <span className="finance-badge">Not counted</span>}
                </span>
                <span className="finance-row-meta">
                    {labelFor(ACCOUNT_KINDS, account.kind)} ·{" "}
                    <span className={account.is_stale ? "finance-warning" : ""}>
                        {account.is_stale ? "Last updated" : "Updated"} {formatAsOf(account.as_of)}
                    </span>
                    {account.cash_gbp !== null && ` · ${formatGBPWhole(account.cash_gbp)} in cash`}
                </span>
            </span>
            <span className="finance-row-amount">
                {formatGBP(account.amount_gbp)}
                {account.growth_gbp !== null && (
                    <span className="finance-row-meta">{formatChange(account.growth_gbp)} growth</span>
                )}
            </span>
        </Link>
    )
}

function Accounts({ worth, accounts }: { worth: NetWorthData; accounts: Account[] }) {
    const [showAll, setShowAll] = useState(false)
    // Those with nothing in them, and those with no place in the sums: closed,
    // or never given a balance
    const isEmpty = (account: AccountWorth) => account.amount_gbp === 0
    const open = new Set(worth.accounts.map((account) => account.account_id))
    const others = accounts.filter((account) => !open.has(account.id))
    const hidden = worth.accounts.filter(isEmpty).length + others.length

    return (
        <>
            {byGroup(worth.accounts.filter((account) => showAll || !isEmpty(account))).map((group) => (
                <div key={group.group} className="finance-day">
                    <div className="finance-day-head">
                        <span>{group.label}</span>
                        <span>
                            {formatGBP(worth.groups.find((total) => total.group === group.group)?.total_gbp ?? 0)}
                        </span>
                    </div>
                    {group.accounts.map((account) => (
                        <AccountRow key={account.account_id} account={account} />
                    ))}
                </div>
            ))}
            {showAll && others.length > 0 && (
                <div className="finance-day">
                    <div className="finance-day-head">
                        <span>Closed or without a balance</span>
                    </div>
                    {others.map((account) => (
                        <Link key={account.id} className="finance-row" to={`/finance/net-worth/accounts/${account.id}`}>
                            <span className="finance-row-main">
                                <span className="finance-row-title">
                                    {account.provider} · {account.name}
                                </span>
                                <span className="finance-row-meta">
                                    {labelFor(ACCOUNT_KINDS, account.kind)} ·{" "}
                                    {account.closed_on ? `Closed ${account.closed_on}` : "No balance yet"}
                                </span>
                            </span>
                        </Link>
                    ))}
                </div>
            )}
            {hidden > 0 && (
                <button type="button" className="finance-text-button" onClick={() => setShowAll(!showAll)}>
                    {showAll ? "Hide empty and closed accounts" : `Show ${hidden} empty or closed`}
                </button>
            )}
        </>
    )
}

export default function NetWorth() {
    const navigate = useNavigate()
    const [showForm, setShowForm] = useState(false)
    const { state, refreshing, reload } = useFinanceLoad<NetWorthPageData>(async () => {
        const [worth, history, accounts] = await Promise.all([
            financeApi.netWorth(),
            financeApi.netWorthHistory(),
            financeApi.accounts()
        ])
        return { worth, points: history.points, accounts }
    }, [])

    return (
        <FinancePage state={state} refreshing={refreshing} onRefresh={reload} what="Net Worth">
            {({ worth, points, accounts }) => {
                const month = points[points.length - 1]?.change_gbp ?? null
                const year = changeOverYear(points)
                const tone = (value: number | null) => (!value ? undefined : value > 0 ? "under" : "over")
                const stale = worth.accounts.filter((account) => account.is_stale && account.amount_gbp !== 0).length
                return (
                    <>
                        <div className="finance-header">
                            <h2 className="finance-title">Net worth</h2>
                            <div className="finance-recurring-toolbar">
                                <StudentLoans accounts={accounts} onChanged={reload} />
                                <button className="finance-secondary-button" onClick={() => setShowForm(true)}>
                                    Add an account
                                </button>
                                {accounts.length > 0 && (
                                    <Link className="finance-primary-button" to="/finance/net-worth/update">
                                        Update balances
                                    </Link>
                                )}
                            </div>
                        </div>

                        {worth.accounts.length === 0 ? (
                            <div className="finance-card">
                                <p className="finance-muted">
                                    {accounts.length === 0
                                        ? "Add your accounts, then what's in each, to see what it all comes to."
                                        : "Update your balances to see what they come to."}
                                </p>
                            </div>
                        ) : (
                            <>
                                <div className="stats-grid">
                                    <StatTile value={formatGBPWhole(worth.total_gbp)} label="Net worth" />
                                    <StatTile value={formatChange(month)} label="This month" tone={tone(month)} />
                                    {year !== null && (
                                        <StatTile value={formatChange(year)} label="Over a year" tone={tone(year)} />
                                    )}
                                    {worth.properties.length > 0 && (
                                        <StatTile
                                            value={formatGBPWhole(worth.without_property_gbp)}
                                            label="Without property"
                                        />
                                    )}
                                    <StatTile value={formatGBPWhole(worth.liquid_gbp)} label="Liquid, less cards" />
                                    <StatTile value={formatGBPWhole(worth.tax_free_gbp)} label="ISAs and tax free" />
                                    {worth.excluded_gbp !== 0 && (
                                        <StatTile value={formatGBPWhole(worth.excluded_gbp)} label="Not counted" />
                                    )}
                                </div>

                                {stale > 0 && (
                                    <div className="finance-card finance-notice">
                                        {stale} {stale === 1 ? "account hasn't" : "accounts haven't"} been updated in a
                                        while, so this may be out.{" "}
                                        <Link className="finance-link" to="/finance/net-worth/update">
                                            Update balances
                                        </Link>
                                    </div>
                                )}

                                <History points={points} />
                                <div className="finance-columns">
                                    <Groups worth={worth} />
                                    {worth.properties.map((property) => (
                                        <Property key={property.account_id} property={property} />
                                    ))}
                                </div>
                            </>
                        )}
                        <Accounts worth={worth} accounts={accounts} />

                        {showForm && (
                            <AccountForm
                                accounts={accounts}
                                onClose={() => setShowForm(false)}
                                onSaved={(saved) => navigate(`/finance/net-worth/accounts/${saved.id}`)}
                            />
                        )}
                    </>
                )
            }}
        </FinancePage>
    )
}
