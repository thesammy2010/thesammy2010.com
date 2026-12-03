import React from "react"

import { GET_APP_URL } from "./friends"

// Apple's own "Download on the App Store" badge, served from public/ rather
// than Apple's servers so visitors' browsers don't contact Apple. Apple asks
// that it's shown unaltered and at least 40 pixels high.
export default function AppStoreBadge() {
    return (
        <a className="squash-app-store-badge" href={GET_APP_URL} target="_blank" rel="noreferrer">
            <img src="/badges/download-on-the-app-store.svg" alt="Download on the App Store" height={40} />
        </a>
    )
}
