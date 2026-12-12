import { Route, Routes } from 'react-router-dom'
import { ThemeProvider } from './lib/theme.jsx'
import { SearchProvider } from './lib/search.jsx'
import { AuthProvider } from './lib/auth.jsx'
import { DataProvider } from './lib/data.jsx'
import Layout from './components/Layout.jsx'
import Explore from './pages/Explore.jsx'
import MapPage from './pages/MapPage.jsx'
import GamePage from './pages/GamePage.jsx'
import CourtPage from './pages/CourtPage.jsx'
import Settings from './pages/Settings.jsx'
import NotFound from './pages/NotFound.jsx'
import Login from './pages/Login.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import ParentApproval from './pages/ParentApproval.jsx'
import Signup from './pages/Signup.jsx'
import Profile from './pages/Profile.jsx'
import EditProfile from './pages/EditProfile.jsx'
import PlayerPage from './pages/PlayerPage.jsx'
import Rules from './pages/Rules.jsx'
import Legal from './pages/Legal.jsx'
import FinishSignup from './pages/FinishSignup.jsx'
import AdminReports from './pages/AdminReports.jsx'
import Feedback from './pages/Feedback.jsx'
import CreateGame, { EditGame } from './pages/CreateGame.jsx'
import Inbox, { InboxIntro } from './pages/Inbox.jsx'
import NewChat from './pages/NewChat.jsx'
import Chat from './pages/Chat.jsx'
import AddCourt, { EditCourt } from './pages/AddCourt.jsx'
import { InboxProvider } from './lib/inbox.jsx'
import { KeysProvider } from './lib/keys.jsx'
import { BlocksProvider } from './lib/blocks.jsx'
import { ShortcutsProvider } from './lib/shortcuts.jsx'
import './lib/push.js'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
      <DataProvider>
      <KeysProvider>
      <InboxProvider>
      <BlocksProvider>
      <SearchProvider>
      <ShortcutsProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Explore />} />
            <Route path="map" element={<MapPage />} />
            <Route path="games/:id" element={<GamePage />} />
            <Route path="games/:id/edit" element={<EditGame />} />
            <Route path="courts/new" element={<AddCourt />} />
            <Route path="courts/:id" element={<CourtPage />} />
            <Route path="courts/:id/edit" element={<EditCourt />} />
            <Route path="settings" element={<Settings />} />
            <Route path="login" element={<Login />} />
            <Route path="signup" element={<Signup />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="reset-password" element={<ResetPassword />} />
            <Route path="parent-approval" element={<ParentApproval />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/edit" element={<EditProfile />} />
            <Route path="players/:id" element={<PlayerPage />} />
            <Route path="rules" element={<Rules />} />
            <Route path="finish-signup" element={<FinishSignup />} />
            <Route path="terms" element={<Legal page="terms" />} />
            <Route path="privacy" element={<Legal page="privacy" />} />
            <Route path="admin/reports" element={<AdminReports />} />
            <Route path="feedback" element={<Feedback />} />
            <Route path="create" element={<CreateGame />} />
            <Route path="inbox" element={<Inbox />}>
              <Route index element={<InboxIntro />} />
              <Route path="new" element={<NewChat />} />
              <Route path=":id" element={<Chat />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </ShortcutsProvider>
      </SearchProvider>
      </BlocksProvider>
      </InboxProvider>
      </KeysProvider>
      </DataProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
