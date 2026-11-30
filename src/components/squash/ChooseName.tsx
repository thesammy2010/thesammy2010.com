import { FormEvent, useState } from "react"

import { Player, recheckSquashAccess, squashApi } from "./api"

// Asked of someone new before any squash page: the name the group sees them
// by, starting from the one they were given, such as their account's.
// Saving it, even unchanged, counts as choosing it.
export default function ChooseName({ me }: { me: Player }) {
    const [name, setName] = useState(me.name)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const trimmed = name.trim()

    const save = async (event: FormEvent) => {
        event.preventDefault()
        if (!trimmed) {
            return
        }
        setSaving(true)
        setError(null)
        try {
            await squashApi.setMyPreferences({ name: trimmed })
            recheckSquashAccess()
        } catch (err) {
            setError((err as Error).message)
            setSaving(false)
        }
    }

    return (
        <form className="squash-card squash-choose-name" onSubmit={save}>
            <h2 className="squash-title">Welcome to How2Squash</h2>
            <label htmlFor="squash-choose-name">What should we call you?</label>
            <input
                id="squash-choose-name"
                className="squash-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={255}
                autoComplete="name"
                autoFocus
            />
            <p className="squash-muted">
                It's how everyone in the group sees you, in every match. You can change it later on your page.
            </p>
            <button type="submit" disabled={saving || !trimmed}>
                {saving ? "Saving..." : "Continue"}
            </button>
            {error && <p className="error-message">{error}</p>}
        </form>
    )
}
