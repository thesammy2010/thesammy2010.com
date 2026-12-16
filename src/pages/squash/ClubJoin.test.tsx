import React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"

import { JoinCard } from "./ClubJoin"
import { ClubLinkPreview } from "../../components/squash/api"

const preview = (changes: Partial<ClubLinkPreview> = {}): ClubLinkPreview => ({
    club_id: "club-1",
    name: "Harrow Tuesdays",
    description: "Courts 3 and 4",
    venue: "Harrow Leisure Centre",
    member_count: 2,
    members: [
        { name: "Alex", picture_url: null, is_manager: true },
        { name: "Sam", picture_url: null, is_manager: false }
    ],
    shared_by: "Alex",
    is_member: false,
    ...changes
})

const show = (found: ClubLinkPreview, join = jest.fn()) =>
    render(
        <MemoryRouter initialEntries={["/squash/clubs/join/abc"]}>
            <Routes>
                <Route path="/squash/clubs/join/:code" element={<JoinCard code="abc" preview={found} join={join} />} />
                <Route path="/squash/clubs/:id" element={<p>The club's page</p>} />
            </Routes>
        </MemoryRouter>
    )

describe("JoinCard", () => {
    it("shows who's in it and who shared it, then joins and opens the club", async () => {
        const join = jest.fn().mockResolvedValue({ outcome: "joined", club: { id: "club-1" } })
        show(preview(), join)

        expect(screen.getByText(/shared by Alex/)).toBeInTheDocument()
        expect(screen.getByText("Manager")).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Join the club" }))

        expect(await screen.findByText("The club's page")).toBeInTheDocument()
        expect(join).toHaveBeenCalled()
    })

    it("shows a failure, such as a link that's expired", async () => {
        show(preview(), jest.fn().mockRejectedValue(new Error("That link has expired. Ask the club for a new one")))

        fireEvent.click(screen.getByRole("button", { name: "Join the club" }))

        expect(await screen.findByText(/That link has expired/)).toBeInTheDocument()
    })

    it("offers no join to someone already in it", () => {
        show(preview({ is_member: true }))

        expect(screen.getByText("Go to the club")).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Join the club" })).not.toBeInTheDocument()
    })
})
