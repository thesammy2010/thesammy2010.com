import React from "react"
import { GoogleOAuthProvider } from "@react-oauth/google"
import "./App.css"

import NavBar from "./components/NavBar"
import SquashRedirect from "./components/SquashRedirect"
import Home from "./pages/Home"
import About from "./pages/About"
import NotFound from "./pages/NotFound"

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
import Users from "./pages/admin/Users"
import Finance from "./pages/Finance"
import Transactions from "./pages/finance/Transactions"
import TransactionDetail from "./pages/finance/TransactionDetail"
import Insights from "./pages/finance/Insights"
import Budgets from "./pages/finance/Budgets"
import Manage from "./pages/finance/Manage"
import Recurring from "./pages/finance/Recurring"
import Merchants from "./pages/finance/Merchants"
import NetWorth from "./pages/finance/NetWorth"
import UpdateBalances from "./pages/finance/UpdateBalances"
import AccountDetail from "./pages/finance/AccountDetail"
import { GOOGLE_CLIENT_ID } from "./configs"

const App: React.FC = () => {
    return (
        <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <div>
                <BrowserRouter>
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
                        <Route path="/finance/net-worth" element={<NetWorth />} />
                        <Route path="/finance/net-worth/update" element={<UpdateBalances />} />
                        <Route path="/finance/net-worth/accounts/:id" element={<AccountDetail />} />
                        {/* Squash moved to squash.thesammy2010.com, so its old links go on there */}
                        <Route path="/squash/*" element={<SquashRedirect />} />
                        <Route path="/about" element={<About />} />
                        {/* How2Squash's own pages moved there too */}
                        <Route path="/privacy" element={<SquashRedirect />} />
                        <Route path="/support" element={<SquashRedirect />} />
                        <Route path="/how2squash/*" element={<SquashRedirect />} />
                        <Route path="/admin" element={<Admin />} />
                        <Route path="/admin/provision" element={<ProvisionUser />} />
                        <Route path="/admin/users" element={<Users />} />
                        <Route path="/admin/squash-requests" element={<SquashRedirect path="/squash/requests" />} />
                        <Route path="*" element={<NotFound />} />
                    </Routes>
                </BrowserRouter>
            </div>
            <div></div>
        </GoogleOAuthProvider>
    )
}

export default App
