import React, { lazy, Suspense } from "react"
import { GoogleOAuthProvider } from "@react-oauth/google"
import "./App.css"

import NavBar from "./components/NavBar"
import PageHead from "./components/PageHead"
import Home from "./pages/Home"
import About from "./pages/About"
import NotFound from "./pages/NotFound"
import Privacy from "./pages/Privacy"
import Support from "./pages/Support"

import { BrowserRouter, Routes, Route } from "react-router-dom"
import GoHeavier from "./pages/GoHeavier"
import Locations from "./pages/go_heavier/Locations"
import LocationDetail from "./pages/go_heavier/LocationDetail"
import Exercises from "./pages/go_heavier/Exercises"
import ExerciseDetail from "./pages/go_heavier/ExerciseDetail"
import Sessions from "./pages/go_heavier/Sessions"
import Stats from "./pages/go_heavier/Stats"
import SessionDetail from "./pages/go_heavier/SessionDetail"
import Workouts from "./pages/go_heavier/Workouts"
import Import from "./pages/go_heavier/Import"
import Health from "./pages/go_heavier/Health"
import SleepNight from "./pages/go_heavier/SleepNight"
import HealthWorkout from "./pages/go_heavier/HealthWorkout"
import SessionEffort from "./pages/go_heavier/SessionEffort"
import EffortTrends from "./pages/go_heavier/EffortTrends"
import Admin from "./pages/Admin"
import ProvisionUser from "./pages/admin/ProvisionUser"
import SquashRequests from "./pages/admin/SquashRequests"
import Users from "./pages/admin/Users"
import Finance from "./pages/Finance"
import Transactions from "./pages/finance/Transactions"
import TransactionDetail from "./pages/finance/TransactionDetail"
import Insights from "./pages/finance/Insights"
import Budgets from "./pages/finance/Budgets"
import Manage from "./pages/finance/Manage"
import Recurring from "./pages/finance/Recurring"
import Merchants from "./pages/finance/Merchants"
import Squash from "./pages/Squash"
import MatchDetail from "./pages/squash/MatchDetail"
import GameDetail from "./pages/squash/GameDetail"
import SquashGames from "./pages/squash/Games"
import SquashFeedback from "./pages/squash/Feedback"
import SquashLimits from "./pages/squash/Limits"
import SquashFriends from "./pages/squash/Friends"
import SquashClubs from "./pages/squash/Clubs"
import SquashClub from "./pages/squash/Club"
import SquashClubJoin from "./pages/squash/ClubJoin"
import SquashInvite from "./pages/squash/Invite"
import SquashClaim from "./pages/squash/Claim"
import SquashHome from "./pages/squash/Home"
import SquashHowItWorks from "./pages/squash/HowItWorks"
import SquashPlayers from "./pages/squash/Players"
import PlayerDetail from "./pages/squash/PlayerDetail"
import Rivalry from "./pages/squash/Rivalry"
import CompareAchievements from "./pages/squash/Achievements"
import SquashStats from "./pages/squash/Stats"
import { GOOGLE_CLIENT_ID } from "./configs"

// Loaded when it's opened: its formulas need KaTeX, too big to make every
// visitor download
const HowEloWorks = lazy(() => import("./pages/squash/HowEloWorks"))

const App: React.FC = () => {
    return (
        <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <div>
                <BrowserRouter>
                    <PageHead />
                    <NavBar />
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/go-heavier" element={<GoHeavier />} />
                        <Route path="/go-heavier/locations" element={<Locations />} />
                        <Route path="/go-heavier/locations/:id" element={<LocationDetail />} />
                        <Route path="/go-heavier/exercises" element={<Exercises />} />
                        <Route path="/go-heavier/exercises/:id" element={<ExerciseDetail />} />
                        <Route path="/go-heavier/sessions" element={<Sessions />} />
                        <Route path="/go-heavier/stats" element={<Stats />} />
                        <Route path="/go-heavier/sessions/:id" element={<SessionDetail />} />
                        <Route path="/go-heavier/workouts" element={<Workouts />} />
                        <Route path="/go-heavier/import" element={<Import />} />
                        <Route path="/go-heavier/health" element={<Health />} />
                        <Route path="/go-heavier/health/sleep/:date" element={<SleepNight />} />
                        <Route path="/go-heavier/health/workouts/:id" element={<HealthWorkout />} />
                        <Route path="/go-heavier/sessions/:id/effort" element={<SessionEffort />} />
                        <Route path="/go-heavier/effort" element={<EffortTrends />} />
                        <Route path="/finance" element={<Finance />} />
                        <Route path="/finance/transactions" element={<Transactions />} />
                        <Route path="/finance/transactions/:id" element={<TransactionDetail />} />
                        <Route path="/finance/insights" element={<Insights />} />
                        <Route path="/finance/budgets" element={<Budgets />} />
                        <Route path="/finance/manage" element={<Manage />} />
                        <Route path="/finance/recurring" element={<Recurring />} />
                        <Route path="/finance/merchants" element={<Merchants />} />
                        <Route path="/squash" element={<SquashHome />} />
                        <Route path="/squash/matches" element={<Squash />} />
                        <Route path="/squash/games" element={<SquashGames />} />
                        <Route path="/squash/feedback" element={<SquashFeedback />} />
                        <Route path="/squash/limits" element={<SquashLimits />} />
                        <Route path="/squash/friends" element={<SquashFriends />} />
                        <Route path="/squash/clubs" element={<SquashClubs />} />
                        <Route path="/squash/clubs/join/:code/*" element={<SquashClubJoin />} />
                        <Route path="/squash/clubs/:id" element={<SquashClub />} />
                        {/* With /* too, for a link with a message stuck on that has slashes in it */}
                        <Route path="/squash/invite/:code/*" element={<SquashInvite />} />
                        <Route path="/squash/claim/:code/*" element={<SquashClaim />} />
                        <Route
                            path="/squash/elo"
                            element={
                                <Suspense fallback={null}>
                                    <HowEloWorks />
                                </Suspense>
                            }
                        />
                        <Route path="/squash/how" element={<SquashHowItWorks />} />
                        <Route path="/squash/matches/:id" element={<MatchDetail />} />
                        <Route path="/squash/matches/:id/games/:number" element={<GameDetail />} />
                        <Route path="/squash/players" element={<SquashPlayers />} />
                        <Route path="/squash/players/:id" element={<PlayerDetail />} />
                        <Route path="/squash/players/:id/vs/:opponentId" element={<Rivalry />} />
                        <Route path="/squash/stats" element={<SquashStats />} />
                        <Route path="/squash/achievements/compare" element={<CompareAchievements />} />
                        <Route path="/about" element={<About />} />
                        <Route path="/privacy" element={<Privacy />} />
                        <Route path="/support" element={<Support />} />
                        <Route path="/admin" element={<Admin />} />
                        <Route path="/admin/provision" element={<ProvisionUser />} />
                        <Route path="/admin/users" element={<Users />} />
                        <Route path="/admin/squash-requests" element={<SquashRequests />} />
                        <Route path="*" element={<NotFound />} />
                    </Routes>
                </BrowserRouter>
            </div>
            <div></div>
        </GoogleOAuthProvider>
    )
}

export default App
