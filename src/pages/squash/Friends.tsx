import React, { useState } from "react"
import { Link } from "react-router-dom"
import { QRCodeSVG } from "qrcode.react"

import {
    Friends as FriendsData,
    GuestInvite,
    Invite,
    Player,
    PublicPlayer,
    SuggestedFriend,
    squashApi,
    useSquashLoad
} from "../../components/squash/api"
import PlayerAvatar from "../../components/squash/PlayerAvatar"
import SquashPage from "../../components/squash/SquashPage"
import { formatWhen } from "../../components/squash/format"
import { GET_ANDROID_APP_URL, inviteLink } from "../../components/squash/friends"
import { useCanAccess } from "../../roles"

interface Loaded {
    friends: FriendsData
    invite: Invite
    publicPlayers: PublicPlayer[]
    // Friends of your friends, to ask
    suggested: SuggestedFriend[]
    // Everyone you can see, for your guests
    players: Player[]
    // Who you've blocked, by name
    blocked: Player[]
}

async function loadBlocked(): Promise<Player[]> {
    const ids = new Set(await squashApi.blocks())
    if (ids.size === 0) {
        return []
    }
    return (await squashApi.players(true)).filter((player) => ids.has(player.id))
}

// Guests you added, someone who hasn't signed up, each with a link to send
// them to sign up and claim their matches.
function GuestsCard({ guests }: { guests: Player[] }) {
    const [invites, setInvites] = useState<Record<string, GuestInvite>>({})
    const [copied, setCopied] = useState<string | null>(null)

    if (guests.length === 0) {
        return null
    }
    return (
        <section className="squash-card">
            <h3 className="squash-card-title">Your guests</h3>
            <p className="squash-muted">
                People you added to play who haven't signed up. Invite them, and their matches become theirs.
            </p>
            <ul className="squash-friend-list">
                {guests.map((guest) => {
                    const invite = invites[guest.id]
                    return (
                        <PlayerRow key={guest.id} player={guest}>
                            {invite ? (
                                <button
                                    type="button"
                                    className="squash-secondary-button"
                                    onClick={async () => {
                                        await navigator.clipboard.writeText(invite.url)
                                        setCopied(guest.id)
                                    }}
                                >
                                    {copied === guest.id ? "✓ Copied" : "Copy invite link"}
                                </button>
                            ) : (
                                <ActionButton
                                    label={`Invite ${guest.name}`}
                                    busyLabel="Making a link..."
                                    onClick={async () => {
                                        const made = await squashApi.inviteGuest(guest.id)
                                        setInvites((current) => ({ ...current, [guest.id]: made }))
                                    }}
                                />
                            )}
                        </PlayerRow>
                    )
                })}
            </ul>
        </section>
    )
}

// Whether you're shown to everyone, who can then ask to be friends from your profile.
function PublicSetting({ me }: { me: Player }) {
    const [isPublic, setIsPublic] = useState(me.is_public ?? false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const choose = async (next: boolean) => {
        setSaving(true)
        setError(null)
        try {
            setIsPublic((await squashApi.setMyPreferences({ is_public: next })).is_public ?? next)
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <section className="squash-card">
            <label className="squash-checkbox">
                <input
                    type="checkbox"
                    checked={isPublic}
                    disabled={saving}
                    onChange={(event) => void choose(event.target.checked)}
                />
                Show me to everyone
            </label>
            <p className="squash-muted">
                {isPublic
                    ? "Everyone in the group can find you under Find players and ask to be your friend."
                    : "Only people with your invite link can ask to be your friend."}
            </p>
            {error && <p className="error-message">{error}</p>}
        </section>
    )
}

// A button that does something with the API, showing it's busy and any
// failure beside it. `confirm` asks for a second tap first, for something
// that can't be undone by the other player.
export function ActionButton({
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

export function PlayerRow({ player, when, children }: { player: Player; when?: string; children: React.ReactNode }) {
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
                // The link in the text too: copying from a share sheet takes only the text
                text: `Be my friend on How2Squash: ${link}\n\nNo app yet? Get it on iPhone: ${invite.get_app_url} or Android: ${GET_ANDROID_APP_URL}`
            })
            .catch(() => undefined)

    return (
        <section className="squash-card squash-invite-card">
            <h3 className="squash-card-title">Your invite link</h3>
            <p className="squash-muted">
                Anyone in the group who opens it can ask to be your friend. Someone without the app is sent to{" "}
                <a href={invite.get_app_url} target="_blank" rel="noreferrer">
                    get it on the App Store
                </a>{" "}
                or{" "}
                <a href={GET_ANDROID_APP_URL} target="_blank" rel="noreferrer">
                    on Android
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
    const isAdmin = useCanAccess("POST", "/squash/players")
    const { state, setState, refreshing, reload } = useSquashLoad<Loaded>(async () => {
        const [friends, invite, publicPlayers, blocked, suggested, players] = await Promise.all([
            squashApi.friends(),
            squashApi.invite(),
            squashApi.publicPlayers(),
            loadBlocked(),
            squashApi.suggestedFriends().catch(() => []),
            squashApi.players().catch(() => [])
        ])
        return { friends, invite, publicPlayers, blocked, suggested, players }
    }, [])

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
    const update = (data: Partial<Loaded>) =>
        setState((current) =>
            current.status === "ready" ? { ...current, data: { ...current.data, ...data } } : current
        )
    // Blocking ends any friendship or request, so all of it's loaded again
    const blockChanged = async () => {
        const [friends, publicPlayers, blocked] = await Promise.all([
            squashApi.friends(),
            squashApi.publicPlayers(),
            loadBlocked()
        ])
        update({ friends, publicPlayers, blocked })
    }

    return (
        <SquashPage state={state} refreshing={refreshing} onRefresh={reload} what="Friends">
            {({ friends, invite, publicPlayers, blocked, suggested, players }, me) => (
                <>
                    <div className="squash-header">
                        <h2 className="squash-title">Friends</h2>
                    </div>
                    <p className="squash-muted">
                        {me?.is_friend === null || me?.is_friend === undefined
                            ? "Friends ask through each other's invite links. For now everyone in the group still sees everyone; from How2Squash 2.0 you'll see and play your friends."
                            : "You see and play your friends. Friends ask through each other's invite links, or from Find players."}
                    </p>

                    <InviteCard invite={invite} onNew={setInvite} />
                    {me && <PublicSetting key={me.id} me={me} />}
                    <GuestsCard
                        guests={players.filter(
                            (p) =>
                                p.user_id === null &&
                                p.is_active &&
                                (p.added_by_id === me?.id || (isAdmin && !p.added_by_id))
                        )}
                    />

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
                                        <ActionButton
                                            label="Block"
                                            busyLabel="Blocking..."
                                            confirm={`Block ${player.name}?`}
                                            danger
                                            onClick={async () => {
                                                await squashApi.block(player.id)
                                                await blockChanged()
                                            }}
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

                    {suggested.length > 0 && (
                        <section className="squash-card">
                            <h3 className="squash-card-title">People you may know</h3>
                            <p className="squash-muted">Friends of your friends. They'll be asked to accept.</p>
                            <ul className="squash-friend-list">
                                {suggested.map(({ player, friends_in_common }) => (
                                    <PlayerRow key={player.id} player={player}>
                                        <span className="squash-muted">
                                            {friends_in_common} friend{friends_in_common === 1 ? "" : "s"} in common
                                        </span>
                                        <ActionButton
                                            label="Ask to be friends"
                                            busyLabel="Asking..."
                                            onClick={async () => {
                                                await squashApi.askPublic(player.id)
                                                update({
                                                    friends: await squashApi.friends(),
                                                    suggested: await squashApi.suggestedFriends()
                                                })
                                            }}
                                        />
                                    </PlayerRow>
                                ))}
                            </ul>
                        </section>
                    )}

                    <section className="squash-card">
                        <h3 className="squash-card-title">Find players</h3>
                        {publicPlayers.length === 0 ? (
                            <p className="squash-muted">
                                Nobody else has chosen to be shown to everyone yet. Share your invite link instead.
                            </p>
                        ) : (
                            <ul className="squash-friend-list">
                                {publicPlayers.map(({ player, is_friend, request_pending }) => (
                                    <PlayerRow key={player.id} player={player}>
                                        {is_friend ? (
                                            <span className="squash-muted">Friends</span>
                                        ) : request_pending ? (
                                            <span className="squash-muted">Request waiting</span>
                                        ) : (
                                            <ActionButton
                                                label="Ask to be friends"
                                                busyLabel="Asking..."
                                                onClick={async () => {
                                                    await squashApi.askPublic(player.id)
                                                    update({
                                                        friends: await squashApi.friends(),
                                                        publicPlayers: await squashApi.publicPlayers()
                                                    })
                                                }}
                                            />
                                        )}
                                    </PlayerRow>
                                ))}
                            </ul>
                        )}
                    </section>

                    {blocked.length > 0 && (
                        <section className="squash-card">
                            <h3 className="squash-card-title">Blocked</h3>
                            <p className="squash-muted">
                                You don't see their comments or pictures, and neither of you can ask the other to be
                                friends. They aren't told.
                            </p>
                            <ul className="squash-friend-list">
                                {blocked.map((player) => (
                                    <PlayerRow key={player.id} player={player}>
                                        <ActionButton
                                            label="Unblock"
                                            busyLabel="Unblocking..."
                                            onClick={async () => {
                                                await squashApi.unblock(player.id)
                                                await blockChanged()
                                            }}
                                        />
                                    </PlayerRow>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}
        </SquashPage>
    )
}
