import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useBlocker } from 'react-router-dom'
import { END_GAME_TEXT } from '../hooks/useEndGameConfirm'
import { GameGuardContext } from '../lib/gameGuard'
import { ConfirmDialog } from './ConfirmDialog'

const LINKS = [
  { to: '/challenge', label: 'Challenge', icon: '⚔️' },
  { to: '/classic', label: 'Classic', icon: '⌨️' },
  { to: '/random', label: 'Random', icon: '🎲' },
  { to: '/map', label: 'Map', icon: '🌐' },
  { to: '/learn', label: 'Learn', icon: '🎓' },
  { to: '/continents', label: 'Continents', icon: '🗺️' },
  { to: '/doppelgangers', label: 'Doppelgängers', icon: '👯' },
  { to: '/explorer', label: 'Explorer', icon: '🔎' },
  { to: '/leaderboard', label: 'Leaderboard', icon: '🏆' },
]

export function Layout() {
  const [active, setActive] = useState(false)
  const guard = useMemo(() => ({ active, setActive }), [active])

  // Leaving the page while a game runs (header links, Back) waits for a confirmation.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => active && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!active && blocker.state === 'blocked') blocker.proceed()
  }, [active, blocker])

  // Reload or closing the tab: the browser shows its own "leave site?" prompt.
  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [active])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-white/5 bg-slate-950/75 backdrop-blur-xl">
        <nav className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
          <NavLink to="/" className="mr-2 flex shrink-0 items-center gap-2 font-bold tracking-tight text-white">
            <span className="text-xl">🌍</span>
            <span className="hidden 2xl:inline">Flags of the World</span>
          </NavLink>
          <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                title={link.label}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
                    isActive ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                  }`
                }
              >
                <span aria-hidden>{link.icon}</span>
                <span className="hidden xl:inline">{link.label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-10">
        <GameGuardContext.Provider value={guard}>
          <Outlet />
        </GameGuardContext.Provider>
      </main>
      <footer className="py-6 text-center text-xs text-slate-500">
        Flag images bundled with the app, originally from <a className="underline hover:text-slate-300" href="https://flagcdn.com" target="_blank" rel="noreferrer">flagcdn.com</a> · Map data{' '}
        <a className="underline hover:text-slate-300" href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">Natural Earth</a>
      </footer>
      {blocker.state === 'blocked' && (
        <ConfirmDialog {...END_GAME_TEXT} onConfirm={() => blocker.proceed()} onCancel={() => blocker.reset()} />
      )}
    </div>
  )
}
