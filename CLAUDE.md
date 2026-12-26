# thesammy2010.com

The website at https://thesammy2010.com: a Create React App (TypeScript) app
deployed to GitHub Pages. It has Go Heavier, Finance and admin pages, and
How2Squash's public pages; the squash group's own pages moved to
squash.thesammy2010.com. All of them talk to
`api.thesammy2010.com` (`../api.thesammy2010.com`).

## Commands

- `npm start` runs it locally, calling `REACT_APP_API_URL`.
  `.env.development` sets that to `http://localhost:8000`, but the gitignored
  `.env.development.local`, where it exists, overrides it. That file serves
  the site over https at https://local.thesammy2010.com:3000 (the name Sign in
  with Apple needs, with mkcert's certificate in `.cert/`) and calls the API
  at https://local.thesammy2010.com:8443, so run the API there too (see its
  CLAUDE.md). Plain http://127.0.0.1:3000 then gets an empty reply. With
  the squash site on :3000, set `PORT = 3001` there to run both.
  `.env.production` has the real API.
- `CI=true npm test` runs the tests once (Jest via react-scripts).
- `npx tsc --noEmit` type-checks the code.
- Husky's pre-commit hook runs lint-staged. Prettier is set to parse
  everything as TypeScript, so a new Markdown file needs adding to
  `.prettierignore`, as README.md and this file are.
- Deploys go to GitHub Pages (`.github/workflows/gh-pages.yml`). Don't
  deploy unless asked. Pages linked from outside the site, such as `/squash`, get their own `index.html` in the build
  (`scripts/static-routes.sh`, run as `postbuild`) so they answer 200 rather
  than going through `404.html`. Add a route there to give it one too.
- How2Squash's public pages (`/how2squash/`, `/privacy`, `/support`) moved
  to squash.thesammy2010.com with the rest of squash, and redirect there.

## Finance (`/finance`)

- Pages in `src/pages/finance/` (the overview is `src/pages/Finance.tsx`),
  requests and types in `components/finance/api.ts`. Every route is
  admin-only. Keep it in step with the TheSammy2010 iOS app's
  `Features/Finance`.
- Recurring (`/finance/recurring`) plans a month's recurring spends from an
  earlier month's (`recurring.ts`, mirroring the app's `RecurringPlan.swift`),
  and Tidy up merchants (`/finance/merchants`, from Manage) suggests
  merchants to merge (`merchantDuplicates.ts`, mirroring
  `MerchantDuplicates.swift`) by the API's `POST /merchants/{id}/merge`.
- Net worth (`/finance/net-worth`, the API's ADR 0041) shows accounts and
  what they come to, all of it the API's sums, with Update balances
  (`/update`) to fill in several at once and a page an account
  (`/accounts/:id`). Debts are typed as what's owed and sent negative
  (`flipIfOwed` in `netWorth.ts`). A property's page has charts of how it's
  done and its rent (`PropertyHistory.tsx`, the API's ADR 0043). The nav leaves it out for an API from
  before it.

## Squash

- How2Squash's website moved to its own repo and domain,
  `../squash.thesammy2010.com` at https://squash.thesammy2010.com, in
  December 2026 (the API's ADR 0031). `/squash/*` here redirects to the same
  path there without `/squash`: Cloudflare does it in production (the
  `terraform` repo), and `SquashRedirect` (`components/squashLinks.ts`) for
  wherever that doesn't run. The nav, About and the admin dashboard link
  there with `SQUASH_URL` (`configs.ts`).
- Links already shared, and those the apps and the API still make, are on
  thesammy2010.com/squash, so `public/.well-known/apple-app-site-association`
  stays here for the iPhone app to open them, as does `squash` in
  `scripts/static-routes.sh`.
- `/how2squash/`, `/support` and `/privacy` moved too, keeping their paths
  there; the About page links to them. The App Store's links to them here
  redirect.

## Roles

- Roles are per project (`roles` on `GET /users`, read in `roles.ts`, the
  API's ADR 0034): a route's role is the caller's in the project its path
  starts with (`go-heavier`, `finance`, `squash`), or the account's, which
  only manages users. A project's admin is `useIsAdmin("squash")` and the
  like; bare `useIsAdmin()` is the account's. The admin pages set each one
  (`ProjectRoles.tsx`), and the dashboard links a squash admin to the
  squash site's requests.

## Go Heavier (`/go-heavier`)

- Pages in `src/pages/go_heavier/` (the dashboard is `src/pages/GoHeavier.tsx`),
  components and logic in `src/components/go_heavier/`. Keep it in step
  with the TheSammy2010 iOS app's `Features/GoHeavier`, `Health` and
  `Effort`.
- Health (`/go-heavier/health`, with `/sleep/:date` and `/workouts/:id`)
  reads back what the app sends from Apple Health (`health.ts`, the API's
  `/go-heavier/health`, admin-only), so the nav shows it only to those who
  can read it. Session pages show the workout and the night before
  (`SessionHealthCards`).
- Effort (`/go-heavier/sessions/:id/effort`, and Effort over time at
  `/go-heavier/effort`) works out each set's heart rate in `effort.ts`,
  which mirrors the app's `SetEffort.swift`, `SessionLoad.swift` and
  `EffortHistory.swift`; change them together. Sets carry `started_at` and
  `completed_at` from the app's Start and End buttons. The max heart rate
  set by hand is kept in localStorage (`effort.maxHeartRate`).
- Charts are drawn with `Plot.tsx`; Health colours are the `--health-*`
  tokens in `theme.css`.
- `progress.ts` mirrors the app's `TrainingHistory.swift`,
  `WorkoutSuggestion.swift` and `HeartRateCompareCard.swift`; change them
  together. From it: the dashboard's Suggested next and Recent records
  (`TrainingInsights`), a session's PR marks and average rest, last time's
  sets and would-be records in the logging form, and the effort page's
  Compare heart rate (`HeartCompareCard`). Each loads every set in the
  background and leaves itself out if that fails.
- An exercise's `bipedal` means both sides of the body at once (the API's
  `ExerciseRequest`), shown as bilateral.

## Conventions

- Colours come from `src/theme.css`, with a light and a dark value each,
  so the site works in dark mode. The page follows the device, or the
  toggle in the top bar (`src/theme.ts`, kept in localStorage and set as
  `data-theme` on `<html>`). A new colour needs a token there rather than a
  hex value in a stylesheet.

- Comments are plain English sentences explaining why, at the density of the
  file around them. Pure logic sits in `.ts` files beside a `.test.ts`.
- Commit messages and PR titles are short imperative sentences. Work on a
  `leop/<topic>` branch and merge by PR.
- Update this file when the commands, layout or API contract change.
