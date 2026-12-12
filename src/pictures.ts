import { API_URL } from "./configs"

// A picture's address: one uploaded to the API (a squash player's, an
// exercise's) is a path on the API, anything else is already in full.
export function pictureSrc(picture: string | null | undefined): string | null {
    if (!picture) {
        return null
    }
    return /^https?:\/\//.test(picture) ? picture : `${API_URL}${picture}`
}

// Whether a picture is one uploaded to the API, rather than a link, which
// an edit leaves as it is when sent nothing in its place.
export function isUploaded(picture: string | null | undefined): boolean {
    return picture?.startsWith("/") ?? false
}
