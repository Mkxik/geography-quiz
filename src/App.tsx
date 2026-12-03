import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import ClassicType from './pages/ClassicType'
import ContinentClicker from './pages/ContinentClicker'
import Doppelgangers from './pages/Doppelgangers'
import Explorer from './pages/Explorer'
import Home from './pages/Home'
import Learn from './pages/Learn'
import RandomFlags from './pages/RandomFlags'

// The globe pulls in d3-geo and fetches ~1.5 MB of map data, so it loads only when opened.
const MapQuiz = lazy(() => import('./pages/MapQuiz'))

export default function App() {
  return (
    <Routes>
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
