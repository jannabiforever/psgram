import { useState } from 'react'
import { supabase, imageUrl } from './supabase'
import RichText from './RichText.jsx'
import Scratchpad from './Scratchpad.jsx'
import TestRunner from './TestRunner.jsx'
import ActionsRunner from './ActionsRunner.jsx'

function ago(ts) {
  const s = (Date.now() - new Date(ts)) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export default function Post({ post, me, liked, solved, following, onChange, contestPhase }) {
  const [open, setOpen] = useState(false)
  const [comments, setComments] = useState(null)
  const [text, setText] = useState('')
  const [guess, setGuess] = useState('')
  const [result, setResult] = useState(null) // {correct, answer}
  const [revealed, setRevealed] = useState(null)
  const [checkErr, setCheckErr] = useState('')
  const [pop, setPop] = useState(false)
  const [pad, setPad] = useState(false)
  const mine = post.user_id === me.id
  const live = contestPhase === 'live'

  async function toggleLike() {
    setPop(true); setTimeout(() => setPop(false), 300)
    if (liked) await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', me.id)
    else await supabase.from('likes').insert({ post_id: post.id })
    onChange()
  }

  async function toggleFollow() {
    const { error } = following
      ? await supabase.from('follows').delete().eq('follower_id', me.id).eq('followee_id', post.user_id)
      : await supabase.from('follows').insert({ followee_id: post.user_id })
    setCheckErr(error ? error.message : '')
    onChange()
  }

  async function loadComments() {
    const { data } = await supabase.from('comments')
      .select('id, body, created_at, user_id, profiles(username)')
      .eq('post_id', post.id).order('created_at')
    setComments(data || [])
  }

  async function toggleComments() {
    if (!open) await loadComments()
    setOpen(!open)
  }

  async function addComment(e) {
    e.preventDefault()
    if (!text.trim()) return
    await supabase.from('comments').insert({ post_id: post.id, body: text.trim() })
    setText(''); await loadComments(); onChange()
  }

  async function check(e) {
    e.preventDefault()
    if (!guess.trim()) return
    const { data, error } = await supabase.rpc('check_answer', { p_post_id: post.id, p_guess: guess })
    setCheckErr(error ? error.message : '')
    if (error) return
    setResult(data); onChange()
  }

  async function reveal() {
    const { data, error } = await supabase.rpc('reveal_answer', { p_post_id: post.id })
    if (error) { setRevealed('Try it at least once first!'); return }
    setRevealed(data)
  }

  async function del() {
    if (!confirm('Delete this puzzle?')) return
    await supabase.from('posts').delete().eq('id', post.id)
    onChange()
  }

  const img = imageUrl(post.image_path)
  const isSolved = solved || result?.correct

  return (
    <article className="card post">
      <div className="post-head">
        <a className="avatar user-link" href={`#/u/${post.user_id}`}>{post.username?.[0]?.toUpperCase()}</a>
        <div>
          <a className="bold user-link" href={`#/u/${post.user_id}`}>@{post.username}</a>
          <div className="muted small">{ago(post.created_at)}</div>
        </div>
        {!mine && following !== undefined && (
          <button className={`btn small follow ${following ? 'on' : ''}`} onClick={toggleFollow}>{following ? 'Following' : 'Follow'}</button>
        )}
        {isSolved && <span className="badge">✓ Solved</span>}
        {mine && <button className="btn ghost small del" onClick={del}>Delete</button>}
      </div>
      {img && <img className="post-img" src={img} alt={post.title} onDoubleClick={() => !liked && toggleLike()} />}
      <div className="post-body">
        <h3>{post.title}</h3>
        {post.body && <RichText text={post.body} />}
      </div>
      <div className="actions">
        <button className={`icon ${liked ? 'liked' : ''} ${pop ? 'pop' : ''}`} onClick={toggleLike}>{liked ? '♥' : '♡'} {post.like_count}</button>
        {!live && <button className="icon" onClick={toggleComments}>💬 {post.comment_count}</button>}
        <button className="icon" title="Scratchpad" onClick={() => setPad(!pad)}>📝</button>
        <span className="muted small">🧠 {post.attempt_count} tries · {post.solved_count} correct</span>
      </div>

      {pad && <Scratchpad postId={post.id} />}
      {(mine || !isSolved) && post.kind === 'tests' && <TestRunner post={post} onChange={onChange} mine={mine} />}
      {(mine || !isSolved) && post.kind === 'actions' && <ActionsRunner post={post} onChange={onChange} mine={mine} />}
      {!mine && !isSolved && post.kind !== 'tests' && post.kind !== 'actions' && (
        <form className="guess" onSubmit={check}>
          <input className="mono" placeholder="What does it print?" value={guess} onChange={(e) => setGuess(e.target.value)} />
          <button className="btn primary">Check</button>
        </form>
      )}
      {checkErr && <p className="error guess-err">{checkErr}</p>}
      {result && (
        <div className={result.correct ? 'ok' : 'no'}>
          {result.correct ? <>🎉 Correct! <code>{result.answer}</code></> : '❌ Not quite. Try again!'}
        </div>
      )}
      {!live && post.kind !== 'tests' && post.kind !== 'actions' && (mine || (result && !result.correct) || isSolved) && !result?.correct && (
        <div className="reveal">
          {revealed == null
            ? <button className="btn ghost small" onClick={reveal}>Show answer</button>
            : <span>Answer: <code>{revealed}</code></span>}
        </div>
      )}

      {open && !live && (
        <div className="comments">
          {comments?.map((c) => (
            <div key={c.id} className="comment">
              <a className="bold user-link" href={`#/u/${c.user_id}`}>@{c.profiles?.username}</a> <RichText text={c.body} className="inline" />
            </div>
          ))}
          <form onSubmit={addComment} className="guess">
            <input placeholder="Leave a hint or an explanation" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn">Send</button>
          </form>
        </div>
      )}
    </article>
  )
}
