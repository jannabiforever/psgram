import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import Post from './Post.jsx'
import { KINDS } from './kinds.js'

export default function Feed({ me }) {
  const [posts, setPosts] = useState([])
  const [myLikes, setMyLikes] = useState(new Set())
  const [mySolved, setMySolved] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState(null)

  const load = useCallback(async () => {
    const feedQuery = supabase.from('feed').select('*').is('contest_id', null)
    const [{ data: feed }, { data: likes }, { data: att }] = await Promise.all([
      (filter ? feedQuery.eq('kind', filter) : feedQuery).order('created_at', { ascending: false }).limit(50),
      supabase.from('likes').select('post_id').eq('user_id', me.id),
      supabase.from('attempts').select('post_id').eq('user_id', me.id).eq('correct', true),
    ])
    setPosts(feed || [])
    setMyLikes(new Set((likes || []).map((l) => l.post_id)))
    setMySolved(new Set((att || []).map((a) => a.post_id)))
    setLoading(false)
  }, [me.id, filter])

  useEffect(() => {
    load()
    const ch = supabase.channel('feed-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'likes' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, load)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attempts' }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [load])

  const filters = [[null, '전체'], ...Object.entries(KINDS).map(([key, v]) => [key, v.label])]
  return (
    <div className="feed">
      <div className="chips filter">
        {filters.map(([key, label]) => (
          <button key={label} className={`chip ${filter === key ? 'on' : ''}`} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>
      {loading && <div className="center muted">피드 불러오는 중…</div>}
      {!loading && !posts.length && <div className="center muted">아직 문제가 없어요. 첫 문제를 올려보세요!</div>}
      {posts.map((p) => (
        <Post key={p.id} post={p} me={me} liked={myLikes.has(p.id)} solved={mySolved.has(p.id)} onChange={load} />
      ))}
    </div>
  )
}
