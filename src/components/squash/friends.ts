// Where someone without the app gets it: the public TestFlight link until
// How2Squash is on the App Store. The API gives the same with each invite
// (`get_app_url`), but someone not yet signed in can't ask it.
export const GET_APP_URL = process.env.REACT_APP_SQUASH_GET_APP_URL || "https://testflight.apple.com/join/R9WSaems"

// The invite's link on whichever copy of this website is open, so one made
// locally opens locally. The API's `url` is the same, for the app to share.
export function inviteLink(code: string, origin: string = window.location.origin): string {
    return `${origin}/squash/invite/${code}`
}
