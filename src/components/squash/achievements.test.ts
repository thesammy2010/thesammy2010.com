import { achievementIcon, differences, earnedCount, forPlayer, fraction, ordered, standings } from "./achievements"
import { Achievement, AchievementComparison } from "./api"

const comparison: AchievementComparison = {
    players: [
        { id: "me", name: "Alex" },
        { id: "sam", name: "Sam" }
    ],
    achievements: [
        {
            id: "first_win",
            title: "First win",
            description: "Win a match",
            players: [
                { player_id: "me", earned_at: "2026-11-16T18:30:00", match_id: "m1" },
                { player_id: "sam", earned_at: null }
            ]
        },
        {
            id: "played_10",
            title: "Regular",
            description: "Play 10 matches",
            target: 10,
            players: [
                { player_id: "me", progress: 3 },
                { player_id: "sam", progress: 7 }
            ]
        },
        {
            id: "bagel",
            title: "Bagel",
            description: "Win a game to nil",
            players: [
                { player_id: "me", earned_at: "2026-11-17T18:30:00" },
                { player_id: "sam", earned_at: "2026-11-18T18:30:00" }
            ]
        }
    ]
}

describe("achievementIcon", () => {
    it("is a question mark for a secret not yet earned", () => {
        expect(achievementIcon({ id: "whitewash", secret: true })).toBe("❓")
        expect(achievementIcon({ id: "whitewash", secret: true, earned_at: "2026-11-16T18:30:00" })).toBe("🖌️")
    })

    it("is a star for one this doesn't know", () => {
        expect(achievementIcon({ id: "something_new" })).toBe("⭐")
    })
})

describe("ordered", () => {
    it("puts the newest earned first, then the nearest to being earned", () => {
        const all: Achievement[] = [
            { id: "a", title: "", description: "", progress: 1, target: 10 },
            { id: "b", title: "", description: "", earned_at: "2026-11-01T00:00:00" },
            { id: "c", title: "", description: "", progress: 9, target: 10 },
            { id: "d", title: "", description: "", earned_at: "2026-11-02T00:00:00" }
        ]
        expect(ordered(all).map((a) => a.id)).toEqual(["d", "b", "c", "a"])
        expect(fraction(all[2])).toBe(0.9)
    })
})

describe("comparing", () => {
    it("counts what each has earned and ranks them", () => {
        expect(earnedCount(comparison, "me")).toBe(2)
        expect(standings(comparison, ["me", "sam"]).map((p) => p.name)).toEqual(["Alex", "Sam"])
    })

    it("finds where the players shown differ", () => {
        expect(differences(comparison, ["me", "sam"]).map((a) => a.id)).toEqual(["first_win"])
        // With one shown, nothing differs
        expect(differences(comparison, ["sam"])).toEqual([])
    })

    it("gives one player's part as their own page would", () => {
        expect(forPlayer(comparison.achievements[1], "sam")).toMatchObject({ progress: 7, target: 10 })
        expect(forPlayer(comparison.achievements[1], "nobody")).toBeNull()
    })
})
