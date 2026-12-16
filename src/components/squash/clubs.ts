// A club's link on whichever copy of this website is open, so one made
// locally opens locally. The API's `url` is the same, for the app to share.
export function clubLink(code: string, origin: string = window.location.origin): string {
    return `${origin}/squash/clubs/join/${code}`
}
