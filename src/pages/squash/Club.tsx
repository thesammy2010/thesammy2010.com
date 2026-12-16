import React, { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { QRCodeSVG } from "qrcode.react"

import {
    Club as ClubData,
    ClubLink,
    Match,
    MatchFormat,
    Player,
    Rating,
    squashApi,
    useSquashLoad
} from "../../components/squash/api"
import MatchCard from "../../components/squash/MatchCard"
import MatchForm from "../../components/squash/MatchForm"
import SquashPage from "../../components/squash/SquashPage"
import { clubLink } from "../../components/squash/clubs"
import { ActionButton, PlayerRow } from "./Friends"
import { useCanAccess } from "../../roles"

interface Loaded {
    club: ClubData
    matches: Match[]
    // Everyone the caller sees by name, for the match form and inviting
    players: Player[]
}

// The club's own ladder, from its matches alone. Provisional ratings show,
// marked P, as a new club's ladder would otherwise stay empty for weeks.
function ClubLadder({ clubId }: { clubId: string }) {
    const [format, setFormat] = useState<MatchFormat>("singles")
    const [ratings, setRatings] = useState<Rating[] | null>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        setRatings(null)
        setError(null)
        squashApi.clubRatings(clubId, format).then(
            (found) => !cancelled && setRatings(found),
            (err) => !cancelled && setError((err as Error).message)
        )
        return () => {
            cancelled = true
        }
    }, [clubId, format])

    return (
        <section className="squash-card">
            <h3 className="squash-card-title">Ladder</h3>
            <div className="squash-segmented" role="radiogroup" aria-label="Ladder">
                {(["singles", "doubles"] as MatchFormat[]).map((option) => (
                    <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={format === option}
                        className={format === option ? "active" : ""}
                        onClick={() => setFormat(option)}
                    >
                        {option === "singles" ? "Singles" : "Doubles"}
                    </button>
                ))}
            </div>
            {error && <p className="error-message">{error}</p>}
            {ratings === null && !error && <p className="squash-muted">Loading...</p>}
            {ratings?.length === 0 && (
                <p className="squash-muted">No club matches count yet. Play one, and confirm its result.</p>
            )}
            {ratings && ratings.length > 0 && (
                <table className="squash-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Player</th>
                            <th>Rating</th>
                            <th>Matches</th>
                        </tr>
                    </thead>
                    <tbody>
                        {ratings.map((rating) => (
                            <tr key={rating.player_id}>
                                <td>{rating.rank}</td>
                                <td>
                                    <Link to={`/squash/players/${rating.player_id}`}>{rating.name}</Link>
                                    {rating.provisional && (
                                        <span className="squash-muted" title="From fewer than 20 games">
                                            {" "}
                                            P
                                        </span>
                                    )}
                                </td>
                                <td>{rating.rating}</td>
                                <td>{rating.matches_rated}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <p className="squash-muted">
                Worked out from the club's ranked matches alone. A club match counts on the overall ladder too.
            </p>
        </section>
    )
}

// The club's link, which joins at once, to copy or show as a QR code.
function LinkCard({ clubId }: { clubId: string }) {
    const [link, setLink] = useState<ClubLink | null>(null)
    const [copied, setCopied] = useState(false)
    const [showQr, setShowQr] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const show = async () => {
        setError(null)
        try {
            setLink(await squashApi.clubLink(clubId))
        } catch (err) {
            setError((err as Error).message)
        }
    }

    if (!link) {
        return (
            <div>
                <button type="button" className="squash-secondary-button" onClick={show}>
                    Show the club's link
                </button>
                {error && <span className="squash-inline-error">{error}</span>}
            </div>
        )
    }
    const url = clubLink(link.code)
    return (
        <div>
            <p className="squash-muted">
                Anyone who opens it joins at once, so share it only with people you'd invite.
            </p>
            <div className="squash-invite-link">
                <code>{url}</code>
            </div>
            <div className="squash-friend-actions">
                <button
                    type="button"
                    className="squash-secondary-button"
                    onClick={async () => {
                        await navigator.clipboard.writeText(url)
                        setCopied(true)
                        window.setTimeout(() => setCopied(false), 2000)
                    }}
                >
                    {copied ? "✓ Copied" : "Copy link"}
                </button>
                <button type="button" className="squash-secondary-button" onClick={() => setShowQr(!showQr)}>
                    {showQr ? "Hide QR code" : "Show QR code"}
                </button>
                <ActionButton
                    label="Make a new link"
                    busyLabel="Making..."
                    confirm="The old link will stop working"
                    onClick={async () => setLink(await squashApi.newClubLink(clubId))}
                />
            </div>
            {showQr && (
                <div className="squash-invite-qr">
                    <QRCodeSVG value={url} size={192} marginSize={2} />
                </div>
            )}
        </div>
    )
}

// Inviting someone you see by name, who's told and accepts.
function InviteByName({
    club,
    players,
    onInvited
}: {
    club: ClubData
    players: Player[]
    onInvited: (club: ClubData) => void
}) {
    const [playerId, setPlayerId] = useState("")
    // An admin can also add someone at once, with no invitation to accept
    // (the API's ADR 0027), including someone already invited
    const isAdmin = useCanAccess("POST", "/squash/players")
    const inClub = new Set(
        club.members.filter((member) => !isAdmin || member.status === "active").map((member) => member.player.id)
    )
    const choices = players
        .filter((player) => player.user_id !== null && player.is_active && !inClub.has(player.id))
        .sort((a, b) => a.name.localeCompare(b.name))

    if (choices.length === 0) {
        return <p className="squash-muted">Everyone you know is in it or invited. Share the link instead.</p>
    }
    return (
        <div className="squash-friend-actions">
            <select
                className="squash-input"
                value={playerId}
                onChange={(e) => setPlayerId(e.target.value)}
                aria-label="Player to invite"
            >
                <option value="">{isAdmin ? "Invite or add someone…" : "Invite someone…"}</option>
                {choices.map((player) => (
                    <option key={player.id} value={player.id}>
                        {player.name}
                    </option>
                ))}
            </select>
            {playerId && !club.members.some((m) => m.player.id === playerId) && (
                <ActionButton
                    label="Invite"
                    busyLabel="Inviting..."
                    onClick={async () => {
                        onInvited(await squashApi.inviteToClub(club.id, playerId))
                        setPlayerId("")
                    }}
                />
            )}
            {playerId && isAdmin && (
                <ActionButton
                    label="Add now"
                    busyLabel="Adding..."
                    onClick={async () => {
                        onInvited(await squashApi.addToClub(club.id, [playerId]))
                        setPlayerId("")
                    }}
                />
            )}
        </div>
    )
}

// The club's name and what it's for, for its managers to change.
function EditDetails({ club, onSaved }: { club: ClubData; onSaved: (club: ClubData) => void }) {
    const [name, setName] = useState(club.name)
    const [description, setDescription] = useState(club.description ?? "")
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const changed = name.trim() !== club.name || (description.trim() || null) !== club.description

    const save = async (event: React.FormEvent) => {
        event.preventDefault()
        setSaving(true)
        setError(null)
        try {
            onSaved(await squashApi.updateClub(club.id, { name: name.trim(), description: description.trim() || null }))
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSaving(false)
        }
    }
    return (
        <form className="squash-club-form" onSubmit={save}>
            <label>
                <span>Name</span>
                <input
                    className="squash-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={100}
                    required
                />
            </label>
            <label>
                <span>About it</span>
                <input
                    className="squash-input"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={500}
                />
            </label>
            {error && <p className="error-message">{error}</p>}
            {changed && (
                <button type="submit" disabled={saving || !name.trim()}>
                    {saving ? "Saving..." : "Save"}
                </button>
            )}
        </form>
    )
}

// /squash/clubs/:id: the club's ladder, its matches and members, and for its
// managers, running it.
export default function ClubPage() {
    const { id = "" } = useParams()
    const navigate = useNavigate()
    const [arranging, setArranging] = useState(false)
    const { state, setState, refreshing, reload } = useSquashLoad<Loaded>(async () => {
        const [club, matches, players] = await Promise.all([
            squashApi.club(id),
            squashApi.matches({ club_id: id }, 1),
            squashApi.players().catch(() => [])
        ])
        return { club, matches, players }
    }, [id])

    const setClub = (club: ClubData) =>
        setState((current) => (current.status === "ready" ? { ...current, data: { ...current.data, club } } : current))
    const refreshClub = async () => setClub(await squashApi.club(id))

    return (
        <SquashPage state={state} refreshing={refreshing} onRefresh={reload} what="the Club">
            {({ club, matches, players }, me) => {
                const manages = club.is_manager
                const active = club.members.filter((member) => member.status === "active")
                const invited = club.members.filter((member) => member.status === "invited")
                const managers = active.filter((member) => member.role === "manager").length
                const archived = club.archived_at !== null
                return (
                    <>
                        <div className="squash-header">
                            <h2 className="squash-title">{club.name}</h2>
                        </div>
                        <p className="squash-muted">
                            {[
                                `${club.member_count} member${club.member_count === 1 ? "" : "s"}`,
                                club.venue,
                                archived ? "Archived: it takes no new matches" : null
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </p>
                        {club.description && <p>{club.description}</p>}

                        {club.status === "invited" ? (
                            <section className="squash-card">
                                <p>You've been invited to this club.</p>
                                <div className="squash-friend-actions">
                                    <ActionButton
                                        label="Join"
                                        busyLabel="Joining..."
                                        onClick={async () => {
                                            await squashApi.acceptClub(club.id)
                                            reload()
                                        }}
                                    />
                                    <ActionButton
                                        label="Decline"
                                        busyLabel="Declining..."
                                        onClick={async () => {
                                            await squashApi.leaveClub(club.id)
                                            navigate("/squash/clubs")
                                        }}
                                    />
                                </div>
                            </section>
                        ) : (
                            !archived &&
                            club.role !== null && (
                                <div className="squash-friend-actions">
                                    <button type="button" onClick={() => setArranging(true)}>
                                        New club match
                                    </button>
                                </div>
                            )
                        )}

                        <ClubLadder clubId={club.id} />

                        <section className="squash-card">
                            <h3 className="squash-card-title">Matches</h3>
                            {matches.length === 0 ? (
                                <p className="squash-muted">No club matches yet.</p>
                            ) : (
                                <div className="squash-match-list">
                                    {matches.map((match) => (
                                        <MatchCard key={match.id} match={match} players={players} me={me} />
                                    ))}
                                </div>
                            )}
                        </section>

                        <section className="squash-card">
                            <h3 className="squash-card-title">Members ({active.length})</h3>
                            <p className="squash-muted">
                                Members see each other's club matches and name, but not friendlies or full stats unless
                                they're friends.
                            </p>
                            <ul className="squash-friend-list">
                                {active.map((member) => {
                                    const isMe = member.player.id === me?.id
                                    const lastManager = member.role === "manager" && managers <= 1
                                    return (
                                        <PlayerRow key={member.player.id} player={member.player}>
                                            {member.role === "manager" && <span className="squash-muted">Manager</span>}
                                            {manages && !isMe && (
                                                <>
                                                    {member.role === "member" ? (
                                                        <ActionButton
                                                            label="Make manager"
                                                            busyLabel="Saving..."
                                                            onClick={async () => {
                                                                await squashApi.setClubRole(
                                                                    club.id,
                                                                    member.player.id,
                                                                    "manager"
                                                                )
                                                                await refreshClub()
                                                            }}
                                                        />
                                                    ) : (
                                                        !lastManager && (
                                                            <ActionButton
                                                                label="Make member"
                                                                busyLabel="Saving..."
                                                                onClick={async () => {
                                                                    await squashApi.setClubRole(
                                                                        club.id,
                                                                        member.player.id,
                                                                        "member"
                                                                    )
                                                                    await refreshClub()
                                                                }}
                                                            />
                                                        )
                                                    )}
                                                    {!lastManager && (
                                                        <ActionButton
                                                            label="Remove"
                                                            busyLabel="Removing..."
                                                            confirm={`Remove ${member.player.name}?`}
                                                            danger
                                                            onClick={async () => {
                                                                await squashApi.removeFromClub(
                                                                    club.id,
                                                                    member.player.id
                                                                )
                                                                await refreshClub()
                                                            }}
                                                        />
                                                    )}
                                                </>
                                            )}
                                        </PlayerRow>
                                    )
                                })}
                            </ul>
                            {invited.length > 0 && (
                                <>
                                    <h4>Invited</h4>
                                    <ul className="squash-friend-list">
                                        {invited.map((member) => (
                                            <PlayerRow
                                                key={member.player.id}
                                                player={member.player}
                                                when={member.invited_at ?? undefined}
                                            >
                                                <ActionButton
                                                    label="Withdraw"
                                                    busyLabel="Withdrawing..."
                                                    onClick={async () => {
                                                        await squashApi.removeFromClub(club.id, member.player.id)
                                                        await refreshClub()
                                                    }}
                                                />
                                            </PlayerRow>
                                        ))}
                                    </ul>
                                </>
                            )}
                        </section>

                        {manages && (
                            <section className="squash-card">
                                <h3 className="squash-card-title">Manage the club</h3>
                                {!archived && (
                                    <>
                                        <InviteByName club={club} players={players} onInvited={setClub} />
                                        <LinkCard clubId={club.id} />
                                    </>
                                )}
                                <EditDetails key={club.name + (club.description ?? "")} club={club} onSaved={setClub} />
                                <ActionButton
                                    label={archived ? "Bring it back" : "Archive the club"}
                                    busyLabel="Saving..."
                                    confirm={
                                        archived
                                            ? undefined
                                            : "Archive it? It drops out of lists and takes no new matches"
                                    }
                                    danger={!archived}
                                    onClick={async () =>
                                        setClub(await squashApi.updateClub(club.id, { archived: !archived }))
                                    }
                                />
                            </section>
                        )}

                        {club.role !== null && (
                            <section className="squash-card">
                                <ActionButton
                                    label="Leave the club"
                                    busyLabel="Leaving..."
                                    confirm="Leave it? You keep the club matches you played in"
                                    danger
                                    onClick={async () => {
                                        await squashApi.leaveClub(club.id)
                                        navigate("/squash/clubs")
                                    }}
                                />
                                {club.role === "manager" && managers <= 1 && active.length > 1 && (
                                    <p className="squash-muted">Make someone else a manager before you leave.</p>
                                )}
                            </section>
                        )}

                        {arranging && (
                            <MatchForm
                                players={players}
                                me={me}
                                defaultClubId={club.id}
                                onClose={() => setArranging(false)}
                                onSaved={(match) => navigate(`/squash/matches/${match.id}`)}
                            />
                        )}
                    </>
                )
            }}
        </SquashPage>
    )
}
