import React from "react"

import { Figure, FigureRow } from "./api"

// A figure's tone as a class; neutral, or one the website doesn't know, as none
export function toneClass(tone: Figure["tone"]): string {
    return tone === "win" ? "squash-tone-win" : tone === "loss" ? "squash-tone-loss" : ""
}

// Rows of figures from the API as a table, the first row's labels as the
// headings, drawn as they come so the API can change them (its ADR 0018)
export default function FigureTable({ rows }: { rows: FigureRow[] }) {
    const headings = rows[0]?.figures ?? []
    if (headings.length === 0) return null
    return (
        <table className="squash-figure-table">
            <thead>
                <tr>
                    <th aria-hidden="true" />
                    {headings.map((figure) => (
                        <th key={figure.key} scope="col">
                            {figure.label}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.key}>
                        <th scope="row">{row.label}</th>
                        {row.figures.map((figure) => (
                            <td key={figure.key} title={figure.detail ?? undefined}>
                                {figure.value}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    )
}
