import { SQUASH_URL } from "../configs"

// Where a page that moved to the squash site now lives, keeping the query
// and the fragment: a /squash page is its path without /squash, and the
// app's own pages (/privacy, /support, /how2squash/) keep theirs.
export function squashUrlFor(pathname: string, search: string, hash: string, base: string = SQUASH_URL): string {
    const rest = pathname.replace(/^\/squash(?=\/|$)/, "") || "/"
    return `${base}${rest}${search}${hash}`
}
