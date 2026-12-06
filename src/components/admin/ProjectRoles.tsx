import { Project, ProjectRoles as Roles, UserRole } from "../../roles"
import RoleSelect from "./RoleSelect"
import "./RoleSelect.css"

// Each part of the site has a role of its own, so someone can stop running
// the squash group and keep Go Heavier and Finance. Undefined is the
// account's own role, which only decides who manages users.
const ROWS: { project?: Project; label: string; hint: string; options?: UserRole[] }[] = [
    { label: "Account", hint: "Managing users" },
    { project: "go-heavier", label: "Go Heavier", hint: "Admin-only for now" },
    { project: "finance", label: "Finance", hint: "Admin-only" },
    // Being in the group is having a player, not a role, so all there is to
    // choose is whether they run it
    { project: "squash", label: "Squash", hint: "An admin runs the group", options: ["guest", "admin"] }
]

interface Props {
    role: UserRole
    roles: Roles | undefined
    onChange: (role: UserRole, project?: Project) => void
}

export default function ProjectRoles({ role, roles, onChange }: Props) {
    return (
        <div className="project-roles">
            {ROWS.map(({ project, label, hint, options }) => (
                <div key={label} className="project-role">
                    <div className="project-role-label">
                        <span>{label}</span>
                        <span className="project-role-hint">{hint}</span>
                    </div>
                    <RoleSelect
                        value={project ? roles?.[project] ?? "guest" : role}
                        options={options}
                        onChange={(next) => onChange(next, project)}
                    />
                </div>
            ))}
        </div>
    )
}
