import React, { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"

import {
    FriendRequestOutcome,
    InviteOwner,
    squashApi,
    useSquashAccess,
    useSquashLoad
} from "../../components/squash/api"
import SquashNavBar from "../../components/squash/NavBar"
import RequestAccess from "../../components/squash/RequestAccess"
import { GET_ANDROID_APP_URL, GET_APP_URL, clientPlatform, linkCode } from "../../components/squash/friends"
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
    const platform = clientPlatform()
    const mobile = platform !== "desktop"
    return (
        <section className="squash-card squash-get-app">
            <img className="squash-get-app-icon" src="/icons/how2squash-180.png" alt="" />
            <div>
                <h3 className="squash-card-title">You've been invited to How2Squash</h3>
                <p className="squash-muted">
                    Score squash matches live from your phone or watch.{" "}
                    {mobile
                        ? "Open this invite in the app if you have it, get the app, or carry on here."
                        : "Get the app, or carry on here."}
                </p>
            </div>
            <div className="squash-get-app-actions">
                {mobile && (
                    <a className="squash-button-link" href={`how2squash://invite/${encodeURIComponent(code)}`}>
                        Open in How2Squash
                    </a>
                )}
                {platform !== "android" && (
                    <a className="squash-button-link" href={GET_APP_URL} target="_blank" rel="noreferrer">
                        Get the app on the App Store
                    </a>
                )}
                {platform !== "ios" && (
                    <a className="squash-button-link" href={GET_ANDROID_APP_URL} target="_blank" rel="noreferrer">
                        Get the app on Android
                    </a>
                )}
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

// Someone signed in but not in the group: once friends decide who's seen,
// asking the invite's owner to be friends also asks to join, and their
// accepting lets them in. Before then, the API says no (403), and they ask
// an admin as usual.
function JoinThrough({ code }: { code: string }) {
    const [owner, setOwner] = useState<InviteOwner | null>(null)
    const [askAdmin, setAskAdmin] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [busy, setBusy] = useState(false)
    const [sent, setSent] = useState(false)

    useEffect(() => {
        let cancelled = false
        squashApi.lookUpInviteToJoin(code).then(
            (found) => !cancelled && setOwner(found),
            (err) => {
                if (cancelled) {
                    return
                }
                if ((err as { status?: number }).status === 403) {
                    setAskAdmin(true)
                } else {
                    setError((err as Error).message)
                }
            }
        )
        return () => {
            cancelled = true
        }
    }, [code])

    if (askAdmin) {
        return <RequestAccess />
    }
    const join = async () => {
        setBusy(true)
        setError(null)
        try {
            await squashApi.joinThrough(code)
            setSent(true)
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(false)
        }
    }
    return (
        <section className="squash-card squash-invite-owner">
            {owner && (
                <>
                    <PlayerAvatar player={{ id: code, name: owner.name, picture_url: owner.picture_url }} size={72} />
                    <h3 className="squash-card-title">{owner.name}</h3>
                    {sent || owner.request_pending ? (
                        <p>Request sent. You'll be let into the group once {owner.name} accepts.</p>
                    ) : (
                        <>
                            <p className="squash-muted">
                                invited you to How2Squash. Ask to be friends, and you're in once they accept.
                            </p>
                            <button type="button" onClick={join} disabled={busy}>
                                {busy ? "Sending..." : "Ask to join and be friends"}
                            </button>
                        </>
                    )}
                </>
            )}
            {!owner && !error && <p className="squash-muted">Loading...</p>}
            {error && <p className="error-message">{error}</p>}
        </section>
    )
}

// An invite link, /squash/invite/<code>: whose it is, and asking them to be
// friends. The app opens these itself when it's installed.
export default function Invite() {
    const code = linkCode(useParams().code ?? "")
    const access = useSquashAccess()
    const { state, refreshing, reload } = useSquashLoad<InviteOwner>(() => squashApi.lookUpInvite(code), [code])

    if (access.status === "denied") {
        return (
            <div className="center-container-grid">
                <SquashNavBar />
                <div className="page-container">
                    <div className="squash-page">
                        <GetTheApp code={code} />
                        <JoinThrough code={code} />
                    </div>
                </div>
            </div>
        )
    }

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
