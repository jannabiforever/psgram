import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import { PHASES, contestPhase } from './contest.js'
import Post from './Post.jsx'

const SCOPES = [['all', 'Everyone'], ['following', 'Following']]

export default function Feed({ me }) {
  const [scope, setScope] = useState('all')
  const [posts, setPosts] = useState([])
  const [contests, setContests] = useState([])
  const [following, setFollowing] = useState(new Set())
  const [myLikes, setMyLikes] = useState(new Set())
  const [mySolved, setMySolved] = useState(new Set())
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const { data: follows } = await supabase.from('follows').select('followee_id').eq('follower_id', me.id)
    const ids = (follows || []).map((f) => f.followee_id)
    let feedQuery = supabase.from('feed').select('*').is('contest_id', null)
    if (scope === 'following') feedQuery = feedQuery.in('user_id', ids)
    const [{ data: feed }, { data: hosted }, { data: likes }, { data: att }] = await Promise.all([
      feedQuery.order('created_at', { ascending: false }).limit(50),
      scope === 'following'
        ? supabase.from('contests').select('*, profiles!contests_user_id_fkey(username)').in('user_id', ids).order('created_at', { ascending: false }).limit(5)
        : { data: [] },
      supabase.from('likes').select('post_id').eq('user_id', me.id),
      supabase.from('attempts').select('post_id').eq('user_id', me.id).eq('correct', true),
    ])
    setFollowing(new Set(ids))
    setPosts(feed || [])
    setContests(hosted || [])
    setMyLikes(new Set((likes || []).map((l) => l.post_id)))
    setMySolved(new Set((att || []).map((a) => a.post_id)))
    setLoading(false)
  }, [me.id, scope])

  useEffect(() => {
    load()
    const ch = supabase.channel('feed-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'likes' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contests' }, load)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attempts' }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [load])

  const empty = !loading && !posts.length && !contests.length
  return (
    <div className="feed">
      <div className="chips filter">
        {SCOPES.map(([key, label]) => (
          <button key={key} className={`chip ${scope === key ? 'on' : ''}`} onClick={() => setScope(key)}>{label}</button>
        ))}
      </div>
      {loading && <div className="center muted">Loading feed…</div>}
      {empty && scope === 'all' && <div className="center muted">No puzzles yet. <a href="#/new">Post the first one!</a></div>}
      {empty && scope === 'following' && (
        <div className="center muted">
          {following.size ? 'The people you follow have not posted yet.' : 'Follow people from the Everyone tab to see their puzzles and contests here.'}
        </div>
      )}
      {contests.map((c) => {
        const phase = contestPhase(c, Date.now())
        return (
          <a key={c.id} className="card contest-row" href={`#/contest/${c.id}`}>
            <div className="contest-row-main">
              <div className="bold">🏁 {c.is_private && '🔒 '}{c.title}</div>
              <div className="muted small">@{c.profiles?.username} is hosting · {c.duration_min} min</div>
            </div>
            <span className={`phase ${phase}`}>{PHASES[phase].label}</span>
          </a>
        )
      })}
      {posts.map((p) => (
        <Post key={p.id} post={p} me={me} liked={myLikes.has(p.id)} solved={mySolved.has(p.id)}
          following={following.has(p.user_id)} onChange={load} />
      ))}
    </div>
  )
}
