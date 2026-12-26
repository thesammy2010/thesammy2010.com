import React, { useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import {
    Account,
    AccountWorth,
    financeApi,
    NetWorth,
    PropertyWorth,
    useFinanceLoad
} from "../../components/finance/api"
import CloseAccount from "../../components/finance/CloseAccount"
import FinancePage from "../../components/finance/FinancePage"
import { formatGBP, today } from "../../components/finance/format"
import {
    ACCOUNT_KINDS,
    Draft,
    EMPTY_DRAFT,
    flipIfOwed,
    formatAsOf,
    holdsCash,
    isOwed,
    parseMoney,
    readDrafts,
    tracksGrowth
} from "../../components/finance/netWorth"

interface UpdateData {
    worth: NetWorth
    accounts: Account[]
}

function AccountFields({
    account,
    last,
    draft,
    onChange,
    onClosed
}: {
    account: Account
    last?: AccountWorth
    draft: Draft
    onChange: (draft: Draft) => void
    onClosed: () => void
}) {
    const label = `${account.provider} ${account.name}`
    const lastTyped = last && flipIfOwed(account.kind, last.amount_gbp)
    return (
        <div className={`finance-update-row ${tracksGrowth(account.kind) ? "finance-update-row-wide" : ""}`}>
            <span className="finance-row-main">
                <span className="finance-row-title">
                    {account.provider} · {account.name}
                </span>
                <span className="finance-row-meta">
                    {last ? (
                        <>
                            {formatGBP(lastTyped)}
                            {isOwed(account.kind) && " owed"} on{" "}
                            <span className={last.is_stale ? "finance-warning" : ""}>{formatAsOf(last.as_of)}</span>
                        </>
                    ) : (
                        "No balance yet"
                    )}
                    {" · "}
                    <CloseAccount account={account} worth={last?.amount_gbp ?? 0} onChanged={onClosed} />
                </span>
            </span>
            <span className="finance-update-fields">
                {lastTyped !== undefined && (
                    <button
                        type="button"
                        className="finance-text-button"
                        aria-label={`${label} is unchanged`}
                        onClick={() => onChange({ ...draft, amount: String(lastTyped) })}
                    >
                        Same
                    </button>
                )}
                <input
                    className="finance-input finance-input-money"
                    type="text"
                    inputMode="decimal"
                    value={draft.amount}
                    onChange={(e) => onChange({ ...draft, amount: e.target.value })}
                    placeholder={isOwed(account.kind) ? "Owed" : "Balance"}
                    aria-label={`${label} ${isOwed(account.kind) ? "owed" : "balance"}`}
                />
                {tracksGrowth(account.kind) && (
                    <>
                        <input
                            className="finance-input finance-input-money"
                            type="text"
                            inputMode="decimal"
                            value={draft.contributed}
                            onChange={(e) => onChange({ ...draft, contributed: e.target.value })}
                            placeholder="Paid in"
                            aria-label={`${label} paid in to date`}
                        />
                        {holdsCash(account.kind) && (
                            <input
                                className="finance-input finance-input-money"
                                type="text"
                                inputMode="decimal"
                                value={draft.cash}
                                onChange={(e) => onChange({ ...draft, cash: e.target.value })}
                                placeholder="In cash"
                                aria-label={`${label} not invested`}
                            />
                        )}
                    </>
                )}
            </span>
        </div>
    )
}

// A source's name to what it says a property's worth, by property
type ValuationDrafts = Record<string, Record<string, string>>

function PropertyFields({
    account,
    worth,
    drafts,
    onChange
}: {
    account: Account
    worth?: PropertyWorth
    drafts: Record<string, string>
    onChange: (drafts: Record<string, string>) => void
}) {
    const [added, setAdded] = useState<string[]>([])
    const [source, setSource] = useState("")
    const known = worth?.valuations ?? []
    const sources = [...known.map((v) => v.source), ...added]

    const add = () => {
        const name = source.trim()
        if (name && !sources.includes(name)) {
            setAdded([...added, name])
        }
        setSource("")
    }

    return (
        <div className="finance-day">
            <div className="finance-day-head">
                <span>What {account.name} is worth</span>
            </div>
            {sources.map((name) => {
                const last = known.find((v) => v.source === name)
                return (
                    <div key={name} className="finance-update-row">
                        <span className="finance-row-main">
                            <span className="finance-row-title">{name}</span>
                            <span className="finance-row-meta">
                                {last ? `${formatGBP(last.amount_gbp)} on ${formatAsOf(last.as_of)}` : "New"}
                            </span>
                        </span>
                        <input
                            className="finance-input finance-input-money"
                            type="text"
                            inputMode="decimal"
                            value={drafts[name] ?? ""}
                            onChange={(e) => onChange({ ...drafts, [name]: e.target.value })}
                            placeholder="Valuation"
                            aria-label={`${name} valuation`}
                        />
                    </div>
                )
            })}
            <div className="finance-update-row">
                <input
                    className="finance-input"
                    type="text"
                    value={source}
                    maxLength={64}
                    onChange={(e) => setSource(e.target.value)}
                    // Enter would otherwise save the whole page
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault()
                            add()
                        }
                    }}
                    placeholder="Another source, e.g. Zoopla"
                    aria-label="Another source"
                />
                <button type="button" className="finance-secondary-button" onClick={add} disabled={!source.trim()}>
                    Add source
                </button>
            </div>
        </div>
    )
}

function UpdateForm({ worth, accounts, onChanged }: UpdateData & { onChanged: () => void }) {
    const navigate = useNavigate()
    const [asOf, setAsOf] = useState(today())
    const [drafts, setDrafts] = useState<Record<string, Draft>>({})
    const [valuations, setValuations] = useState<ValuationDrafts>({})
    const [showEmpty, setShowEmpty] = useState(false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const open = accounts.filter((account) => !account.closed_on)
    const properties = open.filter((account) => account.kind === "property")
    const others = open.filter((account) => account.kind !== "property")
    // Accounts left with nothing in them are most likely still empty
    const isEmpty = (account: Account) => worth.accounts.find((w) => w.account_id === account.id)?.amount_gbp === 0
    const empty = others.filter(isEmpty).length
    const listed = others.filter((account) => showEmpty || !isEmpty(account))
    const kinds = ACCOUNT_KINDS.map((kind) => ({
        ...kind,
        accounts: listed.filter((account) => account.kind === kind.value)
    })).filter((kind) => kind.accounts.length > 0)

    // What's been typed for the others stays, as the form isn't remounted
    const forget = (account: Account) => {
        setDrafts(({ [account.id]: _, ...rest }) => rest)
        onChanged()
    }

    const save = async (e: React.FormEvent) => {
        e.preventDefault()
        const read = readDrafts(others, drafts)
        if ("error" in read) {
            setError(read.error)
            return
        }
        const typed = properties.flatMap((property) =>
            Object.entries(valuations[property.id] ?? {})
                .filter(([, text]) => text.trim())
                .map(([source, text]) => ({ property, source, amount: parseMoney(text) }))
        )
        const wrong = typed.find((valuation) => !valuation.amount || valuation.amount < 0)
        if (wrong) {
            setError(`${wrong.source}'s valuation isn't an amount`)
            return
        }
        if (read.balances.length === 0 && typed.length === 0) {
            setError("Fill in at least one")
            return
        }
        setSaving(true)
        setError(null)
        try {
            // Both replace what's there for the day, so if one fails after
            // another has saved, saving again is safe
            if (read.balances.length > 0) {
                await financeApi.putBalances({ as_of: asOf, balances: read.balances })
            }
            for (const { property, source, amount } of typed) {
                await financeApi.putValuation(property.id, { as_of: asOf, source, amount_gbp: amount as number })
            }
            navigate("/finance/net-worth")
        } catch (err) {
            setError((err as Error).message)
            setSaving(false)
        }
    }

    return (
        <form className="finance-stack" onSubmit={save}>
            <div className="finance-header">
                <h2 className="finance-title">Update balances</h2>
                <label className="finance-checkbox">
                    As of
                    <input
                        className="finance-input"
                        type="date"
                        value={asOf}
                        max={today()}
                        onChange={(e) => setAsOf(e.target.value)}
                        required
                    />
                </label>
            </div>
            <p className="finance-muted">
                Fill in only what you've looked up; the rest keep the balance they have. Paid in is everything paid in
                to date, often shown as net deposits, and tells growth from saving.
            </p>
            {kinds.map((kind) => (
                <div key={kind.value} className="finance-day">
                    <div className="finance-day-head">
                        <span>{kind.label}</span>
                    </div>
                    {kind.accounts.map((account) => (
                        <AccountFields
                            key={account.id}
                            account={account}
                            last={worth.accounts.find((last) => last.account_id === account.id)}
                            draft={drafts[account.id] ?? EMPTY_DRAFT}
                            onChange={(draft) => setDrafts((all) => ({ ...all, [account.id]: draft }))}
                            onClosed={() => forget(account)}
                        />
                    ))}
                </div>
            ))}
            {empty > 0 && (
                <button type="button" className="finance-text-button" onClick={() => setShowEmpty(!showEmpty)}>
                    {showEmpty ? "Hide empty accounts" : `Show ${empty} empty`}
                </button>
            )}
            {properties.map((property) => (
                <PropertyFields
                    key={property.id}
                    account={property}
                    worth={worth.properties.find((p) => p.account_id === property.id)}
                    drafts={valuations[property.id] ?? {}}
                    onChange={(next) => setValuations((all) => ({ ...all, [property.id]: next }))}
                />
            ))}
            <div className="finance-update-save">
                {error && <p className="error-message">{error}</p>}
                <Link className="finance-secondary-button" to="/finance/net-worth">
                    Cancel
                </Link>
                <button type="submit" className="finance-primary-button" disabled={saving}>
                    {saving ? "Saving..." : "Save balances"}
                </button>
            </div>
        </form>
    )
}

export default function UpdateBalances() {
    const { state, refreshing, reload } = useFinanceLoad<UpdateData>(async () => {
        const [worth, accounts] = await Promise.all([financeApi.netWorth(), financeApi.accounts()])
        return { worth, accounts }
    }, [])

    return (
        <FinancePage state={state} refreshing={refreshing} onRefresh={reload} what="Accounts">
            {(data) => <UpdateForm {...data} onChanged={reload} />}
        </FinancePage>
    )
}
