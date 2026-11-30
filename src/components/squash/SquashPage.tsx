import React from "react"

import SignInPrompt from "../SignInPrompt"
import SquashNavBar from "./NavBar"
import RequestAccess from "./RequestAccess"
import ChooseName from "./ChooseName"
import { LoadState, Player } from "./api"
import "../../pages/GoHeavier.css"
import "../go_heavier/Stats.css"
import "./Squash.css"

interface Props<T> {
    state: LoadState<T>
    refreshing: boolean
    onRefresh: () => void
    // What failed, for the error heading: "Failed to Load {what}".
    what: string
    children: (data: T, me: Player | null) => React.ReactNode
    // Shown above whatever the page is showing, signed in or not, such as
    // where to get the app on an invite
    before?: React.ReactNode
    // In place of the usual sign-in prompt's words
    signInMessage?: string
}

// The frame every squash page shares: nav bar, then a spinner, a sign-in
// prompt, a way to ask to join the group, an error with a retry, or the page.
export default function SquashPage<T>({
    state,
    refreshing,
    onRefresh,
    what,
    children,
    before,
    signInMessage
}: Props<T>) {
    return (
        <div className="center-container-grid">
            <SquashNavBar />
            <div className="page-container">
                {before && <div className="squash-page squash-before">{before}</div>}
                {state.status === "loading" && (
                    <div className="loading-spinner">
                        <div className="spinner"></div>
                    </div>
                )}

                {state.status === "signedOut" && (
                    <SignInPrompt message={signInMessage ?? "Sign in to see your squash matches."} />
                )}

                {state.status === "denied" && <RequestAccess />}

                {state.status === "error" && (
                    <div className={`error-container ${refreshing ? "retrying" : ""}`}>
                        <h2>Failed to Load {what}</h2>
                        <p className="error-message">{state.message}</p>
                        <button onClick={onRefresh} disabled={refreshing}>
                            {refreshing ? (
                                <>
                                    <span className="button-spinner"></span>
                                    Retrying...
                                </>
                            ) : (
                                "Retry"
                            )}
                        </button>
                    </div>
                )}

                {state.status === "ready" && state.me?.name_chosen === false && (
                    <div className="squash-page">
                        <ChooseName me={state.me} />
                    </div>
                )}

                {state.status === "ready" && state.me?.name_chosen !== false && (
                    <div className={`squash-page ${refreshing ? "refreshing" : ""}`}>
                        {children(state.data, state.me)}
                    </div>
                )}
            </div>
        </div>
    )
}
