import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import "../go_heavier/NavBar.css"
import "./Squash.css"
import { setSimpleView, useSimpleView } from "./simple"
import { useCanAccess } from "../../roles"

const LINKS = [
    { to: "/squash", label: "🏠 Home" },
    { to: "/squash/matches", label: "🏆 Matches" },
    { to: "/squash/games", label: "🎯 Games" },
    { to: "/squash/players", label: "👥 Players" },
    { to: "/squash/friends", label: "🤝 Friends" },
    { to: "/squash/clubs", label: "🏟️ Clubs" },
    { to: "/squash/stats", label: "📊 Stats" },
    { to: "/squash/feedback", label: "💬 Feedback" },
    { to: "/squash/limits", label: "🚦 Limits" }
]

// Only for admins, who manage the group
const ADMIN_ONLY = new Set(["/squash/players", "/squash/limits"])

// The Go Heavier nav bar's layout under its own colours.
export default function SquashNavBar() {
    const location = useLocation()
    const [menuOpen, setMenuOpen] = useState(false)
    const simple = useSimpleView()
    // Everyone in the group is for admins, who manage it; players have Friends
    const isAdmin = useCanAccess("POST", "/squash/players")
    const links = LINKS.filter((link) => isAdmin || !ADMIN_ONLY.has(link.to))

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
