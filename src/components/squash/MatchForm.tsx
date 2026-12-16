import React, { useEffect, useState } from "react"

import { Club, ClubSummary, Match, MatchFormat, MatchInput, Player, Side, squashApi, Venue } from "./api"
import { advancedTracking, fromLocalInput, toLocalInput } from "./format"
import { useCanAccess } from "../../roles"
import { nearestVenue, recentVenueIds, venueChoices, venueDetail, venueNamed } from "./venuePicking"
import "../go_heavier/LocationForm.css"
import "./Squash.css"

interface Props {
    players: Player[]
    me: Player | null
    // Set to edit a match; left out to arrange a new one.
    match?: Match
    // A new match's format before it's chosen, such as the list's filter
    defaultFormat?: MatchFormat
    // A new match's club before it's chosen, such as from the club's page
    defaultClubId?: string
    onClose: () => void
    onSaved: (match: Match) => void
}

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

export default function MatchForm({ players, me, match, defaultFormat, defaultClubId, onClose, onSaved }: Props) {
    const [format, setFormat] = useState<MatchFormat>(match?.format ?? defaultFormat ?? "singles")
    const [slots, setSlots] = useState<Slots>(slotsFor(match?.format ?? defaultFormat ?? "singles", match, me))
    const [bestOf, setBestOf] = useState(match?.best_of ? String(match.best_of) : "")
    const [pointsTo, setPointsTo] = useState(String(match?.points_to ?? 11))
    const [playedAt, setPlayedAt] = useState(toLocalInput(match ? match.played_at : new Date()))
    // The venue's name as typed or picked from the suggestions, as there
    // are too many (all of London's) for a dropdown
    const [venueText, setVenueText] = useState("")
    const [venues, setVenues] = useState<Venue[] | null>(null)
    // Where you've played, the most recent first, offered first
    const [recentVenues, setRecentVenues] = useState<string[]>([])
    const canAddVenue = useCanAccess("POST", "/squash/venues")
    const [notes, setNotes] = useState(match?.notes ?? "")
    const [isUnranked, setIsUnranked] = useState(match?.is_unranked ?? false)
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
    // The club it's played in, "" for a friendly. Your clubs still in use,
    // and the chosen one's members, who are the only ones who can play in it
    const startClub = match ? match.club_id ?? "" : defaultClubId ?? ""
    const [clubId, setClubId] = useState(startClub)
    const [clubs, setClubs] = useState<ClubSummary[]>([])
    const [club, setClub] = useState<Club | null>(null)
    useEffect(() => {
        let cancelled = false
        squashApi.clubs().then(
            (found) => !cancelled && setClubs(found.clubs.filter((c) => c.archived_at === null && c.role !== null)),
            () => undefined
        )
        return () => {
            cancelled = true
        }
    }, [])
    useEffect(() => {
        if (!clubId) {
            setClub(null)
            return
        }
        let cancelled = false
        squashApi.club(clubId).then(
            (found) => !cancelled && setClub(found),
            () => undefined
        )
        return () => {
            cancelled = true
        }
    }, [clubId])
    const members = club?.members.filter((m) => m.status === "active").map((m) => m.player) ?? []
    const everyone = clubId
        ? [...members, ...players.filter((p) => already.has(p.id) && !members.some((m) => m.id === p.id))]
        : [...players.filter(mayPlay), ...guests.filter((g) => !players.some((p) => p.id === g.id))]
    // A match with someone outside the club, or a guest, is a friendly
    const chooseClub = (next: string) => {
        setClubId(next)
        if (!next) {
            return
        }
        squashApi.club(next).then(
            (found) => {
                const ids = new Set(found.members.filter((m) => m.status === "active").map((m) => m.player.id))
                setSlots((current) => current.map((side) => side.map((id) => (ids.has(id) ? id : ""))) as Slots)
                if (found.venue) {
                    setVenueText((typed) => typed || found.venue || "")
                }
            },
            () => undefined
        )
    }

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
    // only the active ones are offered otherwise. A new match starts where
    // you last played, which is usually where the next one is.
    const meId = me?.id
    const matchVenueId = match?.venue_id
    const isNew = !match
    useEffect(() => {
        let cancelled = false
        const yours = meId ? squashApi.matches({ player_id: meId }, 1).catch(() => []) : Promise.resolve([])
        Promise.all([squashApi.venues(true).catch(() => [] as Venue[]), yours]).then(([all, played]) => {
            if (cancelled) {
                return
            }
            const recent = recentVenueIds(played)
            setVenues(all)
            setRecentVenues(recent)
            const start =
                matchVenueId ?? (isNew ? recent.find((id) => all.some((v) => v.id === id && v.is_active)) : null)
            const name = all.find((v) => v.id === start)?.name
            if (name) {
                setVenueText((typed) => typed || name)
            }
        })
        return () => {
            cancelled = true
        }
    }, [meId, matchVenueId, isNew])
    const venueOptions = venueChoices(venues ?? [], recentVenues, match?.venue_id)
    const lastVenue = recentVenues.map((id) => venues?.find((v) => v.id === id && v.is_active)).find(Boolean)
    // Where you are, asked for only when Nearest is pressed, and kept on
    // this device: the venues say where they are, and the nearest is
    // worked out here.
    const [locating, setLocating] = useState(false)
    const [locateError, setLocateError] = useState<string | null>(null)
    // On a phone, where it's worth it: a computer only guesses from its network
    const onPhone = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches
    const canLocate = onPhone && "geolocation" in navigator && (venues ?? []).some((v) => v.latitude != null)
    const useNearest = () => {
        setLocating(true)
        setLocateError(null)
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                setLocating(false)
                const found = nearestVenue(venues ?? [], coords.latitude, coords.longitude)
                if (found) {
                    setVenueText(found[0].name)
                } else {
                    setLocateError("No venue nearby says where it is.")
                }
            },
            () => {
                setLocating(false)
                setLocateError("Couldn't tell where you are.")
            },
            { timeout: 10_000, maximumAge: 300_000 }
        )
    }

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
            // A venue typed in that isn't one yet is added first, by an
            // admin, so the match can be saved there
            const typed = venueText.trim()
            let venue = venueNamed(venues ?? [], typed) ?? null
            if (typed && !venue) {
                if (!canAddVenue) {
                    throw new Error(`No venue called \u201C${typed}\u201D. Pick one of those suggested.`)
                }
                venue = await squashApi.createVenue({ name: typed, address: null, notes: null, is_active: true })
                setVenues([...(venues ?? []), venue])
            }
            const body: MatchInput = {
                format,
                status: match?.status ?? "scheduled",
                played_at: fromLocalInput(playedAt),
                venue_id: venue?.id ?? null,
                points_to: Number(pointsTo),
                best_of: bestOf === "" ? null : Number(bestOf),
                notes: notes.trim() || null,
                is_unranked: isUnranked,
                advanced_tracking: tracking,
                tracks_box: tracking,
                players: slots.flatMap((side, i) =>
                    side.map((playerId) => ({ player_id: playerId, side: (i + 1) as Side }))
                ),
                // Only when chosen here: left out, an edit keeps the club, so
                // one the caller can't see isn't cleared
                ...(clubId !== startClub || (!match && clubId) ? { club_id: clubId || null } : {})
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
                    {(clubs.length > 0 || startClub) && (
                        <label>
                            <span>Club</span>
                            <select value={clubId} onChange={(e) => chooseClub(e.target.value)} aria-label="Club">
                                <option value="">Friendly</option>
                                {clubs.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                                {startClub && !clubs.some((c) => c.id === startClub) && (
                                    <option value={startClub}>{match?.club ?? "Its club"}</option>
                                )}
                            </select>
                            <span className="squash-muted">
                                {clubId
                                    ? `Only ${club?.name ?? "the club"}'s members can play, and all of them see it.`
                                    : "Your friends and guests. Those who see you or them see it."}
                            </span>
                        </label>
                    )}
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
                                            {!clubId && <option value={ADD_GUEST}>＋ Add a guest…</option>}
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
                            <input
                                type="search"
                                list="squash-venues"
                                value={venueText}
                                onChange={(e) => setVenueText(e.target.value)}
                                maxLength={255}
                                placeholder={venues === null ? "Loading venues..." : "Name or postcode"}
                                disabled={venues === null}
                                autoComplete="off"
                            />
                            <datalist id="squash-venues">
                                {venueOptions.map((v) => (
                                    <option key={v.id} value={v.name}>
                                        {[venueDetail(v), v.is_active ? null : "no longer used"]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </option>
                                ))}
                            </datalist>
                        </label>
                    </div>
                    {venues !== null && (lastVenue || canLocate || venueText) && (
                        <p className="squash-venue-shortcuts">
                            {lastVenue && lastVenue.name !== venueText && (
                                <button
                                    type="button"
                                    className="squash-text-button"
                                    onClick={() => setVenueText(lastVenue.name)}
                                >
                                    Last used: {lastVenue.name}
                                </button>
                            )}
                            {canLocate && (
                                <button
                                    type="button"
                                    className="squash-text-button"
                                    disabled={locating}
                                    onClick={useNearest}
                                >
                                    {locating ? "Finding the nearest..." : "Nearest"}
                                </button>
                            )}
                            {venueText && (
                                <button type="button" className="squash-text-button" onClick={() => setVenueText("")}>
                                    No venue
                                </button>
                            )}
                            {locateError && <span className="squash-muted">{locateError}</span>}
                        </p>
                    )}
                    {canAddVenue && venues !== null && venueText.trim() && !venueNamed(venues, venueText) && (
                        <p className="squash-muted">Not a venue yet: saving adds it.</p>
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
