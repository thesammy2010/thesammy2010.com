import React, { useMemo, useState } from "react"

import { financeApi, invalidateReferences, Merchant, MerchantStats, useFinanceLoad } from "../../components/finance/api"
import FinancePage from "../../components/finance/FinancePage"
import { duplicateGroups } from "../../components/finance/merchantDuplicates"

interface Loaded {
    merchants: Merchant[]
    stats: MerchantStats | null
}

// The merchants being merged while the one to keep is chosen.
function KeepChooser({
    group,
    counts,
    working,
    onMerge,
    onCancel
}: {
    group: Merchant[]
    counts: Map<string, number>
    working: boolean
    onMerge: (keep: Merchant) => void
    onCancel: () => void
}) {
    // The most used first: usually the name to keep.
    const ordered = [...group].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
    return (
        <div className="popup-overlay" onClick={onCancel}>
            <div className="popup-form finance-form" onClick={(e) => e.stopPropagation()}>
                <button className="close-button" onClick={onCancel} aria-label="Close">
                    ✖
                </button>
                <h2>Keep which name?</h2>
                <p className="finance-muted">
                    The others' spends move to the one kept, and they're removed: {group.map((m) => m.name).join(", ")}.
                </p>
                <div className="finance-keep-list">
                    {ordered.map((merchant) => (
                        <button
                            key={merchant.id}
                            type="button"
                            className="finance-secondary-button"
                            disabled={working}
                            onClick={() => onMerge(merchant)}
                        >
                            {merchant.name}
                            {counts.has(merchant.id) && ` (${counts.get(merchant.id)})`}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    )
}

function MergeList({ merchants, stats, onMerged }: Loaded & { onMerged: () => void }) {
    const [search, setSearch] = useState("")
    const [selection, setSelection] = useState<Set<string>>(new Set())
    const [merging, setMerging] = useState<Merchant[] | null>(null)
    const [working, setWorking] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [done, setDone] = useState<string | null>(null)

    const duplicates = useMemo(() => duplicateGroups(merchants), [merchants])
    // How many spends each has, for the most used, to help choose the one to keep.
    const counts = useMemo(
        () => new Map((stats?.by_count ?? []).map((spend) => [spend.merchant_id, spend.transactions])),
        [stats]
    )
    const query = search.trim().toLowerCase()
    const filtered = query
        ? merchants.filter((m) => m.name.toLowerCase().includes(query) || selection.has(m.id))
        : merchants

    const toggle = (id: string) => {
        const next = new Set(selection)
        if (next.has(id)) {
            next.delete(id)
        } else {
            next.add(id)
        }
        setSelection(next)
    }

    const merge = async (group: Merchant[], keep: Merchant) => {
        const others = group.map((m) => m.id).filter((id) => id !== keep.id)
        if (!others.length) {
            return
        }
        setWorking(true)
        setError(null)
        try {
            const result = await financeApi.mergeMerchants(keep.id, others)
            const next = new Set(selection)
            group.forEach((m) => next.delete(m.id))
            setSelection(next)
            setMerging(null)
            setDone(
                `Merged into ${result.merchant.name}, ${result.transactions_moved} ${
                    result.transactions_moved === 1 ? "spend" : "spends"
                } moved`
            )
            invalidateReferences()
            onMerged()
        } catch (err) {
            setMerging(null)
            setError((err as Error).message)
        } finally {
            setWorking(false)
        }
    }

    return (
        <>
            {done && <div className="finance-card finance-notice">{done}</div>}
            {error && <p className="error-message">{error}</p>}

            <div className="finance-columns">
                <div className="finance-card">
                    <h4 className="top-list-title">Look like the same place</h4>
                    <p className="finance-muted">
                        Names that match once case, spacing and words like “Ltd” are set aside. Click one to choose the
                        name to keep.
                    </p>
                    {duplicates.length === 0 ? (
                        <p className="finance-muted">No merchants look alike.</p>
                    ) : (
                        <ul className="finance-recurring-list">
                            {duplicates.map((group) => (
                                <li key={group[0].id} className="finance-recurring-row">
                                    <button
                                        type="button"
                                        className="finance-recurring-main"
                                        onClick={() => setMerging(group)}
                                    >
                                        <span className="finance-row-title">
                                            {group.map((m) => m.name).join(" · ")}
                                        </span>
                                        <span className="finance-row-meta">Merge these {group.length}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="finance-card">
                    <h4 className="top-list-title">Every merchant</h4>
                    <p className="finance-muted">
                        Pick two or more to merge. The number is how many spends each has, for the most used.
                    </p>
                    <div className="finance-inline-form">
                        <input
                            className="finance-input"
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search merchants"
                            aria-label="Search merchants"
                        />
                        <button
                            type="button"
                            className="finance-primary-button"
                            disabled={selection.size < 2 || working}
                            onClick={() => setMerging(merchants.filter((m) => selection.has(m.id)))}
                        >
                            Merge {selection.size >= 2 ? `${selection.size} merchants` : ""}
                        </button>
                    </div>
                    <ul className="finance-simple-list finance-merchant-list">
                        {filtered.map((merchant) => (
                            <li key={merchant.id}>
                                <label className="finance-checkbox">
                                    <input
                                        type="checkbox"
                                        checked={selection.has(merchant.id)}
                                        onChange={() => toggle(merchant.id)}
                                    />
                                    <span>{merchant.name}</span>
                                </label>
                                {counts.has(merchant.id) && (
                                    <span className="finance-muted">{counts.get(merchant.id)}</span>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>

            {merging && (
                <KeepChooser
                    group={merging}
                    counts={counts}
                    working={working}
                    onMerge={(keep) => merge(merging, keep)}
                    onCancel={() => setMerging(null)}
                />
            )}
        </>
    )
}

// Merging merchants that are really one: those whose names look alike are
// suggested, and any can be picked from the full list. Merging keeps one
// name and moves the others' spends to it, for good - the sheet import files
// their old names under it too. Mirrors the app's MerchantMergeView.
export default function Merchants() {
    const { state, refreshing, reload } = useFinanceLoad<Loaded>(async () => {
        const [merchants, stats] = await Promise.all([
            financeApi.merchants(),
            financeApi.merchantStats({ limit: 100 }).catch(() => null)
        ])
        return { merchants, stats }
    }, [])

    return (
        <FinancePage state={state} refreshing={refreshing} onRefresh={reload} what="Merchants">
            {(loaded) => (
                <>
                    <div className="finance-header">
                        <h2 className="finance-title">Tidy up merchants</h2>
                    </div>
                    <MergeList {...loaded} onMerged={reload} />
                </>
            )}
        </FinancePage>
    )
}
