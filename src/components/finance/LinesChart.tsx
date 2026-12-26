import React from "react"

import Plot, { Mark, niceTicks, paddedDomain, Tick } from "../go_heavier/Plot"
import "../go_heavier/Health.css"
import { formatDayShort, monthShort, parseDay } from "./format"
import { dayNumber } from "./netWorth"

export interface Series {
    name: string
    colour: string
    // One for each day, null where there isn't a figure
    values: (number | null)[]
    dashed?: boolean
    // Filled down to the axis
    filled?: boolean
}

interface Props {
    label: string
    days: string[]
    series: Series[]
    format: (value: number) => string
    formatAxis: (value: number) => string
    // For amounts that add up, where a cut-off axis would mislead
    fromZero?: boolean
}

// At most this many dates along the bottom, so they don't collide on a phone
const X_LABELS = 5

// Several figures over the same days, told apart by a legend that shows each
// one's value on the day pointed at, or the latest.
export default function LinesChart({ label, days, series, format, formatAxis, fromZero }: Props) {
    const x = days.map(dayNumber)
    const known = series.flatMap((each) => each.values.filter((value): value is number => value !== null))
    if (days.length < 2 || !known.length) {
        return <p className="finance-muted">There's a chart once there are two months to compare.</p>
    }
    const padded = paddedDomain(known)
    const y: [number, number] = fromZero ? [Math.min(0, ...known), padded[1]] : padded
    const every = Math.ceil(days.length / X_LABELS)
    const xTicks: Tick[] = days
        .map((day, index) => ({ day: parseDay(day), value: x[index] }))
        .filter((_, index) => index % every === 0)
        .map(({ day, value }) => ({
            value,
            label: `${monthShort(day.getMonth() + 1)} ${String(day.getFullYear()).slice(2)}`
        }))

    const marks: Mark[] = series.flatMap((each) => {
        const points = each.values.flatMap((value, index): [number, number][] =>
            value === null ? [] : [[x[index], value]]
        )
        const line: Mark = { kind: "line", points, colour: each.colour, dashed: each.dashed }
        return each.filled ? [{ kind: "area", points, colour: each.colour, base: Math.max(0, y[0]) }, line] : [line]
    })

    return (
        <>
            <div className="health-legend finance-legend">
                {series.map((each) => (
                    <span key={each.name}>
                        <span
                            className="finance-legend-swatch"
                            style={{ background: each.colour }}
                            aria-hidden="true"
                        />
                        {each.name}
                    </span>
                ))}
            </div>
            <Plot
                label={label}
                height={240}
                x={[x[0], x[x.length - 1]]}
                y={y}
                xTicks={xTicks}
                yTicks={niceTicks(y[0], y[1], 4, formatAxis)}
                marks={marks}
                pick={(at) => {
                    const index = x.reduce(
                        (best, day, i) => (Math.abs(day - at) < Math.abs(x[best] - at) ? i : best),
                        0
                    )
                    return {
                        x: x[index],
                        content: (
                            <>
                                <strong>
                                    {formatDayShort(days[index])} {days[index].slice(0, 4)}
                                </strong>
                                {series.map((each) => {
                                    const value = each.values[index]
                                    return value === null ? null : (
                                        <div key={each.name}>
                                            {each.name}: {format(value)}
                                        </div>
                                    )
                                })}
                            </>
                        )
                    }
                }}
            />
        </>
    )
}
