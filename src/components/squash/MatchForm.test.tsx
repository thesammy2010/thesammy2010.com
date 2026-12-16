import React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"

import MatchForm from "./MatchForm"
import { Club, Match, Player } from "./api"

const mockCreate = jest.fn()
const mockUpdate = jest.fn()
const mockClub = jest.fn()
jest.mock("./api", () => ({
    ...jest.requireActual("./api"),
    squashApi: {
        clubs: () =>
            Promise.resolve({
                clubs: [{ id: "club-1", name: "Harrow Tuesdays", archived_at: null, role: "member" }],
                invitations: [],
                can_start_club: true
            }),
        club: (id: string) => mockClub(id),
        venues: () => Promise.resolve([]),
        matches: () => Promise.resolve([]),
        createMatch: (body: unknown) => mockCreate(body),
        updateMatch: (id: string, body: unknown) => mockUpdate(id, body)
    }
}))
jest.mock("../../roles", () => ({ useCanAccess: () => false }))

const player = (id: string, name: string): Player => ({
    id,
    name,
    user_id: `user-${id}`,
    email: null,
    is_active: true,
    is_friend: false
})
const me = player("me", "Me")
const sam = player("sam", "Sam")
const club = {
    id: "club-1",
    name: "Harrow Tuesdays",
    venue: null,
    members: [
        { player: me, role: "member", status: "active" },
        { player: sam, role: "member", status: "active" }
    ]
} as unknown as Club

const match = {
    id: "match-1",
    format: "singles",
    status: "scheduled",
    played_at: "2026-12-16T18:00:00",
    venue_id: null,
    venue: null,
    points_to: 11,
    best_of: null,
    notes: null,
    is_unranked: false,
    players: [
        { player_id: "me", side: 1 },
        { player_id: "sam", side: 2 }
    ],
    games: [],
    club_id: "club-1",
    club: "Harrow Tuesdays"
} as unknown as Match

beforeEach(() => {
    jest.resetAllMocks()
    mockClub.mockResolvedValue(club)
    mockCreate.mockResolvedValue(match)
    mockUpdate.mockResolvedValue(match)
})

describe("MatchForm's club", () => {
    it("arranges a club match from the club's page with club-mates who aren't friends", async () => {
        render(<MatchForm players={[me]} me={me} defaultClubId="club-1" onClose={jest.fn()} onSaved={jest.fn()} />)

        const side2 = await screen.findByLabelText("Side 2 player 1")
        await waitFor(() => expect(screen.getAllByRole("option", { name: "Sam" }).length).toBeGreaterThan(0))
        fireEvent.change(side2, { target: { value: "sam" } })
        fireEvent.click(screen.getByRole("button", { name: "Create match" }))

        await waitFor(() => expect(mockCreate).toHaveBeenCalled())
        expect(mockCreate.mock.calls[0][0].club_id).toBe("club-1")
        expect(screen.queryByRole("option", { name: /Add a guest/ })).not.toBeInTheDocument()
    })

    it("leaves the club out of an edit that doesn't change it, so the API keeps it", async () => {
        render(<MatchForm players={[me, sam]} me={me} match={match} onClose={jest.fn()} onSaved={jest.fn()} />)

        await screen.findByRole("option", { name: "Harrow Tuesdays" })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
        expect("club_id" in mockUpdate.mock.calls[0][1]).toBe(false)
    })

    it("sends null to make it a friendly", async () => {
        render(<MatchForm players={[me, sam]} me={me} match={match} onClose={jest.fn()} onSaved={jest.fn()} />)

        await screen.findByRole("option", { name: "Harrow Tuesdays" })
        fireEvent.change(screen.getByLabelText("Club"), { target: { value: "" } })
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }))

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
        expect(mockUpdate.mock.calls[0][1].club_id).toBeNull()
    })
})
