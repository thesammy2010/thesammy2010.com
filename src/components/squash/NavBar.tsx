import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import "../go_heavier/NavBar.css"
import "./Squash.css"
import { setSimpleView, useSimpleView } from "./simple"
import { squashApi, useSquashAccess } from "./api"
import { useCanAccess } from "../../roles"

// What someone with no friends yet is offered, once friends decide who's
// seen: there's nothing else for them to see until they have one
const WITHOUT_FRIENDS = new Set(["/squash/friends", "/squash/feedback"])

// Whether the caller has no friends while friends decide who's seen. The
// API says friends decide it by giving is_friend (null before); admins see
// everything anyway.
function useWithoutFriends(): boolean {
    const access = useSquashAccess()
    const isAdmin = useCanAccess("POST", "/squash/players")
    const me = access.status === "member" ? access.me : null
    const enforced = me !== null && me.is_friend !== null && me.is_friend !== undefined
    const [none, setNone] = useState(false)
    useEffect(() => {
        if (!enforced || isAdmin) {
            setNone(false)
            return
        }
        let cancelled = false
        squashApi.friends().then(
            (found) => !cancelled && setNone(found.friends.length === 0),
            () => !cancelled && setNone(false)
        )
        return () => {
            cancelled = true
        }
    }, [enforced, isAdmin, me?.id])
    return none
}

const LINKS = [
    { to: "/squash", label: "🏠 Home" },
    { to: "/squash/matches", label: "🏆 Matches" },
    { to: "/squash/games", label: "🎯 Games" },
    { to: "/squash/players", label: "👥 Players" },
    { to: "/squash/friends", label: "🤝 Friends" },
    { to: "/squash/stats", label: "📊 Stats" },
    { to: "/squash/feedback", label: "💬 Feedback" }
]

// The Go Heavier nav bar's layout under its own colours.
export default function SquashNavBar() {
    const location = useLocation()
    const [menuOpen, setMenuOpen] = useState(false)
    const simple = useSimpleView()
    const withoutFriends = useWithoutFriends()
    // Everyone in the group is for admins, who manage it; players have Friends
    const isAdmin = useCanAccess("POST", "/squash/players")
    const links = (withoutFriends ? LINKS.filter((link) => WITHOUT_FRIENDS.has(link.to)) : LINKS).filter(
        (link) => isAdmin || link.to !== "/squash/players"
    )

    // A link tap should close the mobile menu rather than leave it open over
    // the page it just navigated to.
    useEffect(() => {
        setMenuOpen(false)
    }, [location.pathname])

    const path = location.pathname
    // Home is only itself; the rest include the pages under them
    const isActive = (link: (typeof LINKS)[number]) =>
        link.to === "/squash" ? path === "/squash" : path === link.to || path.startsWith(`${link.to}/`)

    return (
        <div className="go-heavier-navbar squash-navbar">
            <div className="navbar-content">
                <h1 className="navbar-brand">
                    <img className="squash-brand-logo" src="/icons/how2squash-180.png" alt="" />
                    How2Squash
                </h1>
                <button
                    type="button"
                    className="navbar-menu-toggle"
                    aria-label={menuOpen ? "Close menu" : "Open menu"}
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                >
                    {menuOpen ? "✕" : "☰"}
                </button>
                <nav className={`navbar-links ${menuOpen ? "open" : ""}`}>
                    {links.map((link) => (
                        <Link key={link.to} to={link.to} className={isActive(link) ? "active" : ""}>
                            {link.label}
                        </Link>
                    ))}
                    {/* Fewer details: the scores, results and records */}
                    <button
                        type="button"
                        className="squash-simple-toggle navbar-link-button"
                        aria-pressed={simple}
                        title="Hides the graphs, rally tables and point by point figures"
                        onClick={() => setSimpleView(!simple)}
                    >
                        {simple ? "🔍 Show everything" : "✨ Simple view"}
                    </button>
                </nav>
            </div>
        </div>
    )
}
