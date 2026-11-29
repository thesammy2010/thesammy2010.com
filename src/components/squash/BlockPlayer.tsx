import { useEffect, useState } from "react"

import { Player, squashApi } from "./api"

// Blocking someone from their page: it hides their comments and picture,
// ends any friendship or request between you, and stops new ones either
// way. They aren't told. Asks before blocking; unblocking doesn't bring a
// friendship back.
export default function BlockPlayer({ player }: { player: Player }) {
    const [blocked, setBlocked] = useState<boolean | null>(null)
    const [asking, setAsking] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        squashApi.blocks().then(
            (ids) => !cancelled && setBlocked(ids.includes(player.id)),
            () => !cancelled && setBlocked(false)
        )
        return () => {
            cancelled = true
        }
    }, [player.id])

    if (blocked === null) {
        return null
    }

    const change = async () => {
        if (!blocked && !asking) {
            setAsking(true)
            return
        }
        setBusy(true)
        setError(null)
        try {
            await (blocked ? squashApi.unblock(player.id) : squashApi.block(player.id))
            setBlocked(!blocked)
            setAsking(false)
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="squash-block-player">
            {asking && (
                <p className="squash-muted">
                    Block {player.name}? You won't see their comments or picture, any friendship between you ends, and
                    neither of you can ask the other to be friends. They aren't told.
                </p>
            )}
            <span className="squash-friend-actions">
                <button
                    type="button"
                    className={asking ? "squash-danger-button" : "squash-secondary-button"}
                    onClick={change}
                    disabled={busy}
                >
                    {busy ? "Saving..." : blocked ? "Unblock" : asking ? `Block ${player.name}` : "Block"}
                </button>
                {asking && !busy && (
                    <button type="button" className="squash-secondary-button" onClick={() => setAsking(false)}>
                        Cancel
                    </button>
                )}
            </span>
            {error && <p className="error-message">{error}</p>}
        </div>
    )
}
