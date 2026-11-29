import { useState } from "react"

import { GuestInvite, Player, squashApi } from "./api"
import { useCanAccess } from "../../roles"

// On a guest's page: who they are, a link for them to sign up and claim
// their matches (for whoever added them, or an admin), and for an admin,
// merging them into the player they turn out to be.
export default function GuestTools({
    guest,
    players,
    me,
    onMerged
}: {
    guest: Player
    players: Player[]
    me: Player | null
    onMerged: (into: Player) => void
}) {
    const isAdmin = useCanAccess("POST", "/squash/players")
    const [invite, setInvite] = useState<GuestInvite | null>(null)
    const [copied, setCopied] = useState(false)
    const [mergeInto, setMergeInto] = useState("")
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const canInvite = isAdmin || !guest.added_by_id || guest.added_by_id === me?.id
    const addedBy = players.find((p) => p.id === guest.added_by_id)

    const run = async (action: () => Promise<void>) => {
        setBusy(true)
        setError(null)
        try {
            await action()
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(false)
        }
    }

    return (
        <section className="squash-card squash-guest-tools">
            <h3 className="squash-card-title">Guest</h3>
            <p className="squash-muted">
                {guest.name} hasn't signed up{addedBy ? `; ${addedBy.name} added them` : ""}. Matches with a guest don't
                count towards ratings or stats.
            </p>
            {canInvite && guest.is_active && (
                <div className="squash-friend-actions">
                    {invite ? (
                        <>
                            <code className="squash-invite-link">{invite.url}</code>
                            <button
                                type="button"
                                className="squash-secondary-button"
                                onClick={async () => {
                                    await navigator.clipboard.writeText(invite.url)
                                    setCopied(true)
                                }}
                            >
                                {copied ? "✓ Copied" : "Copy link"}
                            </button>
                            <p className="squash-muted">
                                Send it to {guest.name}. It works once, until{" "}
                                {new Date(invite.expires_at).toLocaleDateString()}.
                            </p>
                        </>
                    ) : (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(async () => setInvite(await squashApi.inviteGuest(guest.id)))}
                        >
                            Invite {guest.name} to claim their matches
                        </button>
                    )}
                </div>
            )}
            {isAdmin && (
                <div className="squash-form-row squash-guest-merge">
                    <label>
                        <span>Merge into</span>
                        <select value={mergeInto} onChange={(e) => setMergeInto(e.target.value)}>
                            <option value="">Choose who they are</option>
                            {players
                                .filter((p) => p.id !== guest.id)
                                .map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                        </select>
                    </label>
                    <button
                        type="button"
                        className="squash-danger-button"
                        disabled={busy || !mergeInto}
                        onClick={() => run(async () => onMerged(await squashApi.mergeGuest(guest.id, mergeInto)))}
                    >
                        Merge
                    </button>
                </div>
            )}
            {error && <p className="error-message">{error}</p>}
        </section>
    )
}
