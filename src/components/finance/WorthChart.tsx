import React from "react"

import Plot, { niceTicks, paddedDomain, Tick } from "../go_heavier/Plot"
import "../go_heavier/Health.css"
import { formatDayShort, formatGBPShort, formatGBPWhole, monthShort, parseDay } from "./format"
import { dayNumber } from "./netWorth"

export interface WorthPoint {
    day: string
    value: number
}

const COLOUR = "var(--theme-fg-2c7a7b)"

// At most this many dates along the bottom, so they don't collide on a phone
const X_LABELS = 5

// An amount over time, each day placed by its date rather than evenly, as
// balances come whenever they were looked up.
export default function WorthChart({ points, label }: { points: WorthPoint[]; label: string }) {
    if (points.length < 2) {
        return <p className="finance-muted">There's a chart once there are two to compare.</p>
    }
    const placed = points.map((point) => ({ ...point, x: dayNumber(point.day) }))
    const y = paddedDomain(points.map((point) => point.value))
    const every = Math.ceil(placed.length / X_LABELS)
    const xTicks: Tick[] = placed
        .filter((_, index) => index % every === 0)
        .map((point) => {
            const date = parseDay(point.day)
            return {
                value: point.x,
                label: `${monthShort(date.getMonth() + 1)} ${String(date.getFullYear()).slice(2)}`
            }
        })

    return (
        <Plot
            label={label}
            height={240}
            x={[placed[0].x, placed[placed.length - 1].x]}
            y={y}
            xTicks={xTicks}
            yTicks={niceTicks(y[0], y[1], 4, formatGBPShort)}
            marks={[
                { kind: "area", points: placed.map((p) => [p.x, p.value]), colour: COLOUR, base: y[0] },
                { kind: "line", points: placed.map((p) => [p.x, p.value]), colour: COLOUR }
            ]}
            pick={(x) => {
                const nearest = placed.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a))
                return {
                    x: nearest.x,
                    content: (
                        <>
                            <strong>{formatGBPWhole(nearest.value)}</strong> {formatDayShort(nearest.day)}{" "}
                            {nearest.day.slice(0, 4)}
                        </>
                    )
                }
            }}
        />
    )
}
