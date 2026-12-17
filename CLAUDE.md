# thesammy2010.com

The website at https://thesammy2010.com: a Create React App (TypeScript) app
deployed to GitHub Pages. It has Go Heavier, Finance and admin pages, and the
squash group's pages under `/squash`. All of them talk to
`api.thesammy2010.com` (`../api.thesammy2010.com`).

## Commands

- `npm start` runs it locally, calling `REACT_APP_API_URL`.
  `.env.development` sets that to `http://localhost:8000`, but the gitignored
  `.env.development.local`, where it exists, overrides it. That file serves
  the site over https at https://local.thesammy2010.com:3000 (the name Sign in
  with Apple needs, with mkcert's certificate in `.cert/`) and calls the API
  at https://local.thesammy2010.com:8443, so run the API there too (see its
  CLAUDE.md). Plain http://127.0.0.1:3000 then gets an empty reply.
  `.env.production` has the real API.
- `CI=true npm test` runs the tests once (Jest via react-scripts).
- `npx tsc --noEmit` type-checks the code.
- Husky's pre-commit hook runs lint-staged. Prettier is set to parse
  everything as TypeScript, so a new Markdown file needs adding to
  `.prettierignore`, as README.md and this file are.
- Deploys go to GitHub Pages (`.github/workflows/gh-pages.yml`). Don't
  deploy unless asked. Pages served from outside the site, such as `/support`
  and `/privacy` for the App Store, get their own `index.html` in the build
  (`scripts/static-routes.sh`, run as `postbuild`) so they answer 200 rather
  than going through `404.html`. Add a route there to give it one too.
- `/how2squash/` is How2Squash's page for search engines and anyone
  searching for the app: plain HTML in `public/how2squash/index.html`, not
  React, so crawlers read it as it is, with the App Store link and Safari's
  app banner. Keep it in step with the App Store listing (name "How2Squash:
  Squash Tracker", subtitle "Friends score live on Watch"), leading with
  both players scoring from their own watch. `public/sitemap.xml` lists it.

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

## Squash (`/squash`)

- Routes are in `src/App.tsx`, pages in `src/pages/squash/`, and components
  and logic in `src/components/squash/`.
- `components/squash/api.ts` has the types that mirror the API's
  `src/schemas/squash`, and every squash request. Keep it in step with the
  API and with How2Squash's `SharedSquash/SquashModels.swift`.
- The scoring rules kept here (`gameWinner`, `scoreProblem` in `format.ts`,
  `serviceBox` in `serve.ts`) are checked against the API's own by
  `scoringScenarios.test.ts`, from `components/squash/__fixtures__/squash_scoring.json`
  (API ADR 0019). Don't edit that file here: the API writes it, and its
  `scripts/sync_scoring_scenarios.sh` copies it in.
- `components/squash/config.ts` is the API's `GET /squash/config` (API ADR
  0017), read once a page load and kept in localStorage. Numbers a rule
  depends on come from its hooks, with the website's own as the fallback,
  as `useRatingSettledAfter` does for `RATING_SETTLED_AFTER`.
- Home's figures come from the API's `/squash/players/me/summary` (API ADR
  0018): its streak in the tiles and its rows of figures drawn by
  `FigureTable`, the first row's labels as headings. The figures worked out
  here (`formFor`, the 30-day count) are only the fallback for an API from
  before.
- Limits (`/squash/limits`, `pages/squash/Limits.tsx`, in the nav for admins only) lists each signed-in player's
  daily limits on games and guests and how much of them they've used, to
  raise them for someone who's asked support. Players never see their
  limits; reaching one is a 400 whose message the forms show.
- A match's sides are drawn through `--squash-side-1`/`-2` (and `-soft`),
  blue and orange unless the API gives `side1_colour`/`side2_colour` from
  the players' choices (`ColourPreference`). Anything showing one match
  sets them with `sideColourStyle(match)` or `withColours` from
  `colours.tsx`; each colour's shade is `--squash-colour-<name>` in
  `Squash.css`.
- A completed match only counts towards records once both sides have
  confirmed its result (`confirmation` on the match). Anything the site
  works out itself from matches filters with `counts()` in `api.ts`, as the
  API's own figures do. `ConfirmResult` on a match page confirms or disputes
  it, and Home lists `resultsToConfirm`.
- Achievements come whole from the API, title and all, shown on a player's
  page (`AchievementsCard`), with pictures by id in `achievements.ts`
  (mirroring How2Squash's `SquashAchievement.symbol`; an unknown one gets a
  star). A secret one is titled "Secret" until earned.
  `/squash/achievements/compare` (`pages/squash/Achievements.tsx`) puts
  players side by side: `?players=` you and a friend, or none for you and
  all your friends. `ShareResult` tells the API of a finished share
  (`recordShare`) for the Show-off achievement.
- Friends are `/squash/friends` (`pages/squash/Friends.tsx`) and invite
  links `/squash/invite/:code` (`Invite.tsx`), which offer Open in
  How2Squash (`how2squash://invite/<code>`, as a universal link tapped on
  its own page stays in the browser) and also say where to get
  the app (`GET_APP_URL` in `components/squash/friends.ts`, How2Squash on
  the App Store; `REACT_APP_SQUASH_GET_APP_URL`
  replaces it). `public/.well-known/apple-app-site-association` lets the
  app open those links, and `/squash/claim/*`, itself; Pages serves it because the deploy adds
  `.nojekyll`. Friends don't change what's shown until the API's 2.0.0.
  The Friends page also has Show me to everyone (`is_public`), Find
  players (public ones) and Blocked; `BlockPlayer` is on others' player
  pages. Blocking ends a friendship and stops requests either way.
- Guests (players with no `user_id`): the match form's "Add a guest…"
  (`squashApi.addGuest`), `GuestTools` on a guest's page (invite to claim,
  and Merge for admins), and `/squash/claim/:code` (`Claim.tsx`), open to
  anyone signed in, member or not. A match with one has `has_guest` and
  never counts.
- Once the API's `SQUASH_FRIENDS_ENFORCED` is on (players then carry
  `is_friend`, null before): a match player can have no id (`masked`),
  named with `playerName`/`A_PLAYER` in `format.ts`; the match form offers
  only you, friends and guests; the Friends page suggests friends of friends;
  and someone not in the group joins through an invite (`JoinThrough` in
  `Invite.tsx`, the API's `/invites/{code}/join`).
- Clubs (the API's ADRs 0023 and 0024) are `/squash/clubs` (`Clubs.tsx`:
  invitations, your clubs, Start a club), a club's page
  `/squash/clubs/:id` (`Club.tsx`: its ladder, matches and members, and for
  its managers inviting, the link, roles and archiving) and its link
  `/squash/clubs/join/:code` (`ClubJoin.tsx`, which also lets someone not
  yet in the group in). The match form's Club picker offers only the club's
  members and no guests; an edit sends `club_id` only when it's changed
  here, so the API keeps a club the caller can't see. Club links aren't in
  `apple-app-site-association`, so the app opens them (from How2Squash #110).
- Invite and claim links are read with `linkCode` (`friends.ts`), and
  routed with a trailing `/*`, so one with a shared message glued on after
  a space, slashes and all, still finds its code.
- Someone new (`name_chosen` false on their player) gets `ChooseName` in
  place of any squash page (`SquashPage`) until they save a name.
- The Players tab (everyone in the group) is for admins only; players
  get Friends, and a player's page links back there.
- Access comes from `GET /squash/players/me` (`useSquashAccess`), not from
  roles. Squash is for players, plus squash admins who don't play.
- Roles are per project (`roles` on `GET /users`, read in `roles.ts`): a
  route's role is the caller's in the project its path starts with
  (`go-heavier`, `finance`, `squash`), or the account's, which only manages
  users. A squash admin is `useIsAdmin("squash")`; bare `useIsAdmin()` is
  the account's. The admin pages set each one (`ProjectRoles.tsx`).
- Scoring live (`LiveScorer.tsx`) sends each rally against the match's
  `version`. A 409 comes back as `StaleMatchError` carrying the current match.
- Game/match rules (`format.ts`) mirror the API's
  `src/resolvers/squash/scoring.py` and `matches.py`. Change them together.
  Sides take turns to serve first in each game, from the API's spin of the
  racket.
- The service box comes from the API (`serving_box`, `can_choose_box`), so
  the website, phone and watch show the same one, and Switch box sends
  `PUT .../box` (`squashApi.chooseBox`). `serve.ts` works it out locally only
  for an API from before, or a side picked here to serve first that the API
  doesn't have serving, and mirrors the app's `SquashServiceBox.swift`.
- Rally times come from the API without a zone, in UTC: read them with
  `apiTime` (`format.ts`), not `Date.parse`. A game's rally table has a Fix
  button per rally (`RallyTimeFix`) for whoever can change the match.
- The site follows the app's look for stats: figures as rings
  (`StatRings.tsx`, compared with yours on someone else's page, or the
  opponent's on a rivalry, `/squash/players/:id/vs/:opponentId`), a
  Momentum / Point by point switch (`RallyGraph.tsx`), the rally table
  centred and shaded for who won each point, with each rally's time, and an
  Overall card for the match (`MatchOverall.tsx`). Keep them in step with
  How2Squash's `StatTiles`, `RivalryView`, `RallyChart` and
  `MatchOverallSection`.
- The API gives a player's `email` only to that player and to admins, and
  null to anyone else, so anything that shows or searches by it is for
  admins only, as the players list's sign-in labels and search are.
- Advanced tracking (`advanced_tracking`, once `tracks_box`, read with
  `advancedTracking()` in `format.ts`) is whether a match follows the service
  box and the referee's calls. Without it, `LiveScorer` shows neither. Send
  both names, so an API from before still takes it.
- Only an admin can delete a match whose result is confirmed, so Delete
  isn't offered to anyone else.
- Simple view (`simple.ts`, in the menu, kept in localStorage) hides the
  graphs, rally tables and point by point figures, and is offered once
  after someone's first finished match (`SimpleViewOffer`). Put new
  detailed figures behind it. Results in a word is app-only, as it needs
  Apple Intelligence.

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
