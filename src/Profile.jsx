import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { PHASES, contestPhase } from './contest.js'
import Post from './Post.jsx'

const KIND_ICON = { tests: '🧪', actions: '⚙️' }

export default function Profile({ id, me }) {
  const [user, setUser] = useState(undefined)
  const [posts, setPosts] = useState([])
  const [solved, setSolved] = useState([])
  const [followers, setFollowers] = useState([])
  const [followingCount, setFollowingCount] = useState(0)
  const [hosted, setHosted] = useState([])
  const [myLikes, setMyLikes] = useState(new Set())
  const [mySolved, setMySolved] = useState(new Set())
  const [tab, setTab] = useState('posts')
  const [open, setOpen] = useState(null)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const [prof, feed, att, fers, fing, cons, likes, mine] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
      supabase.from('feed').select('*').eq('user_id', id).is('contest_id', null).order('created_at', { ascending: false }),
      supabase.from('attempts').select('post_id, created_at').eq('user_id', id).eq('correct', true).order('created_at', { ascending: false }),
      supabase.from('follows').select('follower_id').eq('followee_id', id),
      supabase.from('follows').select('followee_id', { count: 'exact', head: true }).eq('follower_id', id),
      supabase.from('contests').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(20),
      supabase.from('likes').select('post_id').eq('user_id', me.id),
      supabase.from('attempts').select('post_id').eq('user_id', me.id).eq('correct', true),
    ])
    setUser(prof.data || null)
    setPosts(feed.data || [])
    setFollowers((fers.data || []).map((f) => f.follower_id))
    setFollowingCount(fing.count || 0)
    setHosted(cons.data || [])
    setMyLikes(new Set((likes.data || []).map((l) => l.post_id)))
    setMySolved(new Set((mine.data || []).map((a) => a.post_id)))
    const ids = [...new Set((att.data || []).map((a) => a.post_id))]
    if (ids.length) {
      const { data } = await supabase.from('feed').select('id, title, kind, username, user_id, solved_count').in('id', ids)
      const byId = new Map((data || []).map((p) => [p.id, p]))
      setSolved(ids.map((i) => byId.get(i)).filter(Boolean))
    } else setSolved([])
  }, [id, me.id])

  useEffect(() => { load() }, [load])

  if (user === undefined) return <div className="center muted">Loading profile…</div>
  if (user === null) return <div className="center muted">User not found. <a href="#/">Back to feed</a></div>

  const isMe = id === me.id
  const iFollow = followers.includes(me.id)

  async function toggleFollow() {
    const { error } = iFollow
      ? await supabase.from('follows').delete().eq('follower_id', me.id).eq('followee_id', id)
      : await supabase.from('follows').insert({ followee_id: id })
    setErr(error ? error.message : '')
    load()
  }

  const openPost = posts.find((p) => p.id === open)

  return (
    <div className="profile">
      <section className="card profile-head">
        <div className="avatar big">{user.username?.[0]?.toUpperCase()}</div>
        <div className="profile-info">
          <div className="profile-name">
            <h2>@{user.username}</h2>
            {!isMe && (
              <button className={`btn small follow ${iFollow ? 'on' : ''}`} onClick={toggleFollow}>{iFollow ? 'Following' : 'Follow'}</button>
            )}
            {isMe && <span className="muted small">That's you</span>}
          </div>
          <div className="profile-stats">
            <span><b>{posts.length}</b> puzzles</span>
            <span><b>{solved.length}</b> solved</span>
            <span><b>{followers.length}</b> followers</span>
            <span><b>{followingCount}</b> following</span>
          </div>
          <div className="muted small">Joined {new Date(user.created_at).toLocaleDateString()}</div>
          {err && <div className="error small">{err}</div>}
        </div>
      </section>

      <div className="chips filter profile-tabs">
        {[['posts', `Puzzles (${posts.length})`], ['solved', `Solved (${solved.length})`], ['contests', `Contests (${hosted.length})`]].map(([k, label]) => (
          <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => { setTab(k); setOpen(null) }}>{label}</button>
        ))}
      </div>

      {tab === 'posts' && (
        <>
          {!posts.length && <div className="center muted">No puzzles yet.</div>}
          <div className="profile-grid">
            {posts.map((p) => (
              <button key={p.id} className={`tile ${open === p.id ? 'on' : ''}`} onClick={() => setOpen(open === p.id ? null : p.id)}>
                <span className="tile-kind">{KIND_ICON[p.kind] || '</>'}</span>
                <span className="tile-title">{p.title}</span>
                <span className="tile-meta">♥ {p.like_count} · ✓ {p.solved_count}</span>
              </button>
            ))}
          </div>
          {openPost && (
            <Post key={openPost.id} post={openPost} me={me} liked={myLikes.has(openPost.id)} solved={mySolved.has(openPost.id)} onChange={load} />
          )}
        </>
      )}

      {tab === 'solved' && (
        <div className="card profile-list">
          {!solved.length && <div className="center muted">Nothing solved yet.</div>}
          {solved.map((p) => (
            <div key={p.id} className="profile-row">
              <span>{KIND_ICON[p.kind] || '</>'} <b>{p.title}</b></span>
              <a className="muted small" href={`#/u/${p.user_id}`}>by @{p.username}</a>
            </div>
          ))}
        </div>
      )}

      {tab === 'contests' && (
        <div>
          {!hosted.length && <div className="center muted">No contests hosted.</div>}
          {hosted.map((c) => {
            const phase = contestPhase(c, Date.now())
            return (
              <a key={c.id} className="card contest-row" href={`#/contest/${c.id}`}>
                <div className="contest-row-main">
                  <div className="bold">🏁 {c.is_private && '🔒 '}{c.title}</div>
                  <div className="muted small">{c.duration_min} min</div>
                </div>
                <span className={`phase ${phase}`}>{PHASES[phase].label}</span>
              </a>
            )
          })}
        </div>
      )}
    </div>
  )
}
