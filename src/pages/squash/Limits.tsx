import React, { useState } from "react"

import {
    LimitKind,
    LimitsOverview,
    PlayerLimits,
    PlayerLimitsInput,
    squashApi,
    useSquashLoad
} from "../../components/squash/api"
import SquashPage from "../../components/squash/SquashPage"
import { useCanAccess } from "../../roles"
import "./Limits.css"

const LABELS: Record<LimitKind, string> = {
    games: "Games",
    guests: "Guests",
    matches: "Matches",
    comments: "Comments",
    friend_requests: "Friend requests",
    club_invites: "Club invites",
    club_join_requests: "Requests to join clubs"
}

// A kind from an API newer than this page, by its own name
const label = (kind: LimitKind) => LABELS[kind] ?? kind

// A limit as typed: blank for the usual, else a whole number from 0.
function parsed(text: string): number | null | undefined {
    const trimmed = text.trim()
    if (trimmed === "") {
        return null
    }
    const value = Number(trimmed)
    return Number.isInteger(value) && value >= 0 ? value : undefined
}

// How much of a limit is used, as a bar that turns amber near it and red at it.
function Usage({ used, limit, custom }: { used: number; limit: number; custom?: boolean }) {
    const share = limit === 0 ? 1 : Math.min(used / limit, 1)
    const level = share >= 1 ? "full" : share >= 0.8 ? "near" : ""
    return (
        <div className={`squash-limit-usage ${level}`}>
            <span className="squash-limit-numbers">
                {used} <span className="squash-limit-of">of {limit}</span>
                {custom && <span className="squash-limit-custom">custom</span>}
            </span>
            <span className="squash-limit-bar" aria-hidden>
                <span style={{ width: `${share * 100}%` }} />
            </span>
        </div>
    )
}

// One player's limits, changed in place. Blank puts one back to the usual.
function LimitsEditor({
    row,
    onSaved,
    onCancel
}: {
    row: PlayerLimits
    onSaved: (row: PlayerLimits) => void
    onCancel: () => void
}) {
    const [typed, setTyped] = useState<Record<string, string>>(
        Object.fromEntries(row.limits.map((usage) => [usage.kind, usage.own?.toString() ?? ""]))
    )
    const [clubs, setClubs] = useState(row.clubs?.own?.toString() ?? "")
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const custom = row.limits.some((usage) => usage.own !== null) || (row.clubs?.own ?? null) !== null

    const save = async (body: PlayerLimitsInput) => {
        setSaving(true)
        setError(null)
        try {
            onSaved(await squashApi.setPlayerLimits(row.player_id, body))
        } catch (err) {
            setError((err as Error).message)
            setSaving(false)
        }
    }

    const submit = (e: React.FormEvent) => {
        e.preventDefault()
        const body: PlayerLimitsInput = {}
        for (const usage of row.limits) {
            const value = parsed(typed[usage.kind] ?? "")
            if (value === undefined) {
                setError("A limit is a whole number, or blank for the usual")
                return
            }
            body[usage.kind] = value
        }
        if (row.clubs) {
            const allowed = parsed(clubs)
            if (allowed === undefined) {
                setError("A limit is a whole number, or blank for the usual")
                return
            }
            body.clubs_allowed = allowed
        }
        void save(body)
    }

    return (
        <form className="squash-limit-editor" onSubmit={submit}>
            {row.limits.map((usage) => (
                <label key={usage.kind}>
                    {label(usage.kind)} a day
                    <input
                        type="number"
                        min={0}
                        value={typed[usage.kind] ?? ""}
                        onChange={(e) => setTyped((current) => ({ ...current, [usage.kind]: e.target.value }))}
                        placeholder="Usual"
                        disabled={saving}
                    />
                </label>
            ))}
            {row.clubs && (
                <label>
                    Clubs they can start ({row.clubs.used} so far)
                    <input
                        type="number"
                        min={0}
                        value={clubs}
                        onChange={(e) => setClubs(e.target.value)}
                        placeholder={`Usual (${row.clubs.limit})`}
                        disabled={saving}
                    />
                </label>
            )}
            <div className="squash-limit-editor-actions">
                <button type="submit" className="squash-primary-button" disabled={saving}>
                    {saving ? "Saving..." : "Save"}
                </button>
                {custom && (
                    <button
                        type="button"
                        className="squash-secondary-button"
                        disabled={saving}
                        onClick={() => void save(row.clubs ? { clubs_allowed: null } : {})}
                    >
                        Back to usual
                    </button>
                )}
                <button type="button" className="squash-secondary-button" disabled={saving} onClick={onCancel}>
                    Cancel
                </button>
            </div>
            {error && <p className="error-message squash-inline-error">{error}</p>}
        </form>
    )
}

// How many have joined the group in the last 24 hours, and whether someone
// new still joins at once or now asks.
function Joins({ joins }: { joins: LimitsOverview["joins"] }) {
    const status = joins.open
        ? "Newcomers join at once"
        : joins.used >= joins.limit
        ? "Paused: newcomers ask to join until fewer than this have joined in 24 hours"
        : "Closed: newcomers ask to join"
    return (
        <div className="squash-card squash-limits-joins">
            <div className="squash-limits-joins-text">
                <span className="squash-limits-joins-title">Joined in the last 24 hours</span>
                <span className="squash-muted">{status}</span>
            </div>
            <Usage used={joins.used} limit={joins.limit} />
        </div>
    )
}

// What each signed-in player can add in a day, nearest a limit first, and
// how many have joined the group. Admin-only: players never see their
// limits; one who reaches a limit is told to contact support, and this is
// where it's raised.
export default function Limits() {
    const isAdmin = useCanAccess("GET", "/squash/limits")
    const [editing, setEditing] = useState<string | null>(null)
    // Saved since loading, over what was loaded
    const [saved, setSaved] = useState<Record<string, PlayerLimits>>({})
    const { state, refreshing, reload } = useSquashLoad<LimitsOverview | null>(
        async () => (isAdmin ? squashApi.limits() : null),
        [isAdmin]
    )

    return (
        <SquashPage state={state} refreshing={refreshing} onRefresh={reload} what="Limits">
            {(overview) => {
                if (!isAdmin || overview === null) {
                    return (
                        <>
                            <div className="squash-header">
                                <h2 className="squash-title">Limits</h2>
                            </div>
                            <p className="squash-muted">This page is for admins.</p>
                        </>
                    )
                }
                const rows = overview.players.map((row) => saved[row.player_id] ?? row)
                const kinds: LimitKind[] = rows[0]?.limits.map((usage) => usage.kind) ?? []
                return (
                    <>
                        <div className="squash-header">
                            <h2 className="squash-title">Limits</h2>
                        </div>
                        <p className="squash-muted">
                            How much each player can add in 24 hours. Players never see these; anyone who reaches one is
                            told to contact support.
                        </p>
                        <Joins joins={overview.joins} />
                        <div
                            className="squash-card squash-limits-table"
                            role="table"
                            aria-label="Limits"
                            style={{ "--squash-limit-columns": kinds.length } as React.CSSProperties}
                        >
                            <div className="squash-limits-row squash-limits-head" role="row">
                                <span role="columnheader">Player</span>
                                {kinds.map((kind) => (
                                    <span role="columnheader" key={kind}>
                                        {label(kind)}
                                    </span>
                                ))}
                                <span role="columnheader" />
                            </div>
                            {rows.map((row) => (
                                <div className="squash-limits-row" role="row" key={row.player_id}>
                                    <span className="squash-limits-name" role="cell">
                                        {row.name}
                                    </span>
                                    {row.limits.map((usage) => (
                                        <span role="cell" key={usage.kind} data-label={label(usage.kind)}>
                                            <Usage used={usage.used} limit={usage.limit} custom={usage.own !== null} />
                                        </span>
                                    ))}
                                    <span role="cell" className="squash-limits-action">
                                        {editing !== row.player_id && (
                                            <button
                                                type="button"
                                                className="squash-secondary-button"
                                                aria-label={`Change ${row.name}'s limits`}
                                                onClick={() => setEditing(row.player_id)}
                                            >
                                                Change
                                            </button>
                                        )}
                                    </span>
                                    {editing === row.player_id && (
                                        <LimitsEditor
                                            row={row}
                                            onSaved={(updated) => {
                                                setSaved((current) => ({ ...current, [updated.player_id]: updated }))
                                                setEditing(null)
                                            }}
                                            onCancel={() => setEditing(null)}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </>
                )
            }}
        </SquashPage>
    )
}
