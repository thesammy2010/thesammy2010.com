import React, { useState } from "react"

// One thing drawn on a Plot, in data units.
export type Mark =
    | { kind: "line"; points: [number, number][]; colour: string; dashed?: boolean; width?: number }
    // Filled from the line down to `base`.
    | { kind: "area"; points: [number, number][]; colour: string; base: number }
    | { kind: "rect"; x0: number; x1: number; y0: number; y1: number; colour: string; opacity?: number }
    // A bar centred on x, `width` wide in x's units, from y0 to y1.
    | { kind: "bar"; x: number; y0: number; y1: number; colour: string; width: number; opacity?: number }
    | { kind: "dot"; x: number; y: number; colour: string; size?: number; square?: boolean; opacity?: number }
    | { kind: "hline"; y: number; colour: string; dashed?: boolean; label?: string }

export interface Tick {
    value: number
    label: string
}

interface Props {
    marks: Mark[]
    x: [number, number]
    y: [number, number]
    height?: number
    xTicks?: Tick[]
    yTicks?: Tick[]
    // What hovering at an x shows, and where: the nearest thing to it.
    pick?: (x: number) => { x: number; content: React.ReactNode } | null
    label: string
}

// Ticks at round steps across a range, about `count` of them.
export function niceTicks(low: number, high: number, count: number, format: (v: number) => string): Tick[] {
    if (!(high > low)) {
        return [{ value: low, label: format(low) }]
    }
    const raw = (high - low) / count
    const magnitude = 10 ** Math.floor(Math.log10(raw))
    const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw
    const ticks: Tick[] = []
    for (let v = Math.ceil(low / step) * step; v <= high + 1e-9; v += step) {
        ticks.push({ value: v, label: format(Number(v.toFixed(6))) })
    }
    return ticks
}

// From a little under the lowest to a little over the highest, rather than
// from zero, so the changes show.
export function paddedDomain(values: number[], pad = 0.1, fallback: [number, number] = [0, 1]): [number, number] {
    if (!values.length) {
        return fallback
    }
    const low = Math.min(...values)
    const high = Math.max(...values)
    const room = (high - low || Math.abs(high) || 1) * pad
    return [low - room, high + room]
}

/**
 * A small chart, drawn in data units and stretched to fit its box: shapes
 * go in an SVG with preserveAspectRatio="none" (strokes kept at their width),
 * while dots, labels and the tooltip are HTML placed by percentage, so they
 * stay round and legible at any size.
 */
export default function Plot({ marks, x, y, height = 180, xTicks = [], yTicks = [], pick, label }: Props) {
    const [hoverX, setHoverX] = useState<number | null>(null)
    const [x0, x1] = x
    const [y0, y1] = y
    const spanX = x1 - x0 || 1
    const spanY = y1 - y0 || 1
    const left = (v: number) => `${((v - x0) / spanX) * 100}%`
    const top = (v: number) => `${((y1 - v) / spanY) * 100}%`
    // SVG coordinates: x as is, y flipped so up is up.
    const sy = (v: number) => y1 - v
    const picked = pick && hoverX !== null ? pick(hoverX) : null

    const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const box = e.currentTarget.getBoundingClientRect()
        setHoverX(x0 + ((e.clientX - box.left) / box.width) * spanX)
    }

    return (
        <div className="plot">
            {yTicks.length > 0 && (
                <div className="plot-y-axis" style={{ height }} aria-hidden="true">
                    {yTicks.map((t) => (
                        <span key={t.value} style={{ top: top(t.value) }}>
                            {t.label}
                        </span>
                    ))}
                </div>
            )}
            <div className="plot-body">
                <div
                    className="plot-area"
                    style={{ height }}
                    role="img"
                    aria-label={label}
                    onPointerMove={pick ? onMove : undefined}
                    onPointerLeave={() => setHoverX(null)}
                >
                    <svg viewBox={`${x0} 0 ${spanX} ${spanY}`} preserveAspectRatio="none" aria-hidden="true">
                        {yTicks.map((t) => (
                            <line
                                key={t.value}
                                className="plot-grid"
                                x1={x0}
                                x2={x1}
                                y1={sy(t.value)}
                                y2={sy(t.value)}
                            />
                        ))}
                        {marks.map((mark, i) => {
                            switch (mark.kind) {
                                case "rect":
                                    return (
                                        <rect
                                            key={i}
                                            x={Math.min(mark.x0, mark.x1)}
                                            width={Math.abs(mark.x1 - mark.x0)}
                                            y={sy(Math.max(mark.y0, mark.y1))}
                                            height={Math.abs(mark.y1 - mark.y0)}
                                            fill={mark.colour}
                                            opacity={mark.opacity ?? 0.15}
                                        />
                                    )
                                case "bar":
                                    return (
                                        <rect
                                            key={i}
                                            x={mark.x - mark.width / 2}
                                            width={mark.width}
                                            y={sy(Math.max(mark.y0, mark.y1))}
                                            height={Math.abs(mark.y1 - mark.y0)}
                                            fill={mark.colour}
                                            opacity={mark.opacity ?? 1}
                                        />
                                    )
                                case "area":
                                    return mark.points.length ? (
                                        <path
                                            key={i}
                                            d={`M${mark.points[0][0]},${sy(mark.base)} ${mark.points
                                                .map(([px, py]) => `L${px},${sy(py)}`)
                                                .join(" ")} L${mark.points[mark.points.length - 1][0]},${sy(
                                                mark.base
                                            )} Z`}
                                            fill={mark.colour}
                                            opacity={0.18}
                                        />
                                    ) : null
                                case "line":
                                    return (
                                        <path
                                            key={i}
                                            className="plot-line"
                                            d={mark.points
                                                .map(([px, py], j) => `${j ? "L" : "M"}${px},${sy(py)}`)
                                                .join(" ")}
                                            stroke={mark.colour}
                                            strokeWidth={mark.width ?? 2}
                                            strokeDasharray={mark.dashed ? "4 3" : undefined}
                                        />
                                    )
                                case "hline":
                                    return (
                                        <line
                                            key={i}
                                            className="plot-line"
                                            x1={x0}
                                            x2={x1}
                                            y1={sy(mark.y)}
                                            y2={sy(mark.y)}
                                            stroke={mark.colour}
                                            strokeWidth={1}
                                            strokeDasharray={mark.dashed ? "4 3" : undefined}
                                        />
                                    )
                                default:
                                    return null
                            }
                        })}
                        {picked && <line className="plot-crosshair" x1={picked.x} x2={picked.x} y1={0} y2={spanY} />}
                    </svg>
                    {marks.map((mark, i) =>
                        mark.kind === "dot" ? (
                            <span
                                key={i}
                                className={`plot-dot ${mark.square ? "square" : ""}`}
                                style={{
                                    left: left(mark.x),
                                    top: top(mark.y),
                                    background: mark.colour,
                                    width: mark.size ?? 7,
                                    height: mark.size ?? 7,
                                    opacity: mark.opacity ?? 1
                                }}
                            />
                        ) : mark.kind === "hline" && mark.label ? (
                            <span key={i} className="plot-hline-label" style={{ top: top(mark.y), color: mark.colour }}>
                                {mark.label}
                            </span>
                        ) : null
                    )}
                    {picked && (
                        <div
                            className={`plot-tooltip ${(picked.x - x0) / spanX > 0.6 ? "flip" : ""}`}
                            style={{ left: left(picked.x) }}
                            role="status"
                        >
                            {picked.content}
                        </div>
                    )}
                </div>
                {xTicks.length > 0 && (
                    <div className="plot-x-axis" aria-hidden="true">
                        {xTicks.map((t) => (
                            <span key={t.value} style={{ left: left(t.value) }}>
                                {t.label}
                            </span>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
