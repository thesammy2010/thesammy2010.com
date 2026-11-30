import React, { useState } from "react"
import { Link, useParams } from "react-router-dom"

import { FriendRequestOutcome, InviteOwner, squashApi, useSquashLoad } from "../../components/squash/api"
import { GET_APP_URL, linkCode } from "../../components/squash/friends"
import PlayerAvatar from "../../components/squash/PlayerAvatar"
import SquashPage from "../../components/squash/SquashPage"

const SENT: Record<FriendRequestOutcome, string> = {
    requested: "Request sent. You'll be friends once they accept.",
    friends: "They'd already asked you, so you're friends now.",
    already_friends: "You're already friends."
}

// Where to get the app, shown to everyone who opens an invite, signed in or
// not, and a way into it for those who have it. The app's own scheme, since a
// universal link tapped on the page it opens to stays in the browser.
export function GetTheApp({ code }: { code: string }) {
    return (
        <section className="squash-card squash-get-app">
            <img className="squash-get-app-icon" src="/icons/how2squash-180.png" alt="" />
            <div>
                <h3 className="squash-card-title">You've been invited to How2Squash</h3>
                <p className="squash-muted">
                    Score squash matches live from your phone or watch. Open this invite in the app if you have it, get
                    the app, or carry on here.
                </p>
            </div>
            <div className="squash-get-app-actions">
                <a className="squash-button-link" href={`how2squash://invite/${encodeURIComponent(code)}`}>
                    Open in How2Squash
                </a>
                <a className="squash-button-link" href={GET_APP_URL} target="_blank" rel="noreferrer">
                    Get the app on TestFlight
                </a>
            </div>
        </section>
    )
}

export function SendRequest({ code, owner }: { code: string; owner: InviteOwner }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [outcome, setOutcome] = useState<FriendRequestOutcome | null>(owner.is_friend ? "already_friends" : null)

    const send = async () => {
        setBusy(true)
        setError(null)
        try {
            setOutcome((await squashApi.sendFriendRequest(code)).outcome)
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(false)
        }
    }

    const player = { id: code, name: owner.name, picture_url: owner.picture_url }
    return (
        <section className="squash-card squash-invite-owner">
            <PlayerAvatar player={player} size={72} />
            <h3 className="squash-card-title">{owner.name}</h3>
            {owner.is_you ? (
                <p className="squash-muted">
                    This is your own invite link. Share it from <Link to="/squash/friends">Friends</Link>.
                </p>
            ) : outcome ? (
                <p>{SENT[outcome]}</p>
            ) : owner.request_pending ? (
                <p className="squash-muted">
                    There's already a request between you. See <Link to="/squash/friends">Friends</Link>.
                </p>
            ) : (
                <>
                    <p className="squash-muted">wants to be your friend on How2Squash.</p>
                    <button type="button" onClick={send} disabled={busy}>
                        {busy ? "Sending..." : "Send friend request"}
                    </button>
                </>
            )}
            {error && <p className="error-message">{error}</p>}
            {(outcome || owner.is_friend) && (
                <p>
                    <Link to="/squash/friends">See your friends</Link>
                </p>
            )}
        </section>
    )
}

// An invite link, /squash/invite/<code>: whose it is, and asking them to be
// friends. The app opens these itself when it's installed.
export default function Invite() {
    const code = linkCode(useParams().code ?? "")
    const { state, refreshing, reload } = useSquashLoad<InviteOwner>(() => squashApi.lookUpInvite(code), [code])

    return (
        <SquashPage
            state={state}
            refreshing={refreshing}
            onRefresh={reload}
            what="the Invite"
            before={<GetTheApp code={code} />}
            signInMessage="Sign in to see who invited you."
        >
            {(owner) => <SendRequest code={code} owner={owner} />}
        </SquashPage>
    )
}
