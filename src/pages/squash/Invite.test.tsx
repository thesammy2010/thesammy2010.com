import React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

import { GetTheApp, SendRequest } from "./Invite"
import { InviteOwner } from "../../components/squash/api"

const mockSend = jest.fn()
jest.mock("../../components/squash/api", () => ({
    ...jest.requireActual("../../components/squash/api"),
    squashApi: { sendFriendRequest: (code: string) => mockSend(code) }
}))

const owner = (changes: Partial<InviteOwner> = {}): InviteOwner => ({
    name: "Alex",
    picture_url: null,
    is_you: false,
    is_friend: false,
    request_pending: false,
    ...changes
})

const show = (found: InviteOwner) =>
    render(
        <MemoryRouter>
            <SendRequest code="abc" owner={found} />
        </MemoryRouter>
    )

beforeEach(() => jest.resetAllMocks())

describe("SendRequest", () => {
    it("sends a request through the invite", async () => {
        mockSend.mockResolvedValue({ outcome: "requested", player: {} })
        show(owner())

        fireEvent.click(screen.getByRole("button", { name: "Send friend request" }))

        expect(await screen.findByText(/Request sent/)).toBeInTheDocument()
        expect(mockSend).toHaveBeenCalledWith("abc")
    })

    it("says when it made them friends at once", async () => {
        mockSend.mockResolvedValue({ outcome: "friends", player: {} })
        show(owner())

        fireEvent.click(screen.getByRole("button", { name: "Send friend request" }))

        expect(await screen.findByText(/you're friends now/)).toBeInTheDocument()
    })

    it("shows a failure beside the button", async () => {
        mockSend.mockRejectedValue(new Error("That invite has expired"))
        show(owner())

        fireEvent.click(screen.getByRole("button", { name: "Send friend request" }))

        expect(await screen.findByText("That invite has expired")).toBeInTheDocument()
    })

    it("offers nothing to send for your own invite, a friend's or one pending", () => {
        const { unmount } = show(owner({ is_you: true }))
        expect(screen.getByText(/your own invite link/)).toBeInTheDocument()
        unmount()

        const friend = show(owner({ is_friend: true }))
        expect(screen.getByText("You're already friends.")).toBeInTheDocument()
        friend.unmount()

        show(owner({ request_pending: true }))
        expect(screen.getByText(/already a request between you/)).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Send friend request" })).not.toBeInTheDocument()
    })
})

describe("GetTheApp", () => {
    it("opens the invite in the app, or gets the app", () => {
        render(<GetTheApp code="a/b c" />)

        expect(screen.getByRole("link", { name: "Open in How2Squash" })).toHaveAttribute(
            "href",
            "how2squash://invite/a%2Fb%20c"
        )
        expect(screen.getByRole("link", { name: "Get the app on TestFlight" })).toBeInTheDocument()
    })
})
