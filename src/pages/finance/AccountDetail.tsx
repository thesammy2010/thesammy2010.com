import React, { useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"

import AccountForm from "../../components/finance/AccountForm"
import {
    Account,
    AreaPrices,
    Balance,
    financeApi,
    MortgageRates,
    PropertyPoint,
    Rent,
    useFinanceLoad,
    Valuation
} from "../../components/finance/api"
import CloseAccount from "../../components/finance/CloseAccount"
import FinancePage from "../../components/finance/FinancePage"
import { formatDay, formatGBP, labelFor, today } from "../../components/finance/format"
import {
    ACCOUNT_KINDS,
    flipIfOwed,
    formatChange,
    holdsCash,
    isOwed,
    parseMoney,
    TAX_WRAPPERS,
    tracksGrowth
} from "../../components/finance/netWorth"
import { LongerView, PropertyCharts, Rents } from "../../components/finance/PropertyHistory"
import WorthChart from "../../components/finance/WorthChart"
import { ApiError } from "../../configs"

interface AccountData {
    account: Account
    accounts: Account[]
    balances: Balance[]
    valuations: Valuation[]
    // Null for anything but a property
    property: { points: PropertyPoint[]; rents: Rent[]; rates: MortgageRates | null; area: AreaPrices | null } | null
}

// Null from an API from before it had these, which leaves them off the page
async function loadProperty(id: string): Promise<AccountData["property"]> {
    try {
        const [history, rents, rates, area] = await Promise.all([
            financeApi.propertyHistory(id),
            financeApi.rents(id),
            // Someone else's figures, so the page does without if they're down
            financeApi.mortgageRates().catch(() => null),
            // or its area and type aren't set
            financeApi.areaPrices(id).catch(() => null)
        ])
        return { points: history.points, rents, rates, area }
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
            return null
        }
        throw err
    }
}

// Records or corrects one day, so a balance with a mistake in it is fixed by
// entering that day again.
function AddRecord({ account, onSaved }: { account: Account; onSaved: () => void }) {
    const isProperty = account.kind === "property"
    const growth = tracksGrowth(account.kind)
    const [asOf, setAsOf] = useState(today())
    const [amount, setAmount] = useState("")
    const [source, setSource] = useState("")
    const [contributed, setContributed] = useState("")
    const [cash, setCash] = useState("")
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const save = async (e: React.FormEvent) => {
        e.preventDefault()
        const value = parseMoney(amount)
        const extras = [contributed, cash].map((text) => ({ text, value: parseMoney(text) }))
        if (value === null || extras.some((extra) => extra.text.trim() && extra.value === null)) {
            setError("That isn't an amount")
            return
        }
        setSaving(true)
        setError(null)
        try {
            if (isProperty) {
                await financeApi.putValuation(account.id, { as_of: asOf, source: source.trim(), amount_gbp: value })
            } else {
                await financeApi.putBalances({
                    as_of: asOf,
                    balances: [
                        {
                            account_id: account.id,
                            amount_gbp: flipIfOwed(account.kind, value),
                            contributed_gbp: extras[0].value,
                            cash_gbp: extras[1].value
                        }
                    ]
                })
            }
            setAmount("")
            setContributed("")
            setCash("")
            onSaved()
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const money = (label: string, value: string, onChange: (value: string) => void, required = false) => (
        <input
            className="finance-input finance-input-money"
            type="text"
            inputMode="decimal"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={label}
            aria-label={label}
            required={required}
        />
    )

    return (
        <>
            <form className="finance-inline-form" onSubmit={save}>
                <input
                    className="finance-input"
                    type="date"
                    value={asOf}
                    max={today()}
                    onChange={(e) => setAsOf(e.target.value)}
                    aria-label="Day"
                    required
                />
                {isProperty && (
                    <input
                        className="finance-input"
                        type="text"
                        value={source}
                        maxLength={64}
                        onChange={(e) => setSource(e.target.value)}
                        placeholder="Source, e.g. Zoopla"
                        aria-label="Source"
                        required
                    />
                )}
                {money(isProperty ? "Valuation" : isOwed(account.kind) ? "Owed" : "Balance", amount, setAmount, true)}
                {growth && money("Paid in", contributed, setContributed)}
                {holdsCash(account.kind) && money("In cash", cash, setCash)}
                <button type="submit" className="finance-secondary-button" disabled={saving}>
                    {saving ? "Saving..." : "Save"}
                </button>
            </form>
            {error && <p className="error-message">{error}</p>}
        </>
    )
}

function Records({ data, onChanged }: { data: AccountData; onChanged: () => void }) {
    const { account, balances, valuations } = data
    const isProperty = account.kind === "property"
    const growth = balances.some((balance) => balance.contributed_gbp !== null)
    const cash = balances.some((balance) => balance.cash_gbp !== null)
    const [confirming, setConfirming] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)

    const remove = async (action: () => Promise<void>) => {
        setError(null)
        try {
            await action()
            onChanged()
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setConfirming(null)
        }
    }

    const deleteCell = (id: string, action: () => Promise<void>) => (
        <td>
            {confirming === id ? (
                <span className="finance-confirm">
                    <button className="finance-danger-button" onClick={() => remove(action)}>
                        Delete
                    </button>
                    <button className="finance-text-button" onClick={() => setConfirming(null)}>
                        Keep
                    </button>
                </span>
            ) : (
                <button className="finance-text-button" onClick={() => setConfirming(id)}>
                    Delete
                </button>
            )}
        </td>
    )

    return (
        <div className="finance-card">
            <h4 className="top-list-title">{isProperty ? "Valuations" : "Balances"}</h4>
            <p className="finance-muted">Saving a day that's already here replaces it.</p>
            <AddRecord account={account} onSaved={onChanged} />
            {error && <p className="error-message">{error}</p>}
            {balances.length + valuations.length > 0 && (
                <div className="finance-table-wrapper finance-records">
                    <table className="finance-table">
                        <thead>
                            <tr>
                                <th>Day</th>
                                {isProperty && <th>Source</th>}
                                <th>{isOwed(account.kind) ? "Owed" : "Amount"}</th>
                                {growth && <th>Paid in</th>}
                                {growth && <th>Growth</th>}
                                {cash && <th>In cash</th>}
                                <th aria-label="Delete" />
                            </tr>
                        </thead>
                        <tbody>
                            {balances.map((balance) => (
                                <tr key={balance.id}>
                                    <th scope="row">{formatDay(balance.as_of)}</th>
                                    <td>{formatGBP(flipIfOwed(account.kind, balance.amount_gbp))}</td>
                                    {growth && <td>{formatGBP(balance.contributed_gbp)}</td>}
                                    {growth && (
                                        <td>
                                            {formatChange(
                                                balance.contributed_gbp === null
                                                    ? null
                                                    : balance.amount_gbp - balance.contributed_gbp
                                            )}
                                        </td>
                                    )}
                                    {cash && <td>{formatGBP(balance.cash_gbp)}</td>}
                                    {deleteCell(balance.id, () => financeApi.deleteBalance(account.id, balance.as_of))}
                                </tr>
                            ))}
                            {valuations.map((valuation) => (
                                <tr key={valuation.id}>
                                    <th scope="row">{formatDay(valuation.as_of)}</th>
                                    <td>{valuation.source}</td>
                                    <td>{formatGBP(valuation.amount_gbp)}</td>
                                    {deleteCell(valuation.id, () =>
                                        financeApi.deleteValuation(account.id, valuation.id)
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}

function Detail({ data, onChanged }: { data: AccountData; onChanged: () => void }) {
    const navigate = useNavigate()
    const { account, accounts, balances, valuations } = data
    const [editing, setEditing] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const securedOn = accounts.find((a) => a.id === account.secured_on_id)
    const isUnused = balances.length + valuations.length === 0

    const remove = async () => {
        setError(null)
        try {
            await financeApi.deleteAccount(account.id)
            navigate("/finance/net-worth")
        } catch (err) {
            setError((err as Error).message)
        }
    }

    return (
        <>
            <div className="finance-header">
                <h2 className="finance-title">
                    {account.provider} · {account.name}
                    {account.closed_on && <span className="finance-badge">Closed</span>}
                </h2>
                <Link className="finance-link" to="/finance/net-worth">
                    ‹ Net worth
                </Link>
            </div>
            <div className="finance-card">
                <dl className="finance-fields">
                    <dt>Kind</dt>
                    <dd>{labelFor(ACCOUNT_KINDS, account.kind)}</dd>
                    {account.tax_wrapper && (
                        <>
                            <dt>Tax</dt>
                            <dd>{labelFor(TAX_WRAPPERS, account.tax_wrapper)}</dd>
                        </>
                    )}
                    <dt>Counts in net worth</dt>
                    <dd>{account.counts_in_net_worth ? "Yes" : "No"}</dd>
                    <dt>Liquid</dt>
                    <dd>{account.is_liquid ? "Yes" : "No"}</dd>
                    {securedOn && (
                        <>
                            <dt>Secured on</dt>
                            <dd>
                                <Link className="finance-link" to={`/finance/net-worth/accounts/${securedOn.id}`}>
                                    {securedOn.name}
                                </Link>
                            </dd>
                        </>
                    )}
                    {account.deposit_gbp !== null && (
                        <>
                            <dt>Deposit</dt>
                            <dd>{formatGBP(account.deposit_gbp)}</dd>
                        </>
                    )}
                    {account.closed_on && (
                        <>
                            <dt>Closed</dt>
                            <dd>{formatDay(account.closed_on)}</dd>
                        </>
                    )}
                </dl>
                <div className="finance-actions">
                    <button className="finance-secondary-button" onClick={() => setEditing(true)}>
                        Edit
                    </button>
                    <CloseAccount
                        account={account}
                        worth={balances[0]?.amount_gbp ?? valuations[0]?.amount_gbp ?? 0}
                        prominent
                        onChanged={onChanged}
                    />
                    {/* One with a past is closed instead, as the days before still count it */}
                    {isUnused && (
                        <button className="finance-danger-button" onClick={remove}>
                            Delete
                        </button>
                    )}
                </div>
                {error && <p className="error-message">{error}</p>}
            </div>
            {/* A property's valuations are several a day, so there's no one line to draw */}
            {balances.length > 1 && (
                <div className="finance-card">
                    <h4 className="top-list-title">Over time</h4>
                    <WorthChart
                        label={`${account.provider} ${account.name} over time`}
                        points={[...balances].reverse().map((balance) => ({
                            day: balance.as_of,
                            value: flipIfOwed(account.kind, balance.amount_gbp)
                        }))}
                    />
                </div>
            )}
            {data.property && (
                <>
                    <PropertyCharts points={data.property.points} rates={data.property.rates} />
                    {data.property.area && <LongerView area={data.property.area} rates={data.property.rates} />}
                    <Rents accountId={account.id} rents={data.property.rents} onChanged={onChanged} />
                </>
            )}
            <Records data={data} onChanged={onChanged} />
            {editing && (
                <AccountForm
                    accounts={accounts}
                    account={account}
                    onClose={() => setEditing(false)}
                    onSaved={() => {
                        setEditing(false)
                        onChanged()
                    }}
                />
            )}
        </>
    )
}

export default function AccountDetail() {
    const { id = "" } = useParams<{ id: string }>()
    const { state, refreshing, reload } = useFinanceLoad<AccountData>(async () => {
        const accounts = await financeApi.accounts()
        const account = accounts.find((a) => a.id === id)
        if (!account) {
            throw new Error("There's no such account.")
        }
        const isProperty = account.kind === "property"
        const [balances, valuations, property] = await Promise.all([
            isProperty ? [] : financeApi.balances(id),
            isProperty ? financeApi.valuations(id) : [],
            isProperty ? loadProperty(id) : null
        ])
        return { account, accounts, balances, valuations, property }
    }, [id])

    return (
        <FinancePage state={state} refreshing={refreshing} onRefresh={reload} what="Account">
            {/* Keyed so one account's half-filled form doesn't carry to another */}
            {(data) => <Detail key={data.account.id} data={data} onChanged={reload} />}
        </FinancePage>
    )
}
