import { SQUASH_URL } from "../configs"

// Where an old /squash link now lives: the same page on the squash site,
// which is the path without /squash, keeping the query and the fragment.
export function squashUrlFor(pathname: string, search: string, hash: string, base: string = SQUASH_URL): string {
    const rest = pathname.replace(/^\/squash(?=\/|$)/, "") || "/"
    return `${base}${rest}${search}${hash}`
}
