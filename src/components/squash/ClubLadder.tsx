import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"

import { MatchFormat, Rating, squashApi } from "./api"

// The club's own ladder, from its matches alone. Provisional ratings show,
// marked P, as a new club's ladder would otherwise stay empty for weeks.
export default function ClubLadder({ clubId, format: fixed }: { clubId: string; format?: MatchFormat }) {
    // Chosen here, unless the page around it chooses (Stats)
    const [chosen, setFormat] = useState<MatchFormat>("singles")
    const format = fixed ?? chosen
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
            {!fixed && (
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
            )}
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
