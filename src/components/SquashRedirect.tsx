import { useEffect } from "react"
import { useLocation } from "react-router-dom"

import { squashUrlFor } from "./squashLinks"

// An old /squash link, sent on to the same page on the squash site. In
// production Cloudflare redirects these before they get here (the terraform
// repo's redirect rule); this is for wherever it doesn't, such as locally.
export default function SquashRedirect({ path }: { path?: string }) {
    const location = useLocation()
    useEffect(() => {
        window.location.replace(squashUrlFor(path ?? location.pathname, location.search, location.hash))
    }, [path, location])
    return null
}
