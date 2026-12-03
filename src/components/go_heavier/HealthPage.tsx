import React, { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { PERMISSION_DENIED_MESSAGE } from "../../configs"
import { isAccessReady, isSignedIn, subscribeAccessReady, useCanAccess } from "../../roles"
import SignInPrompt from "../SignInPrompt"
import GoHeavierNavBar from "./NavBar"
import "../../pages/GoHeavier.css"
import "./Stats.css"
import "./Health.css"

export type LoadState<T> =
    | { status: "loading" }
    | { status: "signedOut" }
    | { status: "error"; message: string }
    | { status: "ready"; data: T }

// The Health routes are admin-only on the API, so every Health and effort
// page gates on reading its workouts.
export const HEALTH_ROUTE = "/go-heavier/health/workouts"

function useAccessReady(): boolean {
    const [ready, setReady] = useState(isAccessReady())
    useEffect(() => subscribeAccessReady(() => setReady(true)), [])
    return ready
}

/**
 * Runs `load` once the caller's role is known, and again whenever `deps`
 * change or reload() is called; the same shape as the finance pages'
 * useFinanceLoad. Data from the last load stays while the next is in flight.
 */
export function useHealthLoad<T>(load: () => Promise<T>, deps: unknown[]) {
    const ready = useAccessReady()
    const allowed = useCanAccess("GET", HEALTH_ROUTE)
    const [state, setState] = useState<LoadState<T>>({ status: "loading" })
    const [refreshing, setRefreshing] = useState(false)
    const [nonce, setNonce] = useState(0)
    const loadRef = useRef(load)
    loadRef.current = load

    useEffect(() => {
        if (!ready) {
            return
        }
        if (!isSignedIn()) {
            setState({ status: "signedOut" })
            return
        }
        if (!allowed) {
            setState({ status: "error", message: PERMISSION_DENIED_MESSAGE })
            return
        }
        let cancelled = false
        setRefreshing(true)
        loadRef.current().then(
            (data) => {
                if (!cancelled) {
                    setState({ status: "ready", data })
                    setRefreshing(false)
                }
            },
            (error) => {
                if (!cancelled) {
                    console.error("Error loading Health data:", error)
                    setState({ status: "error", message: (error as Error).message })
                    setRefreshing(false)
                }
            }
        )
        return () => {
            cancelled = true
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, allowed, nonce, ...deps])

    return { state, refreshing, reload: () => setNonce((n) => n + 1) }
}

interface Props<T> {
    state: LoadState<T>
    refreshing: boolean
    onRefresh: () => void
    title: string
    // Where the back link goes, and what it says.
    back?: { to: string; label: string }
    children: (data: T) => React.ReactNode
}

// The frame every Health and effort page shares: the Go Heavier nav bar,
// then a spinner, a sign-in prompt, an error with a retry, or the page.
export default function HealthPage<T>({ state, refreshing, onRefresh, title, back, children }: Props<T>) {
    return (
        <div className="center-container-grid">
            <GoHeavierNavBar />
            <div className="page-container">
                {state.status === "loading" && (
                    <div className="loading-spinner">
                        <div className="spinner"></div>
                    </div>
                )}
                {state.status === "signedOut" && <SignInPrompt message="Sign in to see your Health data." />}
                {state.status === "error" && (
                    <div className={`error-container ${refreshing ? "retrying" : ""}`}>
                        <h2>Failed to Load {title}</h2>
                        <p className="error-message">{state.message}</p>
                        <button onClick={onRefresh} disabled={refreshing}>
                            {refreshing ? "Retrying..." : "Retry"}
                        </button>
                    </div>
                )}
                {state.status === "ready" && (
                    <div className={`health-page ${refreshing ? "refreshing" : ""}`}>
                        <div className="health-header">
                            <div>
                                {back && (
                                    <Link className="health-back" to={back.to}>
                                        ‹ {back.label}
                                    </Link>
                                )}
                                <h2 className="health-title">{title}</h2>
                            </div>
                            {!refreshing && (
                                <button onClick={onRefresh} className="health-refresh" title="Refresh">
                                    ↻
                                </button>
                            )}
                        </div>
                        {children(state.data)}
                    </div>
                )}
            </div>
        </div>
    )
}

// A card with a coloured title, as the app's Card and CardTitle.
export function Card({
    title,
    subtitle,
    colour,
    action,
    className,
    children
}: {
    title?: React.ReactNode
    subtitle?: React.ReactNode
    colour?: string
    action?: React.ReactNode
    className?: string
    children?: React.ReactNode
}) {
    return (
        <section className={`health-card ${className ?? ""}`}>
            {title && (
                <header className="health-card-head">
                    <div>
                        <h3 className="health-card-title" style={colour ? { color: colour } : undefined}>
                            {title}
                        </h3>
                        {subtitle && <p className="health-muted">{subtitle}</p>}
                    </div>
                    {action}
                </header>
            )}
            {children}
        </section>
    )
}

// One figure with its label underneath.
export function Metric({
    label,
    value,
    unit,
    colour
}: {
    label: string
    value: React.ReactNode
    unit?: string
    colour?: string
}) {
    return (
        <div className="health-metric">
            <div className="health-metric-value" style={colour ? { color: colour } : undefined}>
                {value}
                {unit && <span className="health-metric-unit"> {unit}</span>}
            </div>
            <div className="health-metric-label">{label}</div>
        </div>
    )
}

export function Pill({ children, colour }: { children: React.ReactNode; colour?: string }) {
    return (
        <span className="health-pill" style={colour ? { color: colour, borderColor: colour } : undefined}>
            {children}
        </span>
    )
}

// Segmented choices, as the app's segmented pickers.
export function Segmented<T extends string | number>({
    options,
    value,
    onChange,
    label
}: {
    options: { value: T; label: string }[]
    value: T
    onChange: (value: T) => void
    label: string
}) {
    return (
        <div className="health-segmented" role="radiogroup" aria-label={label}>
            {options.map((option) => (
                <button
                    key={String(option.value)}
                    type="button"
                    role="radio"
                    aria-checked={option.value === value}
                    className={option.value === value ? "active" : ""}
                    onClick={() => onChange(option.value)}
                >
                    {option.label}
                </button>
            ))}
        </div>
    )
}

// A thin bar filled to `fraction` of its width.
export function ShareBar({ fraction, colour }: { fraction: number; colour: string }) {
    return (
        <div className="health-share-track">
            <div
                className="health-share-bar"
                style={{ width: `${Math.min(Math.max(fraction, 0), 1) * 100}%`, background: colour }}
            />
        </div>
    )
}
