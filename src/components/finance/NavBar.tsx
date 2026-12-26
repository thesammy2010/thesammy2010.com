import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { useCanAccess } from "../../roles"
import "../go_heavier/NavBar.css"
import "./Finance.css"

const LINKS = [
    { to: "/finance", label: "🏠 Overview", exact: true },
    { to: "/finance/transactions", label: "🧾 Transactions", exact: false },
    { to: "/finance/insights", label: "📈 Insights", exact: true },
    { to: "/finance/budgets", label: "🎯 Budgets", exact: true },
    { to: "/finance/net-worth", label: "🏦 Net worth", exact: false },
    { to: "/finance/manage", label: "⚙️ Manage", exact: true }
]

// The Go Heavier nav bar's layout under its own colours, so the two sections
// read as siblings rather than the same place.
export default function FinanceNavBar() {
    const location = useLocation()
    const [menuOpen, setMenuOpen] = useState(false)
    // An API from before net worth doesn't list it, so it isn't offered
    const hasNetWorth = useCanAccess("GET", "/finance/net-worth")
    const links = LINKS.filter((link) => link.to !== "/finance/net-worth" || hasNetWorth)

    // A link tap should close the mobile menu rather than leave it open over
    // the page it just navigated to.
    useEffect(() => {
        setMenuOpen(false)
    }, [location.pathname])

    const isActive = (to: string, exact: boolean) =>
        exact ? location.pathname === to : location.pathname === to || location.pathname.startsWith(`${to}/`)

    return (
        <div className="go-heavier-navbar finance-navbar">
            <div className="navbar-content">
                <h1 className="navbar-brand">💷 Finance</h1>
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
                        <Link key={link.to} to={link.to} className={isActive(link.to, link.exact) ? "active" : ""}>
                            {link.label}
                        </Link>
                    ))}
                </nav>
            </div>
        </div>
    )
}
