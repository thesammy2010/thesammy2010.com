import React, { useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { Clubs as ClubsData, ClubSummary, PublicClub, squashApi, useSquashLoad } from "../../components/squash/api"
import PlayerAvatar from "../../components/squash/PlayerAvatar"
import SquashPage from "../../components/squash/SquashPage"
import { formatWhen } from "../../components/squash/format"
import { ActionButton } from "./Friends"

// Starting a club, with you as its manager. The API says when you've started
// as many as you can, and to contact support for another.
function StartClub({ onStarted }: { onStarted: (club: ClubSummary) => void }) {
    const [open, setOpen] = useState(false)
    const [name, setName] = useState("")
    const [description, setDescription] = useState("")
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    if (!open) {
        return (
            <button type="button" onClick={() => setOpen(true)}>
                Start a club
            </button>
        )
    }
    const submit = async (event: React.FormEvent) => {
        event.preventDefault()
        setSaving(true)
        setError(null)
        try {
            onStarted(
                await squashApi.startClub({
                    name: name.trim(),
                    description: description.trim() || null,
                    venue_id: null
                })
            )
        } catch (err) {
            setError((err as Error).message)
            setSaving(false)
        }
    }
    return (
        <form className="squash-club-form" onSubmit={submit}>
            <label>
                <span>Name</span>
                <input
                    className="squash-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={100}
                    placeholder="Such as Harrow Tuesdays"
                    required
                    autoFocus
                />
            </label>
            <label>
                <span>About it</span>
                <input
                    className="squash-input"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={500}
                    placeholder="Who plays, and when"
                />
            </label>
            {error && <p className="error-message">{error}</p>}
            <div className="form-actions">
                <button type="submit" disabled={saving || !name.trim()}>
                    {saving ? "Starting..." : "Start the club"}
                </button>
                <button type="button" className="squash-secondary-button" onClick={() => setOpen(false)}>
                    Cancel
                </button>
            </div>
        </form>
    )
}

function ClubRow({ club }: { club: ClubSummary }) {
    return (
        <li className="squash-friend-row">
            <Link to={`/squash/clubs/${club.id}`} className="squash-friend-name">
                <span>{club.name}</span>
            </Link>
            <span className="squash-muted">
                {[
                    `${club.member_count} member${club.member_count === 1 ? "" : "s"}`,
                    club.venue,
                    club.role === "manager" ? "You manage it" : null,
                    club.archived_at ? "Archived" : null
                ]
                    .filter(Boolean)
                    .join(" · ")}
            </span>
        </li>
    )
}

// A public club you're not in: what it is and who runs it, and asking to
// join, which its managers decide (the API's ADR 0028).
export function PublicClubRow({ club, onChanged }: { club: PublicClub; onChanged: () => Promise<void> }) {
    const navigate = useNavigate()
    const runBy = club.managers.map((manager) => manager.name).join(", ")
    return (
        <li className="squash-friend-row">
            <span className="squash-friend-name">
                <span>
                    {club.name}
                    <span className="squash-muted">
                        {" · "}
                        {[
                            `${club.member_count} member${club.member_count === 1 ? "" : "s"}`,
                            club.venue,
                            runBy ? `Run by ${runBy}` : null
                        ]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                    {club.description && <span className="squash-muted squash-club-about">{club.description}</span>}
                </span>
            </span>
            <span className="squash-friend-actions">
                {club.status === "requested" ? (
                    <>
                        <span className="squash-muted">Asked</span>
                        <ActionButton
                            label="Withdraw"
                            busyLabel="Withdrawing..."
                            onClick={async () => {
                                await squashApi.leaveClub(club.id)
                                await onChanged()
                            }}
                        />
                    </>
                ) : club.status === "invited" ? (
                    <ActionButton
                        label="Join"
                        busyLabel="Joining..."
                        onClick={async () => {
                            await squashApi.acceptClub(club.id)
                            navigate(`/squash/clubs/${club.id}`)
                        }}
                    />
                ) : (
                    <ActionButton
                        label="Ask to join"
                        busyLabel="Asking..."
                        onClick={async () => {
                            const { outcome } = await squashApi.askToJoinClub(club.id)
                            if (outcome === "active") {
                                navigate(`/squash/clubs/${club.id}`)
                            } else {
                                await onChanged()
                            }
                        }}
                    />
                )}
            </span>
        </li>
    )
}

interface Loaded {
    mine: ClubsData
    // Every public club, yours included; none from an API from before them
    found: PublicClub[]
}

// /squash/clubs: invitations to answer, your clubs, starting one, and the
// public clubs to ask to join.
export default function Clubs() {
    const navigate = useNavigate()
    const { state, setState, refreshing, reload } = useSquashLoad<Loaded>(async () => {
        const [mine, found] = await Promise.all([squashApi.clubs(), squashApi.publicClubs().catch(() => [])])
        return { mine, found }
    }, [])
    const update = (mine: ClubsData) =>
        setState((current) => (current.status === "ready" ? { ...current, data: { ...current.data, mine } } : current))
    const refreshFound = async () => {
        const found = await squashApi.publicClubs()
        setState((current) => (current.status === "ready" ? { ...current, data: { ...current.data, found } } : current))
    }

    return (
        <SquashPage state={state} refreshing={refreshing} onRefresh={reload} what="Clubs">
            {({ mine: data, found }) => {
                const yours = new Set([...data.clubs, ...data.invitations.map((i) => i.club)].map((c) => c.id))
                const findable = found.filter((club) => club.status !== "active" && !yours.has(club.id))
                return (
                    <>
                        <div className="squash-header">
                            <h2 className="squash-title">Clubs</h2>
                        </div>
                        <p className="squash-muted">
                            A club is a group who play each other regularly, such as at work. Members see each other's
                            club matches without being friends, and each club has its own ladder.
                        </p>

                        {data.invitations.length > 0 && (
                            <section className="squash-card">
                                <h3 className="squash-card-title">Invitations</h3>
                                <ul className="squash-friend-list">
                                    {data.invitations.map(({ club, invited_by, invited_at }) => (
                                        <li key={club.id} className="squash-friend-row">
                                            <span className="squash-friend-name">
                                                {invited_by && <PlayerAvatar player={invited_by} size={32} />}
                                                <span>
                                                    {club.name}
                                                    <span className="squash-muted">
                                                        {invited_by ? ` · from ${invited_by.name}` : ""}
                                                        {invited_at ? ` · ${formatWhen(invited_at)}` : ""}
                                                    </span>
                                                </span>
                                            </span>
                                            <span className="squash-friend-actions">
                                                <ActionButton
                                                    label="Join"
                                                    busyLabel="Joining..."
                                                    onClick={async () => {
                                                        await squashApi.acceptClub(club.id)
                                                        navigate(`/squash/clubs/${club.id}`)
                                                    }}
                                                />
                                                <ActionButton
                                                    label="Decline"
                                                    busyLabel="Declining..."
                                                    onClick={async () => {
                                                        await squashApi.leaveClub(club.id)
                                                        update(await squashApi.clubs())
                                                    }}
                                                />
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        <section className="squash-card">
                            <h3 className="squash-card-title">Your clubs</h3>
                            {data.clubs.length === 0 ? (
                                <p className="squash-muted">
                                    None yet. Ask a club's manager for its link
                                    {data.can_start_club ? ", or start one" : ""}.
                                </p>
                            ) : (
                                <ul className="squash-friend-list">
                                    {data.clubs.map((club) => (
                                        <ClubRow key={club.id} club={club} />
                                    ))}
                                </ul>
                            )}
                            {data.can_start_club ? (
                                <StartClub onStarted={(club) => navigate(`/squash/clubs/${club.id}`)} />
                            ) : (
                                <p className="squash-muted">
                                    {data.cannot_start_reason ??
                                        "You've started as many clubs as you can. Contact support if you need another."}
                                </p>
                            )}
                        </section>

                        {findable.length > 0 && (
                            <section className="squash-card">
                                <h3 className="squash-card-title">Public clubs</h3>
                                <p className="squash-muted">
                                    Clubs whose managers have made them public. Ask to join one, and its managers
                                    decide. Only its members see who's in it and its matches.
                                </p>
                                <ul className="squash-friend-list">
                                    {findable.map((club) => (
                                        <PublicClubRow key={club.id} club={club} onChanged={refreshFound} />
                                    ))}
                                </ul>
                            </section>
                        )}
                    </>
                )
            }}
        </SquashPage>
    )
}
