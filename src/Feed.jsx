import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import Post from './Post.jsx'

export default function Feed({ me }) {
  const [posts, setPosts] = useState([])
  const [myLikes, setMyLikes] = useState(new Set())
  const [mySolved, setMySolved] = useState(new Set())
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [{ data: feed }, { data: likes }, { data: att }] = await Promise.all([
      supabase.from('feed').select('*').is('contest_id', null).order('created_at', { ascending: false }).limit(50),
      supabase.from('likes').select('post_id').eq('user_id', me.id),
      supabase.from('attempts').select('post_id').eq('user_id', me.id).eq('correct', true),
    ])
    setPosts(feed || [])
    setMyLikes(new Set((likes || []).map((l) => l.post_id)))
    setMySolved(new Set((att || []).map((a) => a.post_id)))
    setLoading(false)
  }, [me.id])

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

  if (loading) return <div className="center muted">Loading feed…</div>
  if (!posts.length) return <div className="center muted">No puzzles yet. <a href="#/new">Post the first one!</a></div>
  return (
    <div className="feed">
      {posts.map((p) => (
        <Post key={p.id} post={p} me={me} liked={myLikes.has(p.id)} solved={mySolved.has(p.id)} onChange={load} />
      ))}
    </div>
  )
}
