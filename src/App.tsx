import { lazy, Suspense } from 'react'
import { createHashRouter, createRoutesFromElements, Navigate, Route, RouterProvider } from 'react-router-dom'
import { Layout } from './components/Layout'
import Challenge from './pages/Challenge'
import ChallengePlay from './pages/ChallengePlay'
import ClassicType from './pages/ClassicType'
import ContinentClicker from './pages/ContinentClicker'
import Doppelgangers from './pages/Doppelgangers'
import Explorer from './pages/Explorer'
import Home from './pages/Home'
import Leaderboard from './pages/Leaderboard'
import Learn from './pages/Learn'
import RandomFlags from './pages/RandomFlags'

// The globe pulls in d3-geo and fetches ~1.5 MB of map data, so it loads only when opened.
const MapQuiz = lazy(() => import('./pages/MapQuiz'))

/** A data router (not <HashRouter>), so Layout can block leaving a running game with useBlocker. */
const router = createHashRouter(
  createRoutesFromElements(
    <Route element={<Layout />}>
      <Route index element={<Home />} />
      <Route path="classic" element={<ClassicType />} />
      <Route path="random" element={<RandomFlags />} />
      <Route
        path="map"
        element={
          <Suspense fallback={<div className="py-20 text-center text-slate-400">Loading…</div>}>
            <MapQuiz />
          </Suspense>
        }
      />
      <Route path="learn" element={<Learn />} />
      <Route path="continents" element={<ContinentClicker />} />
      <Route path="doppelgangers" element={<Doppelgangers />} />
      <Route path="explorer" element={<Explorer />} />
      <Route path="challenge" element={<Challenge />} />
      <Route path="c/:code" element={<ChallengePlay />} />
      <Route path="leaderboard" element={<Leaderboard />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>,
  ),
)

export default function App() {
  return <RouterProvider router={router} />
}
