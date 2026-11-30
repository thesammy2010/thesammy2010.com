// Where someone without the app gets it: the public TestFlight link until
// How2Squash is on the App Store. The API gives the same with each invite
// (`get_app_url`), but someone not yet signed in can't ask it.
export const GET_APP_URL = process.env.REACT_APP_SQUASH_GET_APP_URL || "https://testflight.apple.com/join/R9WSaems"

// The invite's link on whichever copy of this website is open, so one made
// locally opens locally. The API's `url` is the same, for the app to share.
export function inviteLink(code: string, origin: string = window.location.origin): string {
    return `${origin}/squash/invite/${code}`
}

// The code at the start of an invite or claim link's last part, leaving out
// anything stuck on after it, as some apps join a shared link and its
// message with only a space. Codes are URL-safe base64, so the first
// character that isn't one ends it.
export function linkCode(part: string): string {
    let decoded = part
    try {
        decoded = decodeURIComponent(part)
    } catch {
        // Left as it came
    }
    return decoded.match(/^[A-Za-z0-9_-]*/)?.[0] ?? ""
}
