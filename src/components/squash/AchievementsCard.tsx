import React, { CSSProperties, useState } from "react"
import { Link } from "react-router-dom"

import { Achievement, Player, squashApi, useSquashLoad } from "./api"
import { achievementIcon, fraction, isHidden, ordered } from "./achievements"
import { formatWhen } from "./format"

// A player's own colour for their earned badges, else the site's blue
export function badgeColour(player: Pick<Player, "primary_colour"> | undefined): CSSProperties {
    const colour = player?.primary_colour ?? "blue"
    return { "--squash-badge": `var(--squash-colour-${colour})` } as CSSProperties
}

/**
 * An achievement's picture in a circle: in the player's colour once earned,
 * else grey with a ring of how far along it is.
 */
export function AchievementBadge({ achievement, size = 48 }: { achievement: Achievement; size?: number }) {
    const along = achievement.earned_at ? null : fraction(achievement)
    return (
        <span
            className={`squash-badge ${achievement.earned_at ? "squash-badge-earned" : ""}`}
            style={
                {
                    width: size,
                    height: size,
                    fontSize: size * 0.45,
                    "--squash-badge-along": `${Math.round((along ?? 0) * 360)}deg`
                } as CSSProperties
            }
            aria-hidden="true"
        >
            <span className="squash-badge-icon">{achievementIcon(achievement)}</span>
        </span>
    )
}

function detail(achievement: Achievement): string {
    if (achievement.earned_at) {
        return `Earned ${formatWhen(achievement.earned_at)}`
    }
    if (achievement.progress !== null && achievement.progress !== undefined && achievement.target) {
        return `${achievement.progress} of ${achievement.target}`
    }
    return isHidden(achievement) ? "" : "Not yet"
}

/**
 * On a player's page: their badges, earned first, how many they've earned,
 * every one with what earns it a click away, and comparing them with you,
 * or you with all your friends on your own page. Nothing from an API from
 * before achievements.
 */
export function AchievementsCard({ player, me }: { player: Player; me: Player | null }) {
    const [open, setOpen] = useState(false)
    const { state } = useSquashLoad(() => squashApi.achievements(player.id), [player.id])
    if (state.status !== "ready" || !state.data) {
        return null
    }
    const all = ordered(state.data)
    const earned = all.filter((a) => a.earned_at).length
    const isMe = me?.id === player.id
    const compareTo = isMe
        ? "/squash/achievements/compare"
        : me
        ? `/squash/achievements/compare?players=${me.id},${player.id}`
        : null

    return (
        <div className="squash-card" style={badgeColour(player)}>
            <div className="squash-header">
                <h4 className="squash-card-title squash-card-title-inline">
                    Achievements · {earned} of {all.length}
                </h4>
                {compareTo && (
                    <Link className="squash-link" to={compareTo}>
                        {isMe ? "Compare with friends" : "Compare with you"}
                    </Link>
                )}
            </div>
            <div className="squash-badges">
                {all.map((achievement) => (
                    <span
                        key={achievement.id}
                        title={`${achievement.title}: ${achievement.description}${
                            detail(achievement) ? ` (${detail(achievement)})` : ""
                        }`}
                    >
                        <AchievementBadge achievement={achievement} />
                    </span>
                ))}
            </div>
            <p className="squash-centre">
                <button type="button" className="squash-secondary-button" onClick={() => setOpen(!open)}>
                    {open ? "Hide what earns each" : "What earns each"}
                </button>
            </p>
            {open && (
                <ul className="squash-achievement-list">
                    {all.map((achievement) => (
                        <li key={achievement.id}>
                            <AchievementBadge achievement={achievement} size={36} />
                            <div>
                                <strong>{achievement.title}</strong>
                                <div className="squash-muted">{achievement.description}</div>
                                <div className="squash-muted">
                                    {achievement.match_id ? (
                                        <Link className="squash-link" to={`/squash/matches/${achievement.match_id}`}>
                                            {detail(achievement)}
                                        </Link>
                                    ) : (
                                        detail(achievement)
                                    )}
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}

export default AchievementsCard
