import React, { useState } from "react"

import { Account, financeApi } from "./api"
import { formatGBP, today } from "./format"
import { toInput } from "./netWorth"

interface Props {
    account: Account
    // What it holds now, which stops counting once it's closed
    worth: number
    // A full button, rather than one small enough for a row's small print
    prominent?: boolean
    onChanged: () => void
}

// Closes an account from today, or reopens one. An earlier day is set in its
// form. One with something still in it asks first, as net worth changes.
export default function CloseAccount({ account, worth, prominent, onChanged }: Props) {
    const [confirming, setConfirming] = useState(false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const style = prominent ? "finance-secondary-button" : "finance-text-button finance-close-button"
    const label = `${account.provider} ${account.name}`

    const save = async (closedOn: string | null) => {
        setSaving(true)
        setError(null)
        try {
            await financeApi.updateAccount(account.id, { ...toInput(account), closed_on: closedOn })
            onChanged()
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSaving(false)
            setConfirming(false)
        }
    }

    if (confirming) {
        return (
            <span className="finance-confirm">
                Its {formatGBP(worth)} stops counting from today.
                <button type="button" className={style} disabled={saving} onClick={() => save(today())}>
                    {saving ? "Closing..." : "Close it"}
                </button>
                <button type="button" className={style} disabled={saving} onClick={() => setConfirming(false)}>
                    Keep
                </button>
            </span>
        )
    }
    return (
        <>
            {account.closed_on ? (
                <button type="button" className={style} disabled={saving} onClick={() => save(null)}>
                    Reopen
                </button>
            ) : (
                <button
                    type="button"
                    className={style}
                    disabled={saving}
                    aria-label={`Close ${label}`}
                    onClick={() => (worth === 0 ? save(today()) : setConfirming(true))}
                >
                    Close account
                </button>
            )}
            {error && <span className="finance-over"> {error}</span>}
        </>
    )
}
