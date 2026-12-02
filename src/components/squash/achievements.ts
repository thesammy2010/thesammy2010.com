import { Achievement, AchievementComparison, ComparedAchievement } from "./api"

// Each achievement's picture, by its id, as How2Squash's
// SquashAchievement.symbol has one. One this doesn't know gets a star.
const ICONS: Record<string, string> = {
    first_win: "🏆",
    played_10: "🎾",
    played_50: "🎾",
    played_100: "💯",
    games_100: "🧱",
    games_500: "🦿",
    points_100: "🔢",
    points_500: "🔢",
    points_1000: "🔢",
    points_5000: "🔢",
    streak_3: "🔥",
    streak_5: "🔥",
    streak_10: "🔥",
    revenge: "🔁",
    rubber_match: "🥉",
    bogey: "✅",
    nemesis: "🎭",
    giant_killer: "⛰️",
    bagel: "🥯",
    whitewash: "🖌️",
    deuce: "🟰",
    tie_break: "⚡",
    photo_finish: "📸",
    cardiac: "💓",
    comeback: "↩️",
    reverse_sweep: "🔄",
    escape: "🏃",
    run_8: "🌩️",
    after_let: "🔂",
    stroke: "✋",
    poor_sport: "😤",
    choke: "🫠",
    greatest_comeback: "👑",
    against_the_call: "👎",
    fair_play: "👍",
    marathon: "⏱️",
    iron_lung: "🫁",
    decider: "🏁",
    clean_sweep: "✨",
    partner_up: "👯",
    all_rounder: "🎯",
    double_trouble: "🧑‍🤝‍🧑",
    live_1: "📡",
    live_10: "📡",
    early_bird: "🌅",
    night_owl: "🦉",
    double_header: "✌️",
    weekend_warrior: "🗓️",
    consistent: "📆",
    busy_month: "📅",
    variety: "🌈",
    first_friend: "👋",
    friends_5: "💞",
    recruiter: "📨",
    show_off: "📣"
}

export function isHidden(achievement: Pick<Achievement, "secret" | "earned_at">): boolean {
    return achievement.secret === true && !achievement.earned_at
}

export function achievementIcon(achievement: Pick<Achievement, "id" | "secret" | "earned_at">): string {
    if (isHidden(achievement)) {
        return "❓"
    }
    return ICONS[achievement.id] ?? "⭐"
}

// How far along, from 0 to 1, for one reached by a count; null otherwise
export function fraction(achievement: Pick<Achievement, "progress" | "target">): number | null {
    const { progress, target } = achievement
    if (progress === null || progress === undefined || !target) {
        return null
    }
    return Math.min(1, progress / target)
}

// Earned first, newest first, then the nearest to being earned
export function ordered(achievements: Achievement[]): Achievement[] {
    const earned = achievements
        .filter((a) => a.earned_at)
        .sort((a, b) => (b.earned_at ?? "").localeCompare(a.earned_at ?? ""))
    const toGo = achievements.filter((a) => !a.earned_at).sort((a, b) => (fraction(b) ?? 0) - (fraction(a) ?? 0))
    return [...earned, ...toGo]
}

// One player's part of a compared achievement, as their own page has it
export function forPlayer(compared: ComparedAchievement, playerId: string): Achievement | null {
    const found = compared.players.find((p) => p.player_id === playerId)
    if (!found) {
        return null
    }
    return {
        id: compared.id,
        title: compared.title,
        description: compared.description,
        target: compared.target,
        secret: compared.secret,
        earned_at: found.earned_at,
        match_id: found.match_id,
        progress: found.progress
    }
}

function isEarnedBy(compared: ComparedAchievement, playerId: string): boolean {
    return compared.players.some((p) => p.player_id === playerId && p.earned_at)
}

export function earnedCount(comparison: AchievementComparison, playerId: string): number {
    return comparison.achievements.filter((a) => isEarnedBy(a, playerId)).length
}

// The players shown, most earned first
export function standings(comparison: AchievementComparison, shown: string[]) {
    return comparison.players
        .filter((p) => shown.includes(p.id))
        .map((p) => ({ ...p, earned: earnedCount(comparison, p.id) }))
        .sort((a, b) => b.earned - a.earned)
}

// Those where the players shown don't all stand the same
export function differences(comparison: AchievementComparison, shown: string[]): ComparedAchievement[] {
    return comparison.achievements.filter((a) => new Set(shown.map((id) => isEarnedBy(a, id))).size > 1)
}
