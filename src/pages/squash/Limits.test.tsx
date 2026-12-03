import React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

import Limits from "./Limits"
import { LimitKind, LimitsOverview, LimitUsage, PlayerLimits, PlayerLimitsInput } from "../../components/squash/api"

const mockApi = { limits: jest.fn(), setPlayerLimits: jest.fn() }
jest.mock("../../components/squash/api", () => {
    const { useEffect, useState } = jest.requireActual("react")
    return {
        squashApi: {
            limits: () => mockApi.limits(),
            setPlayerLimits: (id: string, body: PlayerLimitsInput) => mockApi.setPlayerLimits(id, body)
        },
        // Loads straight away, as for a member of the group
        useSquashLoad: (load: () => Promise<unknown>) => {
            const [state, setState] = useState({ status: "loading" })
            useEffect(() => {
                load().then((data) => setState({ status: "ready", data, me: null }))
            }, [])
            return { state, refreshing: false, reload: () => undefined }
        }
    }
})
jest.mock("../../components/squash/SquashPage", () => ({
    __esModule: true,
    default: ({ state, children }: { state: { status: string; data?: unknown }; children: (d: unknown) => unknown }) =>
        state.status === "ready" ? children(state.data) : null
}))
jest.mock("../../roles", () => ({ useCanAccess: () => true }))

const usual = (kind: LimitKind, limit: number, used = 0, own: number | null = null): LimitUsage => ({
    kind,
    own,
    limit: own ?? limit,
    used
})

const sam: PlayerLimits = {
    player_id: "p1",
    name: "Sam",
    limits: [
        usual("games", 50, 12),
        usual("guests", 20, 20),
        usual("matches", 30),
        usual("comments", 100),
        usual("friend_requests", 20)
    ]
}

const overview = (players: PlayerLimits[]): LimitsOverview => ({
    joins: { used: 3, limit: 100, open: true },
    players
})

function renderPage() {
    return render(
        <MemoryRouter>
            <Limits />
        </MemoryRouter>
    )
}

beforeEach(() => jest.resetAllMocks())

describe("Limits", () => {
    it("shows how many have joined, and what each player has used", async () => {
        mockApi.limits.mockResolvedValue(overview([sam]))
        renderPage()

        expect(await screen.findByText("Sam")).toBeInTheDocument()
        expect(screen.getByText("Newcomers join at once")).toBeInTheDocument()
        expect(screen.getByText("of 50")).toBeInTheDocument()
        expect(screen.getAllByText("of 20")[0].closest(".squash-limit-usage")).toHaveClass("full")
        expect(screen.getByRole("columnheader", { name: "Friend requests" })).toBeInTheDocument()
    })

    it("says when joining's paused", async () => {
        mockApi.limits.mockResolvedValue({ joins: { used: 100, limit: 100, open: false }, players: [sam] })
        renderPage()

        expect(await screen.findByText(/^Paused/)).toBeInTheDocument()
    })

    it("raises one player's limit, leaving the rest blank for the usual", async () => {
        mockApi.limits.mockResolvedValue(overview([sam]))
        mockApi.setPlayerLimits.mockResolvedValue({
            ...sam,
            limits: sam.limits.map((u) => (u.kind === "guests" ? usual("guests", 20, 20, 40) : u))
        })
        renderPage()

        fireEvent.click(await screen.findByRole("button", { name: "Change Sam's limits" }))
        fireEvent.change(screen.getByLabelText("Guests a day"), { target: { value: "40" } })
        fireEvent.click(screen.getByRole("button", { name: "Save" }))

        expect(await screen.findByText("custom")).toBeInTheDocument()
        expect(screen.getByText("of 40")).toBeInTheDocument()
        expect(mockApi.setPlayerLimits).toHaveBeenCalledWith("p1", {
            games: null,
            guests: 40,
            matches: null,
            comments: null,
            friend_requests: null
        })
    })

    it("puts custom limits back to the usual", async () => {
        const raised = { ...sam, limits: [usual("games", 50, 12, 200), ...sam.limits.slice(1)] }
        mockApi.limits.mockResolvedValue(overview([raised]))
        mockApi.setPlayerLimits.mockResolvedValue(sam)
        renderPage()

        fireEvent.click(await screen.findByRole("button", { name: "Change Sam's limits" }))
        fireEvent.click(screen.getByRole("button", { name: "Back to usual" }))

        expect(await screen.findByText("of 50")).toBeInTheDocument()
        expect(mockApi.setPlayerLimits).toHaveBeenCalledWith("p1", {})
    })

    it("won't save a limit that isn't a whole number", async () => {
        mockApi.limits.mockResolvedValue(overview([sam]))
        renderPage()

        fireEvent.click(await screen.findByRole("button", { name: "Change Sam's limits" }))
        fireEvent.change(screen.getByLabelText("Games a day"), { target: { value: "2.5" } })
        fireEvent.click(screen.getByRole("button", { name: "Save" }))

        expect(await screen.findByText(/whole number/)).toBeInTheDocument()
        expect(mockApi.setPlayerLimits).not.toHaveBeenCalled()
    })
})
