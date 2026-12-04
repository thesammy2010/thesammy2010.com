import { useEffect } from "react"
import { useLocation } from "react-router-dom"

const SITE = "TheSammy2010"

const isSquash = (pathname: string) => pathname === "/squash" || pathname.startsWith("/squash/")

// The tab's title for a path: the squash pages are How2Squash's, as the app's
// web side, and everything else is the site's.
export function titleFor(pathname: string): string {
    return isSquash(pathname) ? "How2Squash" : SITE
}

// How2Squash's app icon, at the sizes a tab and a home screen want
const SQUASH_ICONS: Record<string, string> = {
    icon: "/icons/how2squash-32.png",
    "apple-touch-icon": "/icons/how2squash-180.png"
}

// Points each of index.html's icons at How2Squash's on a squash page, and
// back at the site's own elsewhere, keeping the site's in the link itself.
function setIcons(squash: boolean) {
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((link) => {
        if (link.dataset.siteHref === undefined) {
            link.dataset.siteHref = link.getAttribute("href") ?? ""
            link.dataset.siteType = link.type
        }
        link.setAttribute("href", squash ? SQUASH_ICONS[link.rel] : link.dataset.siteHref)
        // The site's .ico is told apart from its PNGs by its type
        link.type = squash ? "image/png" : link.dataset.siteType ?? ""
    })
}

const SQUASH_DESCRIPTION =
    "How2Squash: track squash with your friends. You and your opponent each score from your own Apple Watch, kept in step live."

// Sets a <meta name=...>, adding it if index.html hasn't one, or takes it
// away with no content.
function setMeta(name: string, content: string | null) {
    let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
    if (content === null) {
        meta?.remove()
        return
    }
    if (!meta) {
        meta = document.createElement("meta")
        meta.name = name
        document.head.appendChild(meta)
    }
    meta.content = content
}

// The site's own description, as index.html has it, kept to put back.
let siteDescription: string | null = null

// Keeps the tab's title and icon in step with the page, on every route change.
export default function PageHead() {
    const { pathname } = useLocation()
    const squash = isSquash(pathname)
    useEffect(() => {
        document.title = titleFor(pathname)
    }, [pathname])
    useEffect(() => {
        setIcons(squash)
        // What search engines show for a squash page, and Safari's banner
        // offering the app
        if (siteDescription === null) {
            siteDescription = document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? ""
        }
        setMeta("description", squash ? SQUASH_DESCRIPTION : siteDescription)
        setMeta("apple-itunes-app", squash ? "app-id=6837332334" : null)
    }, [squash])
    return null
}
