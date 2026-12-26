import React, { useState } from "react"

import { Account, AccountInput, AccountKind, financeApi, HomeType, TaxWrapper } from "./api"
import { ACCOUNT_KINDS, areaName, areaSlug, canBeSecured, HOME_TYPES, parseMoney, TAX_WRAPPERS } from "./netWorth"
import "../go_heavier/LocationForm.css"
import "./Finance.css"

interface Props {
    accounts: Account[]
    // Set to edit an account; left out to add one.
    account?: Account
    onClose: () => void
    onSaved: (account: Account) => void
}

export default function AccountForm({ accounts, account, onClose, onSaved }: Props) {
    const [provider, setProvider] = useState(account?.provider ?? "")
    const [name, setName] = useState(account?.name ?? "")
    const [kind, setKind] = useState<AccountKind>(account?.kind ?? "savings")
    const [taxWrapper, setTaxWrapper] = useState<TaxWrapper | "">(account?.tax_wrapper ?? "")
    const [liquid, setLiquid] = useState(account?.is_liquid ?? true)
    const [counts, setCounts] = useState(account?.counts_in_net_worth ?? true)
    const [securedOn, setSecuredOn] = useState(account?.secured_on_id ?? "")
    const [deposit, setDeposit] = useState(account?.deposit_gbp != null ? String(account.deposit_gbp) : "")
    const [area, setArea] = useState(areaName(account?.area ?? ""))
    const [homeType, setHomeType] = useState<HomeType | "">(account?.home_type ?? "")
    const [closedOn, setClosedOn] = useState(account?.closed_on ?? "")
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const properties = accounts.filter((a) => a.kind === "property" && a.id !== account?.id)
    const providers = Array.from(new Set(accounts.map((a) => a.provider)))

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        const depositGbp = parseMoney(deposit)
        if (kind === "property" && deposit.trim() && depositGbp === null) {
            setError("The deposit isn't an amount")
            return
        }
        setSaving(true)
        setError(null)
        // The API turns away what doesn't go with the kind, such as a deposit
        // left over from before it was changed
        const body: AccountInput = {
            provider: provider.trim(),
            name: name.trim(),
            kind,
            tax_wrapper: taxWrapper || null,
            is_liquid: liquid,
            counts_in_net_worth: counts,
            secured_on_id: canBeSecured(kind) ? securedOn || null : null,
            deposit_gbp: kind === "property" ? depositGbp : null,
            area: kind === "property" ? areaSlug(area) || null : null,
            home_type: kind === "property" ? homeType || null : null,
            closed_on: closedOn || null
        }
        try {
            onSaved(account ? await financeApi.updateAccount(account.id, body) : await financeApi.createAccount(body))
        } catch (err) {
            setError((err as Error).message)
            setSaving(false)
        }
    }

    return (
        <div className="popup-overlay" onClick={onClose}>
            <div className="popup-form finance-form" onClick={(e) => e.stopPropagation()}>
                <button className="close-button" onClick={onClose} aria-label="Close">
                    ✖
                </button>
                <h2>{account ? "Edit account" : "Add an account"}</h2>
                <form onSubmit={handleSubmit}>
                    <label>
                        <span>
                            Provider <span className="required">*</span>
                        </span>
                        <input
                            type="text"
                            list="finance-providers"
                            value={provider}
                            onChange={(e) => setProvider(e.target.value)}
                            placeholder={kind === "property" ? "Where it is" : "e.g. Trading 212"}
                            maxLength={64}
                            required
                            autoFocus={!account}
                        />
                        <datalist id="finance-providers">
                            {providers.map((p) => (
                                <option key={p} value={p} />
                            ))}
                        </datalist>
                    </label>
                    <label>
                        <span>
                            Name <span className="required">*</span>
                        </span>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Cash ISA"
                            maxLength={64}
                            required
                        />
                    </label>
                    <div className="finance-form-row">
                        <label>
                            Kind
                            <select value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
                                {ACCOUNT_KINDS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Tax
                            <select
                                value={taxWrapper}
                                onChange={(e) => setTaxWrapper(e.target.value as TaxWrapper | "")}
                            >
                                <option value="">Taxed as normal</option>
                                {TAX_WRAPPERS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                    {canBeSecured(kind) && (
                        <label>
                            Secured on
                            <select value={securedOn} onChange={(e) => setSecuredOn(e.target.value)}>
                                <option value="">Nothing</option>
                                {properties.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}, {p.provider}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {kind === "property" && (
                        <div className="finance-form-row">
                            <label>
                                Council area
                                <input
                                    type="text"
                                    value={area}
                                    onChange={(e) => setArea(e.target.value)}
                                    placeholder="To follow prices there"
                                    maxLength={64}
                                />
                            </label>
                            <label>
                                Type of home
                                <select value={homeType} onChange={(e) => setHomeType(e.target.value as HomeType | "")}>
                                    <option value="">Not set</option>
                                    {HOME_TYPES.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    )}
                    {kind === "property" && (
                        <label>
                            Deposit (£)
                            <input
                                type="text"
                                inputMode="decimal"
                                value={deposit}
                                onChange={(e) => setDeposit(e.target.value)}
                                placeholder="What was put down, to measure its gain from"
                            />
                        </label>
                    )}
                    <label className="finance-checkbox">
                        <input type="checkbox" checked={counts} onChange={(e) => setCounts(e.target.checked)} />
                        <span>Counts in net worth</span>
                    </label>
                    <label className="finance-checkbox">
                        <input type="checkbox" checked={liquid} onChange={(e) => setLiquid(e.target.checked)} />
                        <span>Can be spent now, or is due now</span>
                    </label>
                    {account && (
                        <label>
                            Closed on
                            <input type="date" value={closedOn} onChange={(e) => setClosedOn(e.target.value)} />
                        </label>
                    )}

                    {error && <p className="error-message">{error}</p>}
                    <div className="form-actions">
                        <button type="submit" disabled={saving}>
                            {saving ? "Saving..." : account ? "Save changes" : "Add account"}
                        </button>
                        <button type="button" onClick={onClose}>
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
