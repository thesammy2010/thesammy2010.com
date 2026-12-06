import { UserRole } from "../../roles"
import "./RoleSelect.css"

// Squash access comes from being added as a player, not a role, so the old
// squash role is only shown for a user who still has it
const ROLE_OPTIONS: UserRole[] = ["guest", "viewer", "editor", "admin"]

interface Props {
    value: UserRole
    onChange: (role: UserRole) => void
    // The roles to offer, when not all of them mean something
    options?: UserRole[]
}

export default function RoleSelect({ value, onChange, options: offered = ROLE_OPTIONS }: Props) {
    const options: UserRole[] = value === "squash" ? ["guest", "squash", ...offered.slice(1)] : offered
    return (
        <div className="role-select" role="radiogroup">
            {options.map((role) => (
                <button
                    key={role}
                    type="button"
                    role="radio"
                    aria-checked={value === role}
                    className={`role-pill role-pill-${role} ${value === role ? "selected" : ""}`}
                    onClick={() => onChange(role)}
                >
                    {role}
                </button>
            ))}
        </div>
    )
}
