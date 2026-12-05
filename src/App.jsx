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
import ComingSoon from './pages/ComingSoon.jsx'
import NotFound from './pages/NotFound.jsx'
import Login from './pages/Login.jsx'
import Signup from './pages/Signup.jsx'
import Profile from './pages/Profile.jsx'
import EditProfile from './pages/EditProfile.jsx'
import PlayerPage from './pages/PlayerPage.jsx'
import Rules from './pages/Rules.jsx'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
      <DataProvider>
      <SearchProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Explore />} />
            <Route path="map" element={<MapPage />} />
            <Route path="games/:id" element={<GamePage />} />
            <Route path="courts/:id" element={<CourtPage />} />
            <Route path="settings" element={<Settings />} />
            <Route path="login" element={<Login />} />
            <Route path="signup" element={<Signup />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/edit" element={<EditProfile />} />
            <Route path="players/:id" element={<PlayerPage />} />
            <Route path="rules" element={<Rules />} />
            <Route
              path="create"
              element={<ComingSoon title="Create a game" milestone={4} items={['Pick a court, date, time, format and skill level', 'Set open spots, cost and who can join', 'Publish it so players can find it']} />}
            />
            <Route
              path="inbox"
              element={<ComingSoon title="Inbox" milestone={5} items={['Private chats, each tied to one game or court', 'Accept or decline join requests in the chat', 'Block and report from any chat']} />}
            />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SearchProvider>
      </DataProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
