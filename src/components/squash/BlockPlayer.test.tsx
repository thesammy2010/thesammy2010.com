import React from "react"
import { fireEvent, render, screen } from "@testing-library/react"

import BlockPlayer from "./BlockPlayer"
import { Player } from "./api"

const mockApi = { blocks: jest.fn(), block: jest.fn(), unblock: jest.fn() }
jest.mock("./api", () => ({
    squashApi: {
        blocks: () => mockApi.blocks(),
        block: (id: string) => mockApi.block(id),
        unblock: (id: string) => mockApi.unblock(id)
    }
}))

const sam: Player = { id: "p2", name: "Sam", user_id: "u2", email: null, is_active: true }

beforeEach(() => jest.resetAllMocks())

describe("BlockPlayer", () => {
    it("asks before blocking, then offers to unblock", async () => {
        mockApi.blocks.mockResolvedValue([])
        mockApi.block.mockResolvedValue(undefined)
        render(<BlockPlayer player={sam} />)

        fireEvent.click(await screen.findByRole("button", { name: "Block" }))
        expect(screen.getByText(/any friendship between you ends/)).toBeInTheDocument()
        expect(mockApi.block).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole("button", { name: "Block Sam" }))

        expect(await screen.findByRole("button", { name: "Unblock" })).toBeInTheDocument()
        expect(mockApi.block).toHaveBeenCalledWith("p2")
    })

    it("unblocks someone already blocked without asking", async () => {
        mockApi.blocks.mockResolvedValue(["p2"])
        mockApi.unblock.mockResolvedValue(undefined)
        render(<BlockPlayer player={sam} />)

        fireEvent.click(await screen.findByRole("button", { name: "Unblock" }))

        expect(await screen.findByRole("button", { name: "Block" })).toBeInTheDocument()
        expect(mockApi.unblock).toHaveBeenCalledWith("p2")
    })
})
