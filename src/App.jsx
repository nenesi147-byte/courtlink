import { Route, Routes } from 'react-router-dom'
import { ThemeProvider } from './lib/theme.jsx'
import { SearchProvider } from './lib/search.jsx'
import Layout from './components/Layout.jsx'
import Explore from './pages/Explore.jsx'
import MapPage from './pages/MapPage.jsx'
import GamePage from './pages/GamePage.jsx'
import CourtPage from './pages/CourtPage.jsx'
import Settings from './pages/Settings.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import NotFound from './pages/NotFound.jsx'

export default function App() {
  return (
    <ThemeProvider>
      <SearchProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Explore />} />
            <Route path="map" element={<MapPage />} />
            <Route path="games/:id" element={<GamePage />} />
            <Route path="courts/:id" element={<CourtPage />} />
            <Route path="settings" element={<Settings />} />
            <Route
              path="create"
              element={<ComingSoon title="Create a game" milestone={4} items={['Pick a court, date, time, format and skill level', 'Set open spots, cost and who can join', 'Publish it so players can find it']} />}
            />
            <Route
              path="inbox"
              element={<ComingSoon title="Inbox" milestone={5} items={['Private chats, each tied to one game or court', 'Accept or decline join requests in the chat', 'Block and report from any chat']} />}
            />
            <Route
              path="profile"
              element={<ComingSoon title="Profile" milestone={3} items={['Sign up and log in', 'Edit your name, position, skill level and playing style', 'A private home area that sets your default search']} />}
            />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SearchProvider>
    </ThemeProvider>
  )
}
