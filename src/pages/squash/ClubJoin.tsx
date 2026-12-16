import React, { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"

import { ClubLinkPreview, squashApi, useSquashAccess, useSquashLoad } from "../../components/squash/api"
import SquashNavBar from "../../components/squash/NavBar"
import RequestAccess from "../../components/squash/RequestAccess"
import { linkCode } from "../../components/squash/friends"
import PlayerAvatar from "../../components/squash/PlayerAvatar"
import SquashPage from "../../components/squash/SquashPage"

// Who's in the club and who shared the link, then joining, which happens at
// once: the manager who shared it vouched for whoever opens it.
export function JoinCard({
    code,
    preview,
    join
}: {
    code: string
    preview: ClubLinkPreview
    join: () => Promise<{ club: { id: string } }>
}) {
    const navigate = useNavigate()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const go = async () => {
        setBusy(true)
        setError(null)
        try {
            const joined = await join()
            navigate(`/squash/clubs/${joined.club.id}`)
        } catch (err) {
            setError((err as Error).message)
            setBusy(false)
        }
    }

    return (
        <section className="squash-card squash-invite-owner">
            <h3 className="squash-card-title">{preview.name}</h3>
            <p className="squash-muted">
                {[
                    `${preview.member_count} member${preview.member_count === 1 ? "" : "s"}`,
                    preview.venue,
                    preview.shared_by ? `shared by ${preview.shared_by}` : null
                ]
                    .filter(Boolean)
                    .join(" · ")}
            </p>
            {preview.description && <p>{preview.description}</p>}
            <ul className="squash-friend-list">
                {preview.members.map((member, index) => (
                    <li key={index} className="squash-friend-row">
                        <span className="squash-friend-name">
                            <PlayerAvatar
                                player={{ id: `${code}-${index}`, name: member.name, picture_url: member.picture_url }}
                                size={32}
                            />
                            <span>{member.name}</span>
                        </span>
                        {member.is_manager && <span className="squash-muted">Manager</span>}
                    </li>
                ))}
            </ul>
            {preview.is_member ? (
                <p>
                    You're in it. <Link to={`/squash/clubs/${preview.club_id}`}>Go to the club</Link>
                </p>
            ) : (
                <>
                    <p className="squash-muted">
                        Members see your name, picture and club matches. Your friendlies and stats stay as your friends
                        decide.
                    </p>
                    <button type="button" onClick={go} disabled={busy}>
                        {busy ? "Joining..." : "Join the club"}
                    </button>
                </>
            )}
            {error && <p className="error-message">{error}</p>}
        </section>
    )
}

// Someone signed in but not in the group: the link lets them into the group
// and the club together, once friends decide who's seen. Before then the API
// says no (403), and they ask an admin as usual.
function JoinAsNewcomer({ code }: { code: string }) {
    const [preview, setPreview] = useState<ClubLinkPreview | null>(null)
    const [askAdmin, setAskAdmin] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        squashApi.lookUpClubLinkToJoin(code).then(
            (found) => !cancelled && setPreview(found),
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
    if (error) {
        return <p className="error-message">{error}</p>
    }
    if (!preview) {
        return <p className="squash-muted">Loading...</p>
    }
    return (
        <JoinCard
            code={code}
            preview={preview}
            join={async () => {
                const joined = await squashApi.joinClubAsNewcomer(code)
                // Now a player, so squash pages let them in
                window.location.assign(`/squash/clubs/${joined.club.id}`)
                return joined
            }}
        />
    )
}

// A club's link, /squash/clubs/join/<code>: the club, and joining it.
export default function ClubJoin() {
    const code = linkCode(useParams().code ?? "")
    const access = useSquashAccess()
    const { state, refreshing, reload } = useSquashLoad<ClubLinkPreview>(() => squashApi.lookUpClubLink(code), [code])

    if (access.status === "denied") {
        return (
            <div className="center-container-grid">
                <SquashNavBar />
                <div className="page-container">
                    <div className="squash-page">
                        <JoinAsNewcomer code={code} />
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
            what="the Club"
            signInMessage="Sign in to join the club."
        >
            {(preview) => <JoinCard code={code} preview={preview} join={() => squashApi.joinClub(code)} />}
        </SquashPage>
    )
}
