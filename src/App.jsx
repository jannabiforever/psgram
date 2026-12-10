import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import Login from './Login.jsx'
import Feed from './Feed.jsx'
import NewPost from './NewPost.jsx'
import Contests from './Contests.jsx'
import { GuestGate, toSignup, signOutUser } from './GuestGate.jsx'
import Contest from './Contest.jsx'
import Profile from './Profile.jsx'
import { parseRoute, go } from './route.js'

const TABS = [
  { path: '/', label: 'Feed', routes: ['feed', 'new'] },
  { path: '/contests', label: 'Contests', routes: ['contests', 'contest'] },
]

export default function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [route, setRoute] = useState(() => parseRoute(location.hash))

  const loadProfile = useCallback(async (s) => {
    if (!s) { setProfile(null); return }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle()
    setProfile(data)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session); await loadProfile(data.session); setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); loadProfile(s) })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  useEffect(() => {
    const onHash = () => { setRoute(parseRoute(location.hash)); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (loading) return <div className="center muted">Loading…</div>
  if (!session || !profile) return <Login session={session} onDone={() => supabase.auth.getSession().then(({ data }) => loadProfile(data.session))} />

  const guest = !!session.user.is_anonymous

  return (
    <div className="app">
      <header className="top">
        <div className="topbar">
          <a className="logo" href="#/">{'</>'} psgram</a>
          <nav className="tabs">
            {TABS.map((t) => (
              <a key={t.path} href={`#${t.path}`} className={t.routes.includes(route.name) ? 'on' : ''}>{t.label}</a>
            ))}
          </nav>
          <div className="topbar-right">
            <a className="muted me user-link" href={`#/u/${profile.id}`}>@{profile.username}</a>
            {route.name === 'new'
              ? <a className="btn primary" href="#/">Feed</a>
              : guest
                ? <button className="btn primary" onClick={toSignup}>Create account to post</button>
                : <a className="btn primary" href="#/new">+ Puzzle</a>}
            <button className="btn ghost" onClick={() => signOutUser(guest)}>Sign out</button>
          </div>
        </div>
      </header>
      <main className={`main main-${route.name}`}>
        {route.name === 'new' && (guest ? <GuestGate what="post puzzles" /> : <NewPost profile={profile} onPosted={() => go('/')} />)}
        {route.name === 'feed' && <Feed me={profile} />}
        {route.name === 'contests' && <Contests guest={guest} />}
        {route.name === 'contest' && <Contest key={route.id} id={route.id} me={profile} />}
        {route.name === 'profile' && <Profile key={route.id} id={route.id} me={profile} />}
      </main>
    </div>
  )
}

