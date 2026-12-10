import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import Login from './Login.jsx'
import Feed from './Feed.jsx'
import NewPost from './NewPost.jsx'

export default function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('feed')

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

  if (loading) return <div className="center muted">불러오는 중…</div>
  if (!session || !profile) return <Login session={session} onDone={() => supabase.auth.getSession().then(({ data }) => loadProfile(data.session))} />

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo" onClick={() => setView('feed')}>∑ 문제그램</div>
        <div className="topbar-right">
          <span className="muted">@{profile.username}</span>
          <button className="btn primary" onClick={() => setView(view === 'new' ? 'feed' : 'new')}>
            {view === 'new' ? '피드로' : '+ 문제 올리기'}
          </button>
          <button className="btn ghost" onClick={() => supabase.auth.signOut()}>나가기</button>
        </div>
      </header>
      <main>
        {view === 'new'
          ? <NewPost profile={profile} onPosted={() => setView('feed')} />
          : <Feed me={profile} />}
      </main>
    </div>
  )
}
