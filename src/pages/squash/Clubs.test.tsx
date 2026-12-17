import React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"

import { PublicClubRow } from "./Clubs"
import { PublicClub, squashApi } from "../../components/squash/api"

const club = (changes: Partial<PublicClub> = {}): PublicClub => ({
    id: "club-1",
    name: "Harrow Tuesdays",
    description: "Courts 3 and 4",
    venue_id: "venue-1",
    venue: "Harrow Leisure Centre",
    is_public: true,
    member_count: 5,
    role: null,
    is_manager: false,
    created_at: "2026-12-16T10:00:00",
    archived_at: null,
    managers: [{ name: "Alex", picture_url: null, is_manager: true }],
    status: null,
    ...changes
})

const show = (found: PublicClub, onChanged = jest.fn().mockResolvedValue(undefined)) =>
    render(
        <MemoryRouter initialEntries={["/squash/clubs"]}>
            <Routes>
                <Route
                    path="/squash/clubs"
                    element={
                        <ul>
                            <PublicClubRow club={found} onChanged={onChanged} />
                        </ul>
                    }
                />
                <Route path="/squash/clubs/:id" element={<p>The club's page</p>} />
            </Routes>
        </MemoryRouter>
    )

afterEach(() => jest.restoreAllMocks())

describe("PublicClubRow", () => {
    it("shows what the club is and who runs it, then asks to join", async () => {
        const ask = jest
            .spyOn(squashApi, "askToJoinClub")
            .mockResolvedValue({ outcome: "requested", club: club({ status: "requested" }) })
        const onChanged = jest.fn().mockResolvedValue(undefined)
        show(club(), onChanged)

        expect(screen.getByText(/5 members · Harrow Leisure Centre · Run by Alex/)).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Ask to join" }))

        await waitFor(() => expect(onChanged).toHaveBeenCalled())
        expect(ask).toHaveBeenCalledWith("club-1")
    })

    it("opens the club for someone invited, as asking joins them", async () => {
        jest.spyOn(squashApi, "askToJoinClub").mockResolvedValue({
            outcome: "active",
            club: club({ status: "active" })
        })
        show(club())

        fireEvent.click(screen.getByRole("button", { name: "Ask to join" }))

        expect(await screen.findByText("The club's page")).toBeInTheDocument()
    })

    it("lets someone who's asked withdraw", async () => {
        const leave = jest.spyOn(squashApi, "leaveClub").mockResolvedValue(undefined)
        show(club({ status: "requested" }))

        expect(screen.getByText("Asked")).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Withdraw" }))

        await waitFor(() => expect(leave).toHaveBeenCalledWith("club-1"))
    })
})
