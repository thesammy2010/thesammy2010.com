import React, { useState } from "react"
import { Link } from "react-router-dom"
import { QRCodeSVG } from "qrcode.react"

import { Friends as FriendsData, Invite, Player, squashApi, useSquashLoad } from "../../components/squash/api"
import PlayerAvatar from "../../components/squash/PlayerAvatar"
import SquashPage from "../../components/squash/SquashPage"
import { formatWhen } from "../../components/squash/format"
import { inviteLink } from "../../components/squash/friends"

interface Loaded {
    friends: FriendsData
    invite: Invite
}

// A button that does something with the API, showing it's busy and any
// failure beside it. `confirm` asks for a second tap first, for something
// that can't be undone by the other player.
function ActionButton({
    label,
    busyLabel,
    confirm,
    danger,
    onClick
}: {
    label: string
    busyLabel: string
    confirm?: string
    danger?: boolean
    onClick: () => Promise<void>
}) {
    const [busy, setBusy] = useState(false)
    const [asking, setAsking] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const run = async () => {
        if (confirm && !asking) {
            setAsking(true)
            return
        }
        setBusy(true)
        setError(null)
        try {
            await onClick()
        } catch (err) {
            setError((err as Error).message)
            setBusy(false)
            setAsking(false)
        }
    }

    return (
        <span className="squash-friend-action">
            <button
                type="button"
                className={danger || asking ? "squash-danger-button" : "squash-secondary-button"}
                onClick={run}
                disabled={busy}
            >
                {busy ? busyLabel : asking && confirm ? confirm : label}
            </button>
            {asking && !busy && (
                <button type="button" className="squash-secondary-button" onClick={() => setAsking(false)}>
                    Cancel
                </button>
            )}
            {error && <span className="squash-inline-error">{error}</span>}
        </span>
    )
}

function PlayerRow({ player, when, children }: { player: Player; when?: string; children: React.ReactNode }) {
    return (
        <li className="squash-friend-row">
            <Link to={`/squash/players/${player.id}`} className="squash-friend-name">
                <PlayerAvatar player={player} size={32} />
                <span>{player.name}</span>
            </Link>
            {when && <span className="squash-muted">{formatWhen(when)}</span>}
            <span className="squash-friend-actions">{children}</span>
        </li>
    )
}

// Your link, to copy, share or show as a QR code, and a way to replace it.
function InviteCard({ invite, onNew }: { invite: Invite; onNew: (invite: Invite) => void }) {
    const [copied, setCopied] = useState(false)
    const [showQr, setShowQr] = useState(false)
    const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function"
    const link = inviteLink(invite.code)

    const copy = async () => {
        await navigator.clipboard.writeText(link)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
    }

    const share = () =>
        navigator
            .share({
                title: "Play squash with me on How2Squash",
                // The link in the text, on a line of its own: some apps join a
                // separate link and text with only a space, gluing the text on
                text: `Be my friend on How2Squash: ${link}\n\nNo app yet? Get it here: ${invite.get_app_url}`
            })
            .catch(() => undefined)

    return (
        <section className="squash-card squash-invite-card">
            <h3 className="squash-card-title">Your invite link</h3>
            <p className="squash-muted">
                Anyone in the group who opens it can ask to be your friend. Someone without the app is sent to{" "}
                <a href={invite.get_app_url} target="_blank" rel="noreferrer">
                    get it on TestFlight
                </a>
                .
            </p>
            <div className="squash-invite-link">
                <code>{link}</code>
            </div>
            <div className="squash-friend-actions">
                <button type="button" className="squash-secondary-button" onClick={copy}>
                    {copied ? "✓ Copied" : "Copy link"}
                </button>
                {canShare && (
                    <button type="button" className="squash-secondary-button" onClick={share}>
                        Share
                    </button>
                )}
                <button type="button" className="squash-secondary-button" onClick={() => setShowQr(!showQr)}>
                    {showQr ? "Hide QR code" : "Show QR code"}
                </button>
                <ActionButton
                    label="Make a new link"
                    busyLabel="Making..."
                    confirm="The old link will stop working"
                    onClick={async () => onNew(await squashApi.newInvite())}
                />
            </div>
            {showQr && (
                <div className="squash-invite-qr">
                    <QRCodeSVG value={link} size={192} marginSize={2} />
                </div>
            )}
        </section>
    )
}

// Your friends, requests to you and from you, and your invite link.
export default function Friends() {
    const { state, setState, refreshing, reload } = useSquashLoad<Loaded>(
        async () => ({ friends: await squashApi.friends(), invite: await squashApi.invite() }),
        []
    )

    const setFriends = (friends: FriendsData) =>
        setState((current) =>
            current.status === "ready" ? { ...current, data: { ...current.data, friends } } : current
        )
    const setInvite = (invite: Invite) =>
        setState((current) =>
            current.status === "ready" ? { ...current, data: { ...current.data, invite } } : current
        )
    const removed = async (playerId: string) => {
        await squashApi.removeFriend(playerId)
        setFriends(await squashApi.friends())
    }

    return (
        <SquashPage state={state} refreshing={refreshing} onRefresh={reload} what="Friends">
            {({ friends, invite }) => (
                <>
                    <div className="squash-header">
                        <h2 className="squash-title">Friends</h2>
                    </div>
                    <p className="squash-muted">
                        Friends ask through each other's invite links. For now everyone in the group still sees
                        everyone; from How2Squash 2.0 you'll see and play your friends.
                    </p>

                    <InviteCard invite={invite} onNew={setInvite} />

                    {friends.incoming.length > 0 && (
                        <section className="squash-card">
                            <h3 className="squash-card-title">Asking to be your friend</h3>
                            <ul className="squash-friend-list">
                                {friends.incoming.map(({ player, created_at }) => (
                                    <PlayerRow key={player.id} player={player} when={created_at}>
                                        <ActionButton
                                            label="Accept"
                                            busyLabel="Accepting..."
                                            onClick={async () => setFriends(await squashApi.acceptFriend(player.id))}
                                        />
                                        <ActionButton
                                            label="Decline"
                                            busyLabel="Declining..."
                                            onClick={() => removed(player.id)}
                                        />
                                    </PlayerRow>
                                ))}
                            </ul>
                        </section>
                    )}

                    {friends.outgoing.length > 0 && (
                        <section className="squash-card">
                            <h3 className="squash-card-title">Waiting for them to accept</h3>
                            <ul className="squash-friend-list">
                                {friends.outgoing.map(({ player, created_at }) => (
                                    <PlayerRow key={player.id} player={player} when={created_at}>
                                        <ActionButton
                                            label="Withdraw"
                                            busyLabel="Withdrawing..."
                                            onClick={() => removed(player.id)}
                                        />
                                    </PlayerRow>
                                ))}
                            </ul>
                        </section>
                    )}

                    <section className="squash-card">
                        <h3 className="squash-card-title">Your friends ({friends.friends.length})</h3>
                        {friends.friends.length === 0 ? (
                            <p className="squash-muted">None yet. Share your invite link to add some.</p>
                        ) : (
                            <ul className="squash-friend-list">
                                {friends.friends.map((player) => (
                                    <PlayerRow key={player.id} player={player}>
                                        <ActionButton
                                            label="Unfriend"
                                            busyLabel="Removing..."
                                            confirm={`Unfriend ${player.name}?`}
                                            onClick={() => removed(player.id)}
                                        />
                                    </PlayerRow>
                                ))}
                            </ul>
                        )}
                    </section>
                </>
            )}
        </SquashPage>
    )
}
