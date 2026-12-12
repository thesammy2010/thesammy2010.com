import React, { useEffect, useState } from "react"

import "./Progress.css"

// An image that opens full size when clicked, over the page; a click
// anywhere or Escape closes it. Mirrors the app's ImageViewer.
export default function ZoomableImage({ src, alt }: { src: string; alt: string }) {
    const [open, setOpen] = useState(false)

    useEffect(() => {
        if (!open) {
            return
        }
        const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
        window.addEventListener("keydown", close)
        return () => window.removeEventListener("keydown", close)
    }, [open])

    return (
        <>
            <img
                src={src}
                alt={alt}
                className="image-zoomable"
                role="button"
                tabIndex={0}
                title="Show full size"
                onClick={(e) => {
                    // Inside a card that's a link, only the image opens.
                    e.stopPropagation()
                    setOpen(true)
                }}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        e.stopPropagation()
                        setOpen(true)
                    }
                }}
            />
            {open && (
                <div
                    className="image-viewer"
                    role="dialog"
                    aria-label={alt}
                    onClick={(e) => {
                        e.stopPropagation()
                        setOpen(false)
                    }}
                >
                    <img src={src} alt={alt} />
                    <p>{alt}</p>
                </div>
            )}
        </>
    )
}
