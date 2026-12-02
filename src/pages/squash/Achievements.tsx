import React, { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"

import { AchievementComparison, Player, squashApi, useSquashLoad } from "../../components/squash/api"
import { AchievementBadge, badgeColour } from "../../components/squash/AchievementsCard"
import { differences, forPlayer, standings } from "../../components/squash/achievements"
import SquashPage from "../../components/squash/SquashPage"

interface CompareData {
    comparison: AchievementComparison
    players: Player[]
}

/**
 * Achievements side by side: `?players=` a comma-separated list (you and a
 * friend, from their page), or none for you and all your friends. Who's
 * earned most, then every achievement with each player's badge, or only
 * those where they differ.
 */
export default function CompareAchievements() {
    const [searchParams] = useSearchParams()
    const ids = searchParams.get("players")
    const [onlyDifferences, setOnlyDifferences] = useState(false)
    // Players left out, for narrowing a group down
    const [hidden, setHidden] = useState<string[]>([])

    const { state, refreshing, reload } = useSquashLoad<CompareData>(async () => {
        const [comparison, players] = await Promise.all([
            squashApi.compareAchievements(ids ? ids.split(",") : undefined),
            squashApi.players(true)
        ])
        return { comparison, players }
    }, [ids])

    return (
        <SquashPage state={state} refreshing={refreshing} onRefresh={reload} what="Achievements">
            {({ comparison, players }, me) => {
                const shownIds = comparison.players.map((p) => p.id).filter((id) => !hidden.includes(id))
                const shown = comparison.players.filter((p) => shownIds.includes(p.id))
                const name = (p: { id: string; name: string }) => (p.id === me?.id ? "You" : p.name)
                const rows = onlyDifferences ? differences(comparison, shownIds) : comparison.achievements
                const player = (id: string) => players.find((p) => p.id === id)

                return (
                    <>
                        <div className="squash-header">
                            <Link className="squash-link" to={me ? `/squash/players/${me.id}` : "/squash"}>
                                ← Your page
                            </Link>
                        </div>
                        <h2 className="squash-title">
                            {ids
                                ? `You and ${comparison.players
                                      .filter((p) => p.id !== me?.id)
                                      .map((p) => p.name)
                                      .join(", ")}`
                                : "You and your friends"}
                        </h2>

                        <div className="squash-card">
                            <h4 className="squash-card-title">Most earned</h4>
                            <ol className="squash-standings">
                                {standings(comparison, shownIds).map((p) => (
                                    <li key={p.id}>
                                        <span>{name(p)}</span>
                                        <span className="squash-muted">
                                            {p.earned} of {comparison.achievements.length}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                            {comparison.players.length > 2 && (
                                <fieldset className="squash-compare-who">
                                    <legend className="squash-muted">Who to compare</legend>
                                    {comparison.players.map((p) => (
                                        <label key={p.id}>
                                            <input
                                                type="checkbox"
                                                checked={!hidden.includes(p.id)}
                                                // At least one stays shown
                                                disabled={!hidden.includes(p.id) && shownIds.length === 1}
                                                onChange={(event) =>
                                                    setHidden(
                                                        event.target.checked
                                                            ? hidden.filter((id) => id !== p.id)
                                                            : [...hidden, p.id]
                                                    )
                                                }
                                            />{" "}
                                            {name(p)}
                                        </label>
                                    ))}
                                </fieldset>
                            )}
                        </div>

                        <p className="squash-centre">
                            <span className="squash-segmented" role="radiogroup" aria-label="Show">
                                {[
                                    { value: false, label: "Everything" },
                                    { value: true, label: "Differences" }
                                ].map(({ value, label }) => (
                                    <button
                                        key={label}
                                        type="button"
                                        role="radio"
                                        aria-checked={onlyDifferences === value}
                                        className={onlyDifferences === value ? "active" : ""}
                                        onClick={() => setOnlyDifferences(value)}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </span>
                        </p>

                        <div className="squash-card squash-table-scroll">
                            {rows.length === 0 ? (
                                <p className="squash-muted squash-centre">
                                    You all stand the same on every achievement.
                                </p>
                            ) : (
                                <table className="squash-table squash-compare-table">
                                    <thead>
                                        <tr>
                                            <th>Achievement</th>
                                            {shown.map((p) => (
                                                <th key={p.id}>{name(p)}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((compared) => (
                                            <tr key={compared.id}>
                                                <th scope="row">
                                                    <strong>{compared.title}</strong>
                                                    <div className="squash-muted">{compared.description}</div>
                                                </th>
                                                {shown.map((p) => {
                                                    const achievement = forPlayer(compared, p.id)
                                                    if (!achievement) {
                                                        return <td key={p.id} />
                                                    }
                                                    const along =
                                                        !achievement.earned_at &&
                                                        achievement.progress !== null &&
                                                        achievement.progress !== undefined &&
                                                        achievement.target
                                                            ? `${achievement.progress} of ${achievement.target}`
                                                            : null
                                                    return (
                                                        <td
                                                            key={p.id}
                                                            style={badgeColour(player(p.id))}
                                                            aria-label={`${name(p)}: ${
                                                                achievement.earned_at ? "earned" : along ?? "not yet"
                                                            }`}
                                                        >
                                                            <AchievementBadge achievement={achievement} size={32} />
                                                            {along && <div className="squash-muted">{along}</div>}
                                                        </td>
                                                    )
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </>
                )
            }}
        </SquashPage>
    )
}
