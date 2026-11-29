import React, { useEffect, useState } from "react"

import { Match, MatchFormat, MatchInput, Player, Side, squashApi, Venue } from "./api"
import { advancedTracking, fromLocalInput, toLocalInput } from "./format"
import { useCanAccess } from "../../roles"
import "../go_heavier/LocationForm.css"
import "./Squash.css"

interface Props {
    players: Player[]
    me: Player | null
    // Set to edit a match; left out to arrange a new one.
    match?: Match
    // A new match's format before it's chosen, such as the list's filter
    defaultFormat?: MatchFormat
    onClose: () => void
    onSaved: (match: Match) => void
}

// The venue picker's choice that adds a venue rather than picking one
const NEW_VENUE = "new"

// Open-ended first, as most matches are played until people stop
const BEST_OF_OPTIONS: { value: string; label: string }[] = [
    { value: "", label: "Open-ended: play until we stop" },
    { value: "3", label: "Best of 3" },
    { value: "5", label: "Best of 5" }
]

// One slot per player a side: [side 1 slots, side 2 slots].
type Slots = [string[], string[]]

function slotsFor(format: MatchFormat, match: Match | undefined, me: Player | null): Slots {
    const size = format === "singles" ? 1 : 2
    const fill = (side: Side, fallback: string[]) => {
        const ids = match ? match.players.filter((p) => p.side === side).map((p) => p.player_id) : fallback
        return Array.from({ length: size }, (_, i) => ids[i] ?? "")
    }
    return [fill(1, me ? [me.id] : []), fill(2, [])]
}

// The choice in a player's list that adds a guest instead
const ADD_GUEST = "__add_guest__"

export default function MatchForm({ players, me, match, defaultFormat, onClose, onSaved }: Props) {
    const [format, setFormat] = useState<MatchFormat>(match?.format ?? defaultFormat ?? "singles")
    const [slots, setSlots] = useState<Slots>(slotsFor(match?.format ?? defaultFormat ?? "singles", match, me))
    const [bestOf, setBestOf] = useState(match?.best_of ? String(match.best_of) : "")
    const [pointsTo, setPointsTo] = useState(String(match?.points_to ?? 11))
    const [playedAt, setPlayedAt] = useState(toLocalInput(match ? match.played_at : new Date()))
    const [venueId, setVenueId] = useState(match?.venue_id ?? "")
    const [venues, setVenues] = useState<Venue[] | null>(null)
    const [newVenue, setNewVenue] = useState("")
    const canAddVenue = useCanAccess("POST", "/squash/venues")
    const [notes, setNotes] = useState(match?.notes ?? "")
    const [isUnranked, setIsUnranked] = useState(match?.is_unranked ?? match?.is_private ?? false)
    const [tracking, setTracking] = useState(match ? advancedTracking(match) : true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    // Guests added here, someone who hasn't signed up, and the slot one's
    // being added for
    const [guests, setGuests] = useState<Player[]>([])
    const [guestFor, setGuestFor] = useState<[number, number] | null>(null)
    const [guestName, setGuestName] = useState("")
    const [addingGuest, setAddingGuest] = useState(false)
    // Once friends decide who's seen (is_friend given), a match can only have
    // you, your friends and guests in it; anyone already in it stays
    const already = new Set(match?.players.map((p) => p.player_id) ?? [])
    const mayPlay = (p: Player) =>
        p.is_friend === null ||
        p.is_friend === undefined ||
        p.is_friend ||
        p.id === me?.id ||
        p.user_id === null ||
        already.has(p.id)
    const everyone = [...players.filter(mayPlay), ...guests.filter((g) => !players.some((p) => p.id === g.id))]

    const addGuest = async () => {
        if (!guestFor || !guestName.trim()) {
            return
        }
        setAddingGuest(true)
        setError(null)
        try {
            const guest = await squashApi.addGuest(guestName.trim())
            setGuests((current) => [...current, guest])
            setSlot(guestFor[0], guestFor[1], guest.id)
            setGuestFor(null)
            setGuestName("")
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setAddingGuest(false)
        }
    }

    // Every venue, so a match at one the group has stopped using keeps it;
    // only the active ones are offered otherwise.
    useEffect(() => {
        let cancelled = false
        squashApi.venues(true).then(
            (all) => !cancelled && setVenues(all),
            () => !cancelled && setVenues([])
        )
        return () => {
            cancelled = true
        }
    }, [])
    const venueOptions = (venues ?? []).filter((v) => v.is_active || v.id === match?.venue_id)

    // Someone already in a match can't be picked twice, so each slot only
    // offers the players not chosen in another one.
    const chosen = new Set(slots.flat().filter(Boolean))

    const changeFormat = (next: MatchFormat) => {
        setFormat(next)
        const size = next === "singles" ? 1 : 2
        setSlots(slots.map((side) => Array.from({ length: size }, (_, i) => side[i] ?? "")) as Slots)
    }

    const setSlot = (side: number, index: number, playerId: string) => {
        const next = slots.map((s) => [...s]) as Slots
        next[side][index] = playerId
        setSlots(next)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setSaving(true)
        setError(null)
        try {
            // A venue typed in is added first, so the match can be saved there
            const venue =
                venueId === NEW_VENUE
                    ? await squashApi.createVenue({
                          name: newVenue.trim(),
                          address: null,
                          notes: null,
                          is_active: true
                      })
                    : null
            if (venue) {
                setVenues([...(venues ?? []), venue])
                setVenueId(venue.id)
            }
            const body: MatchInput = {
                format,
                status: match?.status ?? "scheduled",
                played_at: fromLocalInput(playedAt),
                venue_id: venue ? venue.id : venueId || null,
                points_to: Number(pointsTo),
                best_of: bestOf === "" ? null : Number(bestOf),
                notes: notes.trim() || null,
                is_unranked: isUnranked,
                is_private: isUnranked,
                advanced_tracking: tracking,
                tracks_box: tracking,
                players: slots.flatMap((side, i) =>
                    side.map((playerId) => ({ player_id: playerId, side: (i + 1) as Side }))
                )
            }
            onSaved(match ? await squashApi.updateMatch(match.id, body) : await squashApi.createMatch(body))
        } catch (err) {
            setError((err as Error).message)
            setSaving(false)
        }
    }

    return (
        <div className="popup-overlay" onClick={onClose}>
            <div className="popup-form squash-form" onClick={(e) => e.stopPropagation()}>
                <button className="close-button" onClick={onClose} aria-label="Close">
                    ✖
                </button>
                <h2>{match ? "Edit match" : "New match"}</h2>
                <form onSubmit={handleSubmit}>
                    <div className="squash-segmented" role="radiogroup" aria-label="Format">
                        {(["singles", "doubles"] as MatchFormat[]).map((option) => (
                            <button
                                key={option}
                                type="button"
                                role="radio"
                                aria-checked={format === option}
                                className={format === option ? "active" : ""}
                                onClick={() => changeFormat(option)}
                            >
                                {option === "singles" ? "Singles" : "Doubles"}
                            </button>
                        ))}
                    </div>

                    <div className="squash-sides-picker">
                        {slots.map((side, sideIndex) => (
                            <fieldset key={sideIndex} className={`squash-side-picker squash-side-${sideIndex + 1}`}>
                                <legend>Side {sideIndex + 1}</legend>
                                {side.map((playerId, slotIndex) => (
                                    <React.Fragment key={slotIndex}>
                                        <select
                                            value={playerId}
                                            onChange={(e) => {
                                                if (e.target.value === ADD_GUEST) {
                                                    setGuestFor([sideIndex, slotIndex])
                                                    return
                                                }
                                                setSlot(sideIndex, slotIndex, e.target.value)
                                            }}
                                            required
                                            aria-label={`Side ${sideIndex + 1} player ${slotIndex + 1}`}
                                        >
                                            <option value="" disabled>
                                                Choose a player
                                            </option>
                                            {everyone
                                                .filter((p) => p.id === playerId || !chosen.has(p.id))
                                                .map((p) => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.name}
                                                        {p.id === me?.id ? " (you)" : ""}
                                                        {p.user_id === null ? " (guest)" : ""}
                                                    </option>
                                                ))}
                                            <option value={ADD_GUEST}>＋ Add a guest…</option>
                                        </select>
                                        {guestFor?.[0] === sideIndex && guestFor?.[1] === slotIndex && (
                                            <div className="squash-add-guest">
                                                <input
                                                    className="squash-input"
                                                    value={guestName}
                                                    onChange={(e) => setGuestName(e.target.value)}
                                                    placeholder="Their name"
                                                    aria-label="Guest's name"
                                                    maxLength={255}
                                                    autoFocus
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => void addGuest()}
                                                    disabled={addingGuest || !guestName.trim()}
                                                >
                                                    {addingGuest ? "Adding..." : "Add"}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="squash-secondary-button"
                                                    onClick={() => setGuestFor(null)}
                                                >
                                                    Cancel
                                                </button>
                                                <p className="squash-muted">
                                                    Someone who hasn't signed up. A match with a guest doesn't count
                                                    towards ratings or stats; invite them from their page to claim it.
                                                </p>
                                            </div>
                                        )}
                                    </React.Fragment>
                                ))}
                            </fieldset>
                        ))}
                    </div>

                    <div className="squash-form-row">
                        <label>
                            <span>Length</span>
                            <select value={bestOf} onChange={(e) => setBestOf(e.target.value)}>
                                {BEST_OF_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            <span>Games to</span>
                            <input
                                type="number"
                                min={1}
                                max={50}
                                value={pointsTo}
                                onChange={(e) => setPointsTo(e.target.value)}
                                required
                            />
                        </label>
                    </div>

                    <div className="squash-form-row">
                        <label>
                            <span>When</span>
                            <input
                                type="datetime-local"
                                value={playedAt}
                                onChange={(e) => setPlayedAt(e.target.value)}
                                required
                            />
                        </label>
                        <label>
                            <span>Where</span>
                            <select
                                value={venueId}
                                onChange={(e) => setVenueId(e.target.value)}
                                disabled={venues === null}
                            >
                                <option value="">
                                    {venues === null
                                        ? "Loading venues..."
                                        : venueOptions.length === 0 && !canAddVenue
                                        ? "No venues yet"
                                        : "Not set"}
                                </option>
                                {venueOptions.map((v) => (
                                    <option key={v.id} value={v.id}>
                                        {v.name}
                                        {v.is_active ? "" : " (no longer used)"}
                                    </option>
                                ))}
                                {canAddVenue && <option value={NEW_VENUE}>+ New venue...</option>}
                            </select>
                        </label>
                    </div>
                    {venueId === NEW_VENUE && (
                        <label>
                            <span>New venue</span>
                            <input
                                type="text"
                                value={newVenue}
                                onChange={(e) => setNewVenue(e.target.value)}
                                maxLength={255}
                                placeholder="Such as the club's name"
                                required
                                autoFocus
                            />
                        </label>
                    )}
                    {venues !== null && venueOptions.length === 0 && !canAddVenue && (
                        <p className="squash-muted">An admin adds venues on the Players page.</p>
                    )}

                    <label>
                        <span>Notes</span>
                        <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={512} />
                    </label>

                    <label className="squash-checkbox">
                        <input type="checkbox" checked={isUnranked} onChange={(e) => setIsUnranked(e.target.checked)} />
                        <span>Unranked: everyone sees it, but it doesn't count towards the ratings</span>
                    </label>

                    <label className="squash-checkbox">
                        <input type="checkbox" checked={tracking} onChange={(e) => setTracking(e.target.checked)} />
                        <span>
                            Advanced tracking: scoring shows which box to serve from, and takes lets and strokes
                        </span>
                    </label>

                    {error && <p className="error-message">{error}</p>}
                    <div className="form-actions">
                        <button type="submit" disabled={saving}>
                            {saving ? "Saving..." : match ? "Save changes" : "Create match"}
                        </button>
                        <button type="button" onClick={onClose}>
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
