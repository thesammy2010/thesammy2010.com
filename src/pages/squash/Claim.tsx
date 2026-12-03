import React, { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"

import SignInPrompt from "../../components/SignInPrompt"
import SquashNavBar from "../../components/squash/NavBar"
import { GuestInviteOwner, recheckSquashAccess, squashApi, useSquashAccess } from "../../components/squash/api"
import { GET_ANDROID_APP_URL, GET_APP_URL, clientPlatform, linkCode } from "../../components/squash/friends"
import "../../pages/GoHeavier.css"
import "../../components/squash/Squash.css"

// A guest's invite, /squash/claim/<code>: someone recorded in matches
// before they signed up, becoming that player. Open to anyone signed in,
// not only the group's players, as they aren't one yet.
export default function Claim() {
    const code = linkCode(useParams().code ?? "")
    const platform = clientPlatform()
    const access = useSquashAccess()
    const [invite, setInvite] = useState<GuestInviteOwner | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [claiming, setClaiming] = useState(false)
    const [claimed, setClaimed] = useState(false)

    const signedIn = access.status !== "loading" && access.status !== "signedOut"
    useEffect(() => {
        // Once found, it's kept: after claiming, the invite's used, and
        // rechecking access would otherwise look it up again and fail
        if (!signedIn || invite || claimed) {
            return
        }
        let cancelled = false
        squashApi.lookUpGuestInvite(code).then(
            (found) => !cancelled && setInvite(found),
            (err) => !cancelled && setError((err as Error).message)
        )
        return () => {
            cancelled = true
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [code, signedIn])

    const claim = async () => {
        setClaiming(true)
        setError(null)
        try {
            await squashApi.claimGuest(code)
            setClaimed(true)
            recheckSquashAccess()
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setClaiming(false)
        }
    }

    return (
        <div className="center-container-grid">
            <SquashNavBar />
            <div className="page-container">
                <div className="squash-page">
                    <section className="squash-card squash-get-app">
                        <img className="squash-get-app-icon" src="/icons/how2squash-180.png" alt="" />
                        <div>
                            <h3 className="squash-card-title">You've been invited to How2Squash</h3>
                            <p className="squash-muted">
                                Score squash matches live from your phone or watch. Get the app, or carry on here.
                            </p>
                        </div>
                        <div className="squash-get-app-actions">
                            {platform !== "android" && (
                                <a className="squash-button-link" href={GET_APP_URL} target="_blank" rel="noreferrer">
                                    Get the app on the App Store
                                </a>
                            )}
                            {platform !== "ios" && (
                                <a
                                    className="squash-button-link"
                                    href={GET_ANDROID_APP_URL}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    Get the app on Android
                                </a>
                            )}
                        </div>
                    </section>
                    {access.status === "signedOut" && <SignInPrompt message="Sign in to claim your matches." />}
                    {(signedIn || claimed) && (
                        <section className="squash-card squash-invite-owner">
                            {claimed ? (
                                <>
                                    <h3 className="squash-card-title">You're in</h3>
                                    <p>
                                        Your matches as {invite?.guest_name} are yours now
                                        {invite?.inviter_name ? `, and you're friends with ${invite.inviter_name}` : ""}
                                        .
                                    </p>
                                    <Link to="/squash">Go to How2Squash</Link>
                                </>
                            ) : invite ? (
                                <>
                                    <h3 className="squash-card-title">Are you {invite.guest_name}?</h3>
                                    <p className="squash-muted">
                                        {invite.inviter_name ?? "Someone"} recorded matches with you as{" "}
                                        {invite.guest_name}. Claim them to join the group with them, as unranked
                                        matches, and be friends with {invite.inviter_name ?? "them"}.
                                    </p>
                                    <button type="button" onClick={claim} disabled={claiming}>
                                        {claiming ? "Claiming..." : `Yes, I'm ${invite.guest_name}`}
                                    </button>
                                </>
                            ) : (
                                !error && <p className="squash-muted">Loading...</p>
                            )}
                            {error && !claimed && <p className="error-message">{error}</p>}
                        </section>
                    )}
                </div>
            </div>
        </div>
    )
}
