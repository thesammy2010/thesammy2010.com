// Types and requests for the /squash API.
//
// Squash access doesn't come from a role: the API lets in anyone who's an
// active player in the group, plus admins, so friends can use it without
// seeing anything else. /endpoints reports every squash route as GUEST, which
// canAccess() can't tell apart from "any signed-in user", so membership is
// read from GET /squash/players/me instead (see useSquashAccess).
import { useEffect, useRef, useState, useSyncExternalStore } from "react"

import { API_URL, ApiError } from "../../configs"
import { apiFetch, getToken, subscribeToken } from "../../auth"

export type MatchFormat = "singles" | "doubles"
export type ResultConfirmation = "pending" | "confirmed" | "disputed"
export type MatchStatus = "scheduled" | "in_progress" | "completed" | "cancelled"
export type Side = 1 | 2
// The service boxes, as the server faces the front wall
export type Box = "right" | "left"

export interface Player {
    id: string
    name: string
    user_id: string | null
    // Only given for the caller's own player, or to an admin; null for
    // anyone else's, so show or search by it only where an admin's looking
    email: string | null
    is_active: boolean
    // The box they like to start a hand serving from; null, or missing from
    // an API that hasn't got it yet, for no preference
    preferred_box?: Box | null
    // The colours they like their side shown in (PlayerColour's names);
    // null, or missing from an API from before, for none
    primary_colour?: string | null
    secondary_colour?: string | null
    // Shown to everyone in the group, who can ask to be friends from their
    // profile; missing from an API from before, which means not
    is_public?: boolean
    // For a guest (no user_id) a player added, who added them
    added_by_id?: string | null
    // Whether they're the caller's friend, once friends decide who's seen;
    // null (or missing) before, which is how the website tells
    is_friend?: boolean | null
    // Whether they've chosen the name the group sees; false for someone new,
    // who's asked first. Missing from an API from before, as chosen
    name_chosen?: boolean
    // Their Google profile picture, once they've signed in with Google; null
    // otherwise, or missing from an API from before
    picture_url?: string | null
    // When they were added, which orders their colours
    created_at?: string
}

// What a player chooses for themselves. A field left out stays as it is,
// and null clears it, except the name, which can't be cleared.
export interface PlayerPreferences {
    // What the group sees them called, in every match
    name?: string
    preferred_box?: Box | null
    primary_colour?: string | null
    secondary_colour?: string | null
    is_public?: boolean
}

export interface PlayerInput {
    name: string
    user_id: string | null
    email: string | null
    is_active: boolean
}

// What each player can add only so many of in a day, in the order the API
// gives them.
export type LimitKind =
    | "games"
    | "guests"
    | "matches"
    | "comments"
    | "friend_requests"
    | "club_invites"
    | "club_join_requests"

// One of a player's daily limits: their own (null for the usual), the one
// that applies, and how many they've added in the last 24 hours.
export interface LimitUsage {
    kind: LimitKind
    own: number | null
    limit: number
    used: number
}

// A player's daily limits, for an admin. The player is never shown them,
// and is told to contact support on reaching one.
export interface PlayerLimits {
    player_id: string
    name: string
    limits: LimitUsage[]
    // How many clubs they can start (their own number, null for the usual)
    // and have, archived ones included. Missing from an API from before clubs
    clubs?: { own: number | null; limit: number; used: number } | null
}

// Everyone's, and how many have joined the group in the last 24 hours
// against how many the open group takes before newcomers ask instead.
export interface LimitsOverview {
    joins: { used: number; limit: number; open: boolean }
    players: PlayerLimits[]
}

// A player's own limits; any left out or null is the usual.
export type PlayerLimitsInput = Partial<Record<LimitKind, number | null>> & {
    // Left out, it stays as it is; null for the usual
    clubs_allowed?: number | null
}

export interface MatchPlayer {
    // Null for someone shown only as "a player": once friends decide who's
    // seen, someone you don't know, in a match you didn't play in
    player_id: string | null
    side: Side
    masked?: boolean
}

export interface Game {
    number: number
    side1_points: number
    side2_points: number
    winning_side: Side | null
    // 0 for a game whose score was entered rather than scored live
    rallies: number
    // Seconds from its first rally to its winning point, for a finished game
    // scored live; null otherwise, or missing from an API from before
    duration_seconds?: number | null
}

export interface MatchInput {
    format: MatchFormat
    status: MatchStatus
    played_at: string | null
    // One of /squash/venues
    venue_id: string | null
    points_to: number
    best_of: number | null
    notes: string | null
    // Left out of the ratings, though everyone sees it and it counts in stats
    is_unranked: boolean
    // The club it's played in (everyone in it a member), or null for a
    // friendly. Left out of an edit, the API keeps the club it had
    club_id?: string | null
    // Advanced tracking: whether the scorers follow which service box each
    // serve is from, and the referee's calls (lets, strokes and no lets).
    // Missing from an API from before, which called it tracks_box and only
    // meant the boxes. Read it with advancedTracking() in format.ts, and send
    // both, so an API from before still takes it
    advanced_tracking?: boolean
    tracks_box?: boolean
    players: MatchPlayer[]
}

export interface Match extends MatchInput {
    id: string
    // The venue's name, for showing
    venue: string | null
    // From when a match could be private and the caller not in it: only who
    // played and when were given. Always false from the API now
    // Always false from the API before 2.0.0; gone since
    hidden?: boolean
    games: Game[]
    side1_games: number | null
    side2_games: number | null
    winning_side: Side | null
    // Its timed games' seconds together; null with none timed
    duration_seconds?: number | null
    serving_side: Side | null
    // Who serves next while it's played; in doubles it goes round all four
    // in turn. Missing from an API from before
    serving_player_id?: string | null
    // The rotation that made it (three or more taking turns, the API making
    // each match as the last ends). Missing from an API from before
    rotation_id?: string | null
    // The club's name, when it's a club match the caller's in or played in.
    // Missing from an API from before clubs
    club?: string | null
    // Who serves first, from the racket the API spins as the match is
    // arranged. Null for a match arranged before then, or when hidden
    first_serving_side?: Side | null
    // The box the next serve is from, for every scorer alike, and whether
    // the server can still choose it: before they've won a point in their
    // hand. Missing from an API from before it said, so the scorer works the
    // box out itself.
    serving_box?: Box | null
    can_choose_box?: boolean
    // The colour each side's shown in, chosen by the API from its players'
    // (colours.tsx). Missing from an API from before, for blue and orange
    side1_colour?: string | null
    side2_colour?: string | null
    // For a completed match, whether its result counts: confirmed by both
    // sides, pending until it is (or three days pass, confirms_at), or
    // disputed. Missing from an API from before, when every result counted.
    confirmation?: ResultConfirmation | null
    // The sides still to confirm it
    awaiting_sides?: Side[]
    confirms_at?: string | null
    // A guest plays in it, so it counts for no one and waits on no confirmation
    has_guest?: boolean
    // Whether the caller can confirm or dispute it
    can_confirm?: boolean
    version: number
    created_by_id: string
    created_at: string
    // In the API's own format, so two compare as strings
    updated_at?: string | null
}

// Whether a match counts towards records: completed, with its result
// confirmed by both sides, as the API counts them
export function counts(match: Pick<Match, "status" | "confirmation">): boolean {
    return match.status === "completed" && (match.confirmation ?? "confirmed") === "confirmed"
}

// What someone said about a match, or with `game`, one of its games
export interface Comment {
    id: string
    match_id: string
    game: number | null
    body: string
    user_id: string
    // Null for an admin who doesn't play
    player_id: string | null
    // Their name as a player, else their account's
    author: string | null
    created_at: string
    edited_at: string | null
}

// The longest a comment can be
export const COMMENT_MAX = 1000

// The referee's call on an appeal. A let is replayed with no point and the
// same server; a stroke is the point to whoever appealed, and a no let the
// point to their opponent.
export type RallyDecision = "let" | "stroke" | "no_let"

export interface Rally {
    game: number
    number: number
    // Null for a let, which no one wins
    won_by_side: Side | null
    decision: RallyDecision | null
    appealed_by_side: Side | null
    server_id: string | null
    // The box it was served from, null when the scorer didn't say
    box?: Box | null
    side1_points: number
    side2_points: number
    // When it was scored, which times it from the one before
    created_at?: string
}

// A rally played out, or an appeal and its call. A let has no winner and
// says who appealed; a stroke or no let has a winner, which says who did.
// server_id, where known, is who served it.
export type RallyInput = (
    | { won_by_side: Side; decision?: "stroke" | "no_let" }
    | { decision: "let"; appealed_by_side: Side }
) & { server_id?: string | null; box?: Box | null }

// A player's results over some set of matches
export interface PlayerRecord {
    matches_played: number
    matches_won: number
    matches_lost: number
    matches_drawn: number
    games_won: number
    games_lost: number
    points_won: number
    points_lost: number
    win_rate: number | null
}

export interface PlayerStats {
    player_id: string
    // Every match together, then each format alone
    singles: PlayerRecord
    doubles: PlayerRecord
    matches_played: number
    matches_won: number
    matches_lost: number
    matches_drawn: number
    games_won: number
    games_lost: number
    points_won: number
    points_lost: number
    win_rate: number | null
}

export interface HeadToHead {
    player_id: string
    opponent_id: string
    matches_played: number
    matches_won: number
    matches_lost: number
    matches_drawn: number
    games_won: number
    games_lost: number
    // Points over every game of those matches; missing from an API from before
    points_won?: number
    points_lost?: number
}

export interface VenueInput {
    name: string
    address: string | null
    notes: string | null
    is_active: boolean
}

export interface Venue extends VenueInput {
    id: string
    // Where it is, from its postcode, for offering the nearest. Absent from
    // an API from before, and null for one an admin added.
    latitude?: number | null
    longitude?: number | null
    // The town or city it's in, from its postcode, for searching by: the
    // parish (Truro), else the borough or district (Harrow, Leeds).
    town?: string | null
}

// A player's place on the Elo ladder. Everyone starts on 1000.
export interface Rating {
    rank: number
    player_id: string
    name: string
    rating: number
    matches_rated: number
    // Each finished game moves a rating; missing from an API from before
    games_rated?: number
    // Too few games for the rating to mean much yet
    provisional: boolean
    peak: number
    last_change: number
}

// A doubles pair's place on their own ladder, rated as one from the games
// they've played together
export interface PartnershipRating {
    rank: number
    player_ids: string[]
    names: string[]
    rating: number
    matches_rated: number
    games_rated: number
    provisional: boolean
    peak: number
    last_change: number
}

// What one game of a completed match did to a player's rating
export interface RatingChange {
    match_id: string
    played_at: string | null
    // Its number in the match; missing from an API that rated whole matches
    game?: number
    rating_before: number
    rating_after: number
    change: number
}

// A side's, or a player's, rallies in games scored live. Rates are null
// with nothing to divide by.
export interface RallyInsights {
    side: Side | null
    rallies_played: number
    rallies_won: number
    rally_win_rate: number | null
    serves_played: number
    serves_won: number
    serve_win_rate: number | null
    receives_played: number
    receives_won: number
    receive_win_rate: number | null
    longest_run: number
    biggest_lead: number
    game_points: number
    game_points_won: number
    game_point_win_rate: number | null
    // Their appeals by the call they got. Lets only count where who
    // appealed was recorded.
    lets: number
    strokes: number
    no_lets: number
}

// How long games scored live took, from their first rally to their winning
// point
export interface GameTimes {
    games: number
    total_seconds: number
    average_seconds: number | null
    longest_seconds: number | null
    shortest_seconds: number | null
}

export interface PlayerInsights {
    player_id: string
    games_scored_live: number
    rallies: RallyInsights
    // Games won from 3 or more down, and lost from 3 or more up
    comebacks: number
    biggest_comeback: number
    leads_lost: number
    // Every game that reached one short all, live or not
    deuce_games_won: number
    deuce_games_lost: number
    // Missing from an API from before games were timed
    times?: GameTimes | null
}

export interface GameInsights {
    number: number
    scored_live: boolean
    went_to_deuce: boolean
    // Every let played, whoever appealed
    lets: number
    comeback_by_side: Side | null
    deepest_deficit: number | null
    // Empty for a game not scored live
    sides: RallyInsights[]
}

export interface MatchInsights {
    match_id: string
    // Each side over every game scored live
    sides: RallyInsights[]
    games: GameInsights[]
}

// A bug, an idea or anything else, sent to the admins
export type FeedbackKind = "bug" | "idea" | "other"
export type FeedbackStatus = "new" | "resolved"

export interface Feedback {
    id: string
    kind: FeedbackKind
    message: string
    // Where it was sent from, such as "thesammy2010.com (Safari)"
    client: string | null
    status: FeedbackStatus
    resolved_at: string | null
    created_at: string
}

// Feedback with who sent it, for an admin
export interface AdminFeedback extends Feedback {
    user_id: string
    player_id: string | null
    name: string | null
    email: string | null
    resolved_by_id: string | null
}

// How the Elo ratings are worked out, as the API does it
export interface RatingFormula {
    name: string
    // To show as it is, in any font
    plain: string
    // To typeset
    latex: string
    explanation: string
}

export interface RatingExampleSide {
    // Each player's, one in singles
    ratings_before: number[]
    // What the side plays as: in doubles, the pair's average
    rating: number
    // The score it was expected to take, 0 to 1
    expected: number
    // 1 for a win, the draw score, or 0 for a loss
    score: number
    // What each of its players moved by
    change: number
    ratings_after: number[]
}

export interface RatingMethod {
    // Goes up whenever how ratings are worked out changes
    version: number
    updated: string
    constants: {
        start: number
        // The most one game moves a rating
        k: number
        scale: number
        // No longer used, as a game always has a winner
        draw: number
        provisional_matches: number
        // Missing from an API that rated whole matches
        provisional_games?: number
        // A win by this many points between equals is a standard game, and
        // how much a favourite's win is damped; missing or 0 from an API
        // from before margins counted
        margin_base?: number
        favourite_damping?: number
        // How far a new player's rating moves instead, for their first
        // new_games games; missing or 0 from an API from before
        k_new?: number
        new_games?: number
    }
    formulas: RatingFormula[]
    rules: string[]
    examples: {
        description: string
        // The game's score, side 1 first, and how much its margin counted;
        // missing from an API from before
        points?: number[]
        multiplier?: number
        side1: RatingExampleSide
        side2: RatingExampleSide
    }[]
    // Newest first
    changes: { version: number; date: string; summary: string }[]
}

export interface FriendRequest {
    // Who it's from, or to
    player: Player
    created_at: string
}

// The caller's friends by name, then requests to them and from them, latest first
export interface Friends {
    friends: Player[]
    incoming: FriendRequest[]
    outgoing: FriendRequest[]
}

export interface Invite {
    // The last part of the link
    code: string
    // The link to share, to this website's invite page
    url: string
    // Where someone without the app gets it: How2Squash on the App Store
    get_app_url: string
    created_at: string
}

// Whose invite a code is, shown before asking them to be friends
export interface InviteOwner {
    name: string
    picture_url?: string | null
    is_you: boolean
    is_friend: boolean
    request_pending: boolean
}

// A link for a guest to sign up and claim their matches
export interface GuestInvite {
    code: string
    url: string
    get_app_url: string
    expires_at: string
}

// Who a guest's invite is for, shown before they claim it
export interface GuestInviteOwner {
    guest_name: string
    inviter_name?: string | null
    inviter_picture_url?: string | null
    expires_at: string
}

export interface SuggestedFriend {
    player: Player
    friends_in_common: number
}

export type FriendRequestOutcome = "requested" | "friends" | "already_friends"

// Clubs: players who play each other regularly, run by their managers (the
// API's ADR 0023). Being in one only adds to what you see.
export type ClubRole = "manager" | "member"
export type ClubMemberStatus = "invited" | "requested" | "active" | "left"

export interface ClubSummary {
    id: string
    name: string
    description: string | null
    venue_id: string | null
    // The home venue's name
    venue: string | null
    is_public: boolean
    member_count: number
    // The caller's role, null when they aren't in it (invited, or an admin)
    role: ClubRole | null
    // Runs it: one of its managers, or a group admin
    is_manager: boolean
    // How many are asking to join, for its managers; 0 for everyone else.
    // Missing from an API from before public clubs
    join_requests?: number
    created_at: string
    // Null while it's in use; archived, it takes nothing new
    archived_at: string | null
}

export interface ClubMember {
    player: Player
    role: ClubRole
    // Managers also see those invited
    status: ClubMemberStatus
    joined_at: string | null
    invited_at: string | null
    // When they asked to join a public club, for its managers
    requested_at?: string | null
}

export interface Club extends ClubSummary {
    members: ClubMember[]
    // Where the caller stands: active or invited; null for an admin not in it
    status: ClubMemberStatus | null
}

export interface ClubInvitation {
    club: ClubSummary
    invited_by: Player | null
    invited_at: string | null
}

export interface Clubs {
    clubs: ClubSummary[]
    invitations: ClubInvitation[]
    // False once they've started as many as they can
    can_start_club: boolean
    // Why they can't, to show in place of Start a club; null when they can.
    // Missing from an API from before
    cannot_start_reason?: string | null
}

export interface ClubInput {
    name: string
    description: string | null
    venue_id: string | null
    is_public?: boolean
}

// Only what's given changes; archived true archives it, false brings it back
export interface ClubUpdate {
    name?: string
    description?: string | null
    venue_id?: string | null
    // Public, anyone signed in finds it and asks to join (the API's ADR 0028)
    is_public?: boolean
    archived?: boolean
}

export interface ClubLink {
    code: string
    // The link to share, to this website's join page
    url: string
    get_app_url: string
    created_at: string
}

// The club a link is for, as anyone opening it sees it, before joining
export interface ClubLinkPreview {
    club_id: string
    name: string
    description: string | null
    venue: string | null
    member_count: number
    members: { name: string; picture_url: string | null; is_manager: boolean }[]
    shared_by: string | null
    is_member: boolean
}

// A public club as anyone signed in finds it: what it is and who runs it,
// never its members or matches (the API's ADR 0028)
export interface PublicClub extends ClubSummary {
    managers: { name: string; picture_url: string | null; is_manager: boolean }[]
    // Where the caller stands: active (in it), invited, requested, or null
    status: ClubMemberStatus | null
}

// Asking to join: requested, or active for someone invited, which joins
export interface ClubJoinRequest {
    outcome: ClubMemberStatus
    club: PublicClub
}

export type ClubJoinOutcome = "joined" | "already_member"

export interface JoinedClub {
    outcome: ClubJoinOutcome
    club: ClubSummary
}

// A player who's chosen to be public, and how the caller stands with them
export interface PublicPlayer {
    player: Player
    is_friend: boolean
    request_pending: boolean
}

// A milestone a player reaches, earned or not yet, worked out by the API from
// their matches. Its id is fixed, so the website keys its picture on it.
export interface Achievement {
    id: string
    title: string
    description: string
    // When it was earned, and the match that earned it; null if not yet
    earned_at?: string | null
    match_id?: string | null
    // For one reached by a count and not yet earned: how far along, of target
    progress?: number | null
    target?: number | null
    // Kept a surprise until earned: titled "Secret" until then. Missing from
    // an API from before
    secret?: boolean
}

// How far one player of a comparison has got with an achievement
export interface PlayerAchievement {
    player_id: string
    earned_at?: string | null
    match_id?: string | null
    progress?: number | null
}

export interface ComparedAchievement {
    id: string
    title: string
    description: string
    target?: number | null
    // Shown once any of the players compared has earned it
    secret?: boolean
    // In the order of the comparison's players
    players: PlayerAchievement[]
}

// Several players' achievements side by side, the caller first
export interface AchievementComparison {
    players: { id: string; name: string }[]
    achievements: ComparedAchievement[]
}

// Matches the API's DEFAULT_DB_PAGE_SIZE: a shorter page is the last one.
export const MATCHES_PAGE_SIZE = 50

/**
 * Someone else changed the match first: a rally, undo or completion sent
 * against an older version. The API sends the match as it is now, so the
 * scorer can show it straight away instead of making another request.
 */
export class StaleMatchError extends ApiError {
    match: Match

    constructor(message: string, match: Match) {
        super(409, message)
        this.match = match
    }
}

// FastAPI puts the reason in `detail`: a string for most errors, a list of
// field errors for a 422, and for a squash 409 an object holding the match.
async function toError(response: Response, fallback: string): Promise<ApiError> {
    if (response.status === 403) {
        return new ApiError(403, fallback)
    }
    try {
        const detail = (await response.json())?.detail
        if (response.status === 409 && detail?.match) {
            return new StaleMatchError(detail.detail ?? "The match changed", detail.match)
        }
        if (typeof detail === "string") {
            return new ApiError(response.status, detail)
        }
        if (Array.isArray(detail) && typeof detail[0]?.msg === "string") {
            // "Value error, A player can only be in a match once"
            return new ApiError(response.status, detail[0].msg.replace(/^Value error, /, ""))
        }
    } catch {
        // Not JSON; use the fallback.
    }
    return new ApiError(response.status, fallback)
}

type Query = Record<string, string | number | boolean | null | undefined>

function url(path: string, query: Query = {}): string {
    const params = new URLSearchParams()
    Object.entries(query).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== "") {
            params.set(key, String(value))
        }
    })
    const search = params.toString()
    return `${API_URL}/squash${path}${search ? `?${search}` : ""}`
}

async function request<T>(
    method: string,
    path: string,
    fallback: string,
    { query, body }: { query?: Query; body?: unknown } = {}
): Promise<T> {
    const response = await apiFetch(url(path, query), {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
    })
    if (!response.ok) {
        throw await toError(response, fallback)
    }
    return response.status === 204 ? (undefined as T) : response.json()
}

export type AccessRequestStatus = "pending" | "approved" | "declined"

// Someone signed in who isn't a player asking to join, as they see it
export interface AccessRequest {
    id: string
    status: AccessRequestStatus
    message: string | null
    // The player they became, once approved
    player_id: string | null
    reviewed_at: string | null
    created_at: string
}

// The same with who asked, for an admin reviewing it
export interface AdminAccessRequest extends AccessRequest {
    user_id: string
    name: string | null
    email: string | null
    reviewed_by_id: string | null
}

// Approving makes them the player given, or else a new one with this name
// (their account's name when left out)
export interface Approval {
    player_id?: string | null
    name?: string | null
}

export interface MatchFilters {
    player_id?: string
    // With player_id, only matches against this player, on the other side
    opponent_id?: string
    status?: MatchStatus
    format?: MatchFormat
    venue_id?: string
    // Only this club's matches
    club_id?: string
    // Played at or after, and at or before, as ISO date-times
    after?: string
    before?: string
}

// Switches and rules' numbers from GET /squash/config (the API's ADR 0017).
// Every field is optional: an API from before it sent one leaves it out, and
// the website keeps its own.
export interface SquashConfig {
    // How many rated games a rating is provisional for
    rating_settled_after?: number
}

// A figure the API works out and sends ready to show (its ADR 0017): drawn
// as it is, never worked out or reformatted here. A tone the website doesn't
// know is drawn as neutral.
export interface Figure {
    key: string
    label: string
    value: string
    detail?: string | null
    tone?: string | null
    match_id?: string | null
    game?: number | null
}

// A row of figures, such as the last 30 days'. Rows sent together have the
// same figures in the same order, drawn as a table (the API's ADR 0018)
export interface FigureRow {
    key: string
    label: string
    figures: Figure[]
}

export interface SummaryScope {
    // "overall", "singles" or "doubles"
    key: string
    label: string
    format?: MatchFormat | null
    rows: FigureRow[]
    streak?: Figure | null
}

// The caller's figures for Home, from GET /squash/players/me/summary
export interface Summary {
    player_id: string
    scopes: SummaryScope[]
}

export const squashApi = {
    config: () => request<SquashConfig>("GET", "/config", "Failed to load the squash config"),
    mySummary: () => request<Summary>("GET", "/players/me/summary", "Failed to load your figures"),
    // The caller's latest request to join, or null if they've none
    myAccessRequest: () =>
        request<AccessRequest>("GET", "/access-requests/me", "Failed to load your request").catch((error) => {
            if (error instanceof ApiError && error.status === 404) {
                return null
            }
            throw error
        }),
    requestAccess: (message: string | null) =>
        request<AccessRequest>("POST", "/access-requests/me", "Failed to send your request", {
            body: { message }
        }),
    withdrawAccessRequest: () => request<void>("DELETE", "/access-requests/me", "Failed to withdraw your request"),
    // Newest first
    accessRequests: (status?: AccessRequestStatus) =>
        request<AdminAccessRequest[]>("GET", "/access-requests", "Failed to load the requests", {
            query: { status }
        }),
    approveAccessRequest: (id: string, approval: Approval) =>
        request<AdminAccessRequest>("POST", `/access-requests/${id}/approve`, "Failed to approve the request", {
            body: approval
        }),
    declineAccessRequest: (id: string) =>
        request<AdminAccessRequest>("POST", `/access-requests/${id}/decline`, "Failed to decline the request"),
    players: (includeInactive = false) =>
        request<Player[]>("GET", "/players", "Failed to load players", {
            query: { include_inactive: includeInactive }
        }),
    player: (id: string) => request<Player>("GET", `/players/${id}`, "Failed to load the player"),
    createPlayer: (body: PlayerInput) => request<Player>("POST", "/players", "Failed to add the player", { body }),
    updatePlayer: (id: string, body: PlayerInput) =>
        request<Player>("PUT", `/players/${id}`, "Failed to save the player", { body }),
    // Everyone who signs in, most used first
    limits: () => request<LimitsOverview>("GET", "/limits", "Failed to load the limits"),
    playerLimits: (id: string) =>
        request<PlayerLimits>("GET", `/players/${id}/limits`, "Failed to load the player's limits"),
    setPlayerLimits: (id: string, body: PlayerLimitsInput) =>
        request<PlayerLimits>("PUT", `/players/${id}/limits`, "Failed to save the player's limits", { body }),
    // The caller's own; an admin who isn't a player gets a 404
    // The caller's own picture, already made small, kept by the API as a
    // JPEG of at most 1MB.
    setPicture: async (picture: Blob): Promise<Player> => {
        const response = await apiFetch(url("/players/me/picture"), {
            method: "PUT",
            headers: { "Content-Type": picture.type || "image/jpeg" },
            body: picture
        })
        if (!response.ok) {
            throw await toError(response, "Failed to save your picture")
        }
        return response.json()
    },
    // Back to their Google picture, if they have one
    removePicture: () => request<Player>("DELETE", "/players/me/picture", "Failed to remove your picture"),
    setMyPreferences: (body: PlayerPreferences) =>
        request<Player>("PATCH", "/players/me", "Failed to save your preference", { body }),
    playerStats: (id: string) => request<PlayerStats>("GET", `/players/${id}/stats`, "Failed to load stats"),
    // Null from an API from before achievements
    achievements: (id: string) =>
        request<Achievement[]>("GET", `/players/${id}/achievements`, "Failed to load achievements").catch((error) => {
            if (error instanceof ApiError && error.status === 404) {
                return null
            }
            throw error
        }),
    // These players' side by side, or without any, the caller and all their
    // friends
    compareAchievements: (playerIds?: string[]) =>
        request<AchievementComparison>("GET", "/achievements/compare", "Failed to compare achievements", {
            query: { player_ids: playerIds?.join(",") }
        }),
    // That the caller shared a match's result, for the Show-off achievement;
    // sharing it again changes nothing
    recordShare: (matchId: string) => request<void>("POST", `/matches/${matchId}/shared`, "Failed to record the share"),
    // Singles and doubles together, or one alone
    headToHead: (id: string, opponentId: string, format?: MatchFormat) =>
        request<HeadToHead>("GET", `/players/${id}/head-to-head/${opponentId}`, "Failed to load the head-to-head", {
            query: { format }
        }),
    // Highest rated first; without a format every match counts to one rating
    ratings: (format?: MatchFormat, includeInactive = false) =>
        request<Rating[]>("GET", "/ratings", "Failed to load the ratings", {
            query: { format, include_inactive: includeInactive }
        }),
    // Highest rated first
    partnershipRatings: (includeInactive = false, includeProvisional = false) =>
        request<PartnershipRating[]>("GET", "/ratings/partnerships", "Failed to load the partnerships", {
            query: { include_inactive: includeInactive, include_provisional: includeProvisional }
        }),
    ratingMethod: () => request<RatingMethod>("GET", "/ratings/method", "Failed to load how ratings work"),
    // Oldest first
    ratingHistory: (id: string, format?: MatchFormat) =>
        request<RatingChange[]>("GET", `/players/${id}/ratings`, "Failed to load the rating history", {
            query: { format }
        }),
    // With an opponent, only the matches against them, for a rivalry
    playerInsights: (id: string, format?: MatchFormat, opponentId?: string) =>
        request<PlayerInsights>("GET", `/players/${id}/insights`, "Failed to load the insights", {
            query: { format, opponent_id: opponentId }
        }),

    venues: (includeInactive = false) =>
        request<Venue[]>("GET", "/venues", "Failed to load venues", { query: { include_inactive: includeInactive } }),
    createVenue: (body: VenueInput) => request<Venue>("POST", "/venues", "Failed to add the venue", { body }),
    updateVenue: (id: string, body: VenueInput) =>
        request<Venue>("PUT", `/venues/${id}`, "Failed to save the venue", { body }),

    matches: (filters: MatchFilters, page: number) =>
        request<Match[]>("GET", "/matches", "Failed to load matches", { query: { ...filters, page } }),
    match: (id: string) => request<Match>("GET", `/matches/${id}`, "Failed to load the match"),
    // null while the match is still at `since`: the API answers 204, which
    // keeps polling every couple of seconds cheap.
    pollMatch: (id: string, since: number) =>
        request<Match | undefined>("GET", `/matches/${id}`, "Failed to refresh the match", {
            query: { since_version: since }
        }).then((match) => match ?? null),
    createMatch: (body: MatchInput) => request<Match>("POST", "/matches", "Failed to create the match", { body }),
    updateMatch: (id: string, body: MatchInput) =>
        request<Match>("PUT", `/matches/${id}`, "Failed to save the match", { body }),
    // Oldest first
    comments: (matchId: string) =>
        request<Comment[]>("GET", `/matches/${matchId}/comments`, "Failed to load the comments"),
    addComment: (matchId: string, body: string, game: number | null) =>
        request<Comment>("POST", `/matches/${matchId}/comments`, "Failed to add the comment", {
            body: { body, game }
        }),
    editComment: (matchId: string, id: string, body: string) =>
        request<Comment>("PATCH", `/matches/${matchId}/comments/${id}`, "Failed to save the comment", {
            body: { body }
        }),
    deleteComment: (matchId: string, id: string) =>
        request<void>("DELETE", `/matches/${matchId}/comments/${id}`, "Failed to delete the comment"),
    deleteMatch: (id: string) => request<void>("DELETE", `/matches/${id}`, "Failed to delete the match"),
    // Answers with whichever of the two was played first, which is kept; the
    // other is deleted.
    mergeMatches: (id: string, otherId: string) =>
        request<Match>("POST", `/matches/${id}/merge`, "Failed to merge the matches", {
            body: { match_id: otherId }
        }),
    completeMatch: (id: string, version: number) =>
        request<Match>("POST", `/matches/${id}/complete`, "Failed to end the match", { query: { version } }),
    setGame: (id: string, number: number, body: { side1_points: number; side2_points: number }) =>
        request<Match>("PUT", `/matches/${id}/games/${number}`, "Failed to save the game", { body }),
    deleteLastGame: (id: string) => request<Match>("DELETE", `/matches/${id}/games/last`, "Failed to remove the game"),
    matchInsights: (id: string) =>
        request<MatchInsights>("GET", `/matches/${id}/insights`, "Failed to load the insights"),
    rallies: (id: string) => request<Rally[]>("GET", `/matches/${id}/rallies`, "Failed to load the rallies"),
    addRally: (id: string, rally: RallyInput, version: number) =>
        request<Match>("POST", `/matches/${id}/rallies`, "Failed to score the point", {
            body: { ...rally, version }
        }),
    sendFeedback: (body: { kind: FeedbackKind; message: string; client: string | null }) =>
        request<Feedback>("POST", "/feedback", "Failed to send your feedback", { body }),
    // What the caller's sent, newest first
    myFeedback: () => request<Feedback[]>("GET", "/feedback/me", "Failed to load your feedback"),
    // Everyone's, newest first, for an admin
    allFeedback: (filters: { status?: FeedbackStatus; kind?: FeedbackKind } = {}) =>
        request<AdminFeedback[]>("GET", "/feedback", "Failed to load the feedback", { query: filters }),
    resolveFeedback: (id: string) =>
        request<AdminFeedback>("POST", `/feedback/${id}/resolve`, "Failed to resolve the feedback"),
    friends: () => request<Friends>("GET", "/friends", "Failed to load your friends"),
    // The caller's invite link, made the first time it's asked for
    invite: () => request<Invite>("GET", "/invite", "Failed to load your invite link"),
    // A new link; the old one stops working
    newInvite: () => request<Invite>("POST", "/invite", "Failed to make a new invite link"),
    // 404 for one replaced or unknown
    lookUpInvite: (code: string) =>
        request<InviteOwner>("GET", `/invites/${encodeURIComponent(code)}`, "That invite has expired"),
    sendFriendRequest: (code: string) =>
        request<{ outcome: FriendRequestOutcome; player: Player }>(
            "POST",
            `/invites/${encodeURIComponent(code)}`,
            "Failed to send the friend request"
        ),
    acceptFriend: (playerId: string) =>
        request<Friends>("POST", `/friends/${playerId}/accept`, "Failed to accept the request"),
    // Declines, withdraws or unfriends, whichever there is
    removeFriend: (playerId: string) => request<void>("DELETE", `/friends/${playerId}`, "Failed to remove them"),
    // Public players, by name, leaving out you and anyone blocked either way
    publicPlayers: () => request<PublicPlayer[]>("GET", "/friends/public", "Failed to load public players"),
    // Asks a public player without an invite; 404 for anyone not public
    askPublic: (playerId: string) =>
        request<{ outcome: FriendRequestOutcome; player: Player }>(
            "POST",
            `/friends/${playerId}`,
            "Failed to send the friend request"
        ),
    // Someone who hasn't signed up, to record a match with
    addGuest: (name: string) =>
        request<Player>("POST", "/players/guests", "Failed to add the guest", { body: { name } }),
    // A link for a guest to claim their matches, once, for 30 days
    inviteGuest: (playerId: string) =>
        request<GuestInvite>("POST", `/players/${playerId}/invite`, "Failed to make an invite"),
    // For anyone signed in, member or not; 404 once used, replaced or expired
    lookUpGuestInvite: (code: string) =>
        request<GuestInviteOwner>(
            "GET",
            `/guest-invites/${encodeURIComponent(code)}`,
            "That invite has expired or been used"
        ),
    claimGuest: (code: string) =>
        request<Player>("POST", `/guest-invites/${encodeURIComponent(code)}/claim`, "Failed to claim it"),
    // Admin-only: moves a guest's matches to a player and deletes the guest
    mergeGuest: (playerId: string, intoPlayerId: string) =>
        request<Player>("POST", `/players/${playerId}/merge`, "Failed to merge them", {
            body: { into_player_id: intoPlayerId }
        }),
    // Friends of your friends you don't know yet, most in common first
    suggestedFriends: () => request<SuggestedFriend[]>("GET", "/friends/suggested", "Failed to load suggestions"),
    // For someone signed in but not in the group, once friends decide who's seen
    lookUpInviteToJoin: (code: string) =>
        request<InviteOwner>("GET", `/invites/${encodeURIComponent(code)}/join`, "That invite has expired"),
    joinThrough: (code: string) =>
        request<{ outcome: FriendRequestOutcome; player: Player }>(
            "POST",
            `/invites/${encodeURIComponent(code)}/join`,
            "Failed to send the request"
        ),
    // clubs
    clubs: () => request<Clubs>("GET", "/clubs", "Failed to load your clubs"),
    // 400 once they've started as many as they can, saying to contact support
    startClub: (body: ClubInput) => request<Club>("POST", "/clubs", "Failed to start the club", { body }),
    club: (id: string) => request<Club>("GET", `/clubs/${id}`, "Failed to load the club"),
    updateClub: (id: string, body: ClubUpdate) =>
        request<Club>("PATCH", `/clubs/${id}`, "Failed to save the club", { body }),
    // Admins only
    deleteClub: (id: string) => request<void>("DELETE", `/clubs/${id}`, "Failed to delete the club"),
    inviteToClub: (id: string, playerId: string) =>
        request<Club>("POST", `/clubs/${id}/invites`, "Failed to invite them", { body: { player_id: playerId } }),
    // Admins only: members at once, with no invitation to accept, and not told
    addToClub: (id: string, playerIds: string[]) =>
        request<Club>("POST", `/clubs/${id}/members`, "Failed to add them", { body: { player_ids: playerIds } }),
    acceptClub: (id: string) => request<Club>("POST", `/clubs/${id}/accept`, "Failed to join the club"),
    // Declines an invitation, or leaves
    leaveClub: (id: string) => request<void>("DELETE", `/clubs/${id}/membership`, "Failed to leave the club"),
    setClubRole: (id: string, playerId: string, role: ClubRole) =>
        request<ClubMember>("PUT", `/clubs/${id}/members/${playerId}`, "Failed to change their role", {
            body: { role }
        }),
    // Removes a member, or withdraws an invitation
    removeFromClub: (id: string, playerId: string) =>
        request<void>("DELETE", `/clubs/${id}/members/${playerId}`, "Failed to remove them"),
    clubLink: (id: string) => request<ClubLink>("GET", `/clubs/${id}/link`, "Failed to load the club's link"),
    newClubLink: (id: string) => request<ClubLink>("POST", `/clubs/${id}/link`, "Failed to make a new link"),
    lookUpClubLink: (code: string) =>
        request<ClubLinkPreview>("GET", `/club-links/${encodeURIComponent(code)}`, "That link has expired"),
    joinClub: (code: string) =>
        request<JoinedClub>("POST", `/club-links/${encodeURIComponent(code)}`, "Failed to join the club"),
    // For someone signed in but not in the group, once friends decide who's seen
    lookUpClubLinkToJoin: (code: string) =>
        request<ClubLinkPreview>("GET", `/club-links/${encodeURIComponent(code)}/join`, "That link has expired"),
    joinClubAsNewcomer: (code: string) =>
        request<JoinedClub>("POST", `/club-links/${encodeURIComponent(code)}/join`, "Failed to join the club"),
    // Public clubs by name, or one home venue's
    publicClubs: (venueId?: string) =>
        request<PublicClub[]>("GET", "/clubs/public", "Failed to load the public clubs", {
            query: { venue_id: venueId }
        }),
    // Asks a public club's managers to let you in; leaveClub withdraws it
    askToJoinClub: (id: string) =>
        request<ClubJoinRequest>("POST", `/clubs/${id}/join-requests`, "Failed to ask to join"),
    // For its managers: let in, telling them, or decline, not telling them
    letIntoClub: (id: string, playerId: string) =>
        request<Club>("POST", `/clubs/${id}/join-requests/${playerId}`, "Failed to let them in"),
    declineToJoinClub: (id: string, playerId: string) =>
        request<void>("DELETE", `/clubs/${id}/join-requests/${playerId}`, "Failed to decline them"),
    // The club's own ladder, from its matches alone; provisional ratings
    // included, marked
    clubRatings: (id: string, format?: MatchFormat) =>
        request<Rating[]>("GET", `/clubs/${id}/ratings`, "Failed to load the club's ladder", {
            query: { format }
        }),
    // Who you've blocked, by player id
    blocks: () => request<string[]>("GET", "/blocks", "Failed to load who you've blocked"),
    // Hides their comments and picture, ends any friendship, and stops requests either way
    block: (playerId: string) => request<void>("PUT", `/blocks/${playerId}`, "Failed to block them"),
    unblock: (playerId: string) => request<void>("DELETE", `/blocks/${playerId}`, "Failed to unblock them"),
    // The box the server chose to start their hand from, for every scorer
    // to show. 409 against an old version, like a rally.
    chooseBox: (id: string, box: Box, version: number) =>
        request<Match>("PUT", `/matches/${id}/box`, "Failed to switch the box", { body: { box, version } }),
    // Confirms the result for the caller's side, or as an admin for both
    confirmResult: (id: string, version: number) =>
        request<Match>("POST", `/matches/${id}/confirm`, "Failed to confirm the result", { body: { version } }),
    // Says the result's wrong, the reason kept as a comment
    disputeResult: (id: string, version: number, reason: string | null) =>
        request<Match>("POST", `/matches/${id}/dispute`, "Failed to dispute the result", {
            body: { version, reason }
        }),
    // Results waiting on the caller to confirm, the latest first
    resultsToConfirm: () => request<Match[]>("GET", "/matches/to-confirm", "Failed to load the results to confirm"),
    undoRally: (id: string, version: number) =>
        request<Match>("DELETE", `/matches/${id}/rallies/last`, "Failed to undo the point", { query: { version } }),
    // Puts right when a rally was played, such as a point undone by mistake
    // and scored again later. It has to stay between the rallies either side.
    setRallyTime: (id: string, game: number, number: number, createdAt: string, version: number) =>
        request<Match>("PUT", `/matches/${id}/rallies/${game}/${number}/time`, "Couldn't correct the rally's time", {
            body: { created_at: createdAt, version }
        })
}

export type SquashAccess =
    | { status: "loading" }
    | { status: "signedOut" }
    // Signed in, but neither a player nor an admin
    | { status: "denied" }
    | { status: "error"; message: string }
    // `me` is null for an admin who doesn't play
    | { status: "member"; me: Player | null }

let access: SquashAccess = { status: "loading" }
let started = false
// Bumped per check, so a slow answer for a token that has since changed
// can't overwrite the newer one.
let checkId = 0
const listeners = new Set<() => void>()

function setAccess(next: SquashAccess): void {
    access = next
    listeners.forEach((listener) => listener())
}

// /players/me answers an admin who doesn't play with a 404 saying so. Any
// other 404, such as FastAPI's own "Not Found" from an API that doesn't have
// /squash yet, means squash isn't there to use.
async function isNotAPlayer(response: Response): Promise<boolean> {
    try {
        const detail = (await response.json())?.detail
        return typeof detail === "string" && detail !== "Not Found"
    } catch {
        return false
    }
}

// What GET /squash/players/me says about the caller.
export async function accessFrom(response: Response): Promise<SquashAccess> {
    if (response.ok) {
        return { status: "member", me: await response.json() }
    }
    if (response.status === 404) {
        return (await isNotAPlayer(response))
            ? // An admin who doesn't play: let in, with no player of their own.
              { status: "member", me: null }
            : { status: "error", message: "Squash isn't available on this server yet" }
    }
    if (response.status === 401 || response.status === 403) {
        return { status: "denied" }
    }
    return { status: "error", message: "Couldn't check whether you're in the squash group" }
}

async function checkAccess(): Promise<void> {
    const id = ++checkId
    if (!getToken()) {
        setAccess({ status: "signedOut" })
        return
    }
    setAccess({ status: "loading" })
    let next: SquashAccess
    try {
        next = await accessFrom(await apiFetch(url("/players/me")))
    } catch (error) {
        console.error("Failed to check squash membership", error)
        next = { status: "error", message: "Couldn't reach the server" }
    }
    if (id === checkId) {
        setAccess(next)
    }
}

// A private match's rallies and insights are refused to anyone not in it,
// which leaves the rest of its page to show.
export function unlessPrivate<T>(request: Promise<T>): Promise<T | null> {
    return request.catch((error) => {
        if (error instanceof ApiError && error.status === 403) {
            return null
        }
        throw error
    })
}

// Checks membership again, such as once someone's request has been approved.
export function recheckSquashAccess(): void {
    void checkAccess()
}

// The first caller starts the check; later ones share it. It runs again
// whenever the signed-in user changes.
function subscribeAccess(listener: () => void): () => void {
    listeners.add(listener)
    if (!started) {
        started = true
        subscribeToken(() => void checkAccess())
        void checkAccess()
    }
    return () => {
        listeners.delete(listener)
    }
}

// Read through React's store hook, so a component always has the answer as
// it is now: one subscribing after another's check has finished, such as a
// page after the nav bar signed out, would otherwise wait on it forever.
export function useSquashAccess(): SquashAccess {
    return useSyncExternalStore(subscribeAccess, () => access)
}

export type LoadState<T> =
    | { status: "loading" }
    | { status: "signedOut" }
    | { status: "denied" }
    | { status: "error"; message: string }
    | { status: "ready"; data: T; me: Player | null }

/**
 * Runs `load` once squash membership is confirmed, and again whenever `deps`
 * change or reload() is called. Data from the previous load stays in `state`
 * while the next is in flight, with `refreshing` set.
 */
export function useSquashLoad<T>(load: () => Promise<T>, deps: unknown[]) {
    const membership = useSquashAccess()
    const [state, setState] = useState<LoadState<T>>({ status: "loading" })
    const [refreshing, setRefreshing] = useState(false)
    const [nonce, setNonce] = useState(0)
    const loadRef = useRef(load)
    loadRef.current = load
    const me = membership.status === "member" ? membership.me : null

    useEffect(() => {
        if (membership.status === "loading") {
            return
        }
        if (membership.status !== "member") {
            setState(membership)
            return
        }

        let cancelled = false
        setRefreshing(true)
        loadRef.current().then(
            (data) => {
                if (!cancelled) {
                    setState({ status: "ready", data, me })
                    setRefreshing(false)
                }
            },
            (error) => {
                if (!cancelled) {
                    console.error("Error loading squash data:", error)
                    setState({ status: "error", message: (error as Error).message })
                    setRefreshing(false)
                }
            }
        )
        return () => {
            cancelled = true
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [membership.status, me?.id, nonce, ...deps])

    return { state, setState, refreshing, reload: () => setNonce((n) => n + 1) }
}
