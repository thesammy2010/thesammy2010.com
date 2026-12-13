// The website's copy of the rules against the API's own (the API's ADR 0019):
// the scenarios in __fixtures__/squash_scoring.json are what the API does,
// written by its tests and copied here by its scripts/sync_scoring_scenarios.sh.
// A failure here means the website differs from the API.
import type { Box, Match, Rally, Side } from "./api"
import { gameWinner, scoreProblem } from "./format"
import { serviceBox } from "./serve"
import scenarios from "./__fixtures__/squash_scoring.json"

interface State {
    games: number[][]
    serving_side: Side | null
    serving_box: Box | null
    status: string
}

function matchAt(
    state: State,
    scenario: { points_to: number; best_of: number | null; first_serving_side: number },
    rallies: Rally[]
): Match {
    return {
        id: "m",
        format: "singles",
        status: state.status,
        played_at: null,
        venue: null,
        venue_id: null,
        points_to: scenario.points_to,
        best_of: scenario.best_of,
        notes: null,
        is_unranked: false,
        hidden: false,
        players: [
            { player_id: "a", side: 1 },
            { player_id: "b", side: 2 }
        ],
        games: state.games.map(([side1, side2], i) => ({
            number: i + 1,
            side1_points: side1,
            side2_points: side2,
            winning_side: gameWinner(side1, side2, scenario.points_to),
            rallies: rallies.filter((r) => r.game === i + 1).length
        })),
        side1_games: 0,
        side2_games: 0,
        winning_side: null,
        // The API decides who serves; the website only works out the box
        serving_side: state.serving_side,
        first_serving_side: scenario.first_serving_side as Side,
        version: 1,
        created_by_id: "u",
        created_at: ""
    } as Match
}

describe("the shared scoring scenarios", () => {
    it.each(scenarios.games.map((g) => [`${g.score[0]}-${g.score[1]} to ${g.points_to}`, g] as const))(
        "%s has the API's winner",
        (_, game) => {
            expect(gameWinner(game.score[0], game.score[1], game.points_to)).toBe(game.winner)
            expect(scoreProblem(game.score[0], game.score[1], game.points_to) === null).toBe(game.possible)
        }
    )

    it.each(scenarios.rallies.map((s) => [s.name, s] as const))("%s: the box is the API's", (_, scenario) => {
        const preferred = (scenario as { preferred_boxes?: Record<string, Box> }).preferred_boxes ?? {}
        const startBox = (side: Side): Box => preferred[String(side)] ?? "right"
        const rallies: Rally[] = []
        const switched = new Set<string>()

        const check = (state: State, label: string) => {
            if (state.status === "completed") return
            const match = matchAt(state, scenario, rallies)
            expect([label, serviceBox(match, rallies, null, switched, startBox)?.box ?? null]).toEqual([
                label,
                state.serving_box
            ])
        }

        check(scenario.start as State, "at the start")
        let before = scenario.start as State
        scenario.steps.forEach((step, i) => {
            const after = step.after as State
            if ("won_by" in step && step.won_by) {
                const game = currentGameNumber(before, scenario.points_to)
                rallies.push({
                    game,
                    number: rallies.filter((r) => r.game === game).length + 1,
                    won_by_side: step.won_by as Side,
                    decision: null,
                    appealed_by_side: null,
                    server_id: null,
                    side1_points: after.games[game - 1][0],
                    side2_points: after.games[game - 1][1]
                })
            } else {
                const hand = serviceBox(matchAt(before, scenario, rallies), rallies, null, switched, startBox)?.hand
                if (hand) switched.add(hand)
            }
            check(after, `step ${i + 1}`)
            before = after
        })
    })
})

// The game the next point goes to: the last while nobody's won it, else the next
function currentGameNumber(state: State, pointsTo: number): number {
    const last = state.games[state.games.length - 1]
    return last && gameWinner(last[0], last[1], pointsTo) === null ? state.games.length : state.games.length + 1
}
