import { useState } from 'react'
import { supabase, imageUrl } from './supabase'
import RichText from './RichText.jsx'
import { KINDS } from './kinds.js'

function ago(ts) {
  const s = (Date.now() - new Date(ts)) / 1000
  if (s < 60) return '방금'
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`
  return `${Math.floor(s / 86400)}일 전`
}

export default function Post({ post, me, liked, solved, onChange, contestPhase }) {
  const [open, setOpen] = useState(false)
  const [comments, setComments] = useState(null)
  const [text, setText] = useState('')
  const [guess, setGuess] = useState('')
  const [result, setResult] = useState(null) // {correct, answer}
  const [revealed, setRevealed] = useState(null)
  const [checkErr, setCheckErr] = useState('')
  const [pop, setPop] = useState(false)
  const mine = post.user_id === me.id
  const kind = KINDS[post.kind]
  const live = contestPhase === 'live'

  async function toggleLike() {
    setPop(true); setTimeout(() => setPop(false), 300)
    if (liked) await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', me.id)
    else await supabase.from('likes').insert({ post_id: post.id })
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
    if (error) { setRevealed('한 번은 시도해봐야 볼 수 있어요!'); return }
    setRevealed(data)
  }

  async function del() {
    if (!confirm('이 문제를 삭제할까요?')) return
    await supabase.from('posts').delete().eq('id', post.id)
    onChange()
  }

  const img = imageUrl(post.image_path)
  const isSolved = solved || result?.correct

  return (
    <article className="card post">
      <div className="post-head">
        <div className="avatar">{post.username?.[0]?.toUpperCase()}</div>
        <div>
          <div className="bold">@{post.username}</div>
          <div className="muted small">{ago(post.created_at)} · <span className={`kind-badge ${post.kind}`}>{kind.badge}</span></div>
        </div>
        {isSolved && <span className="badge">✓ 풀었음</span>}
        {mine && <button className="btn ghost small del" onClick={del}>삭제</button>}
      </div>
      {img && <img className="post-img" src={img} alt={post.title} onDoubleClick={() => !liked && toggleLike()} />}
      <div className="post-body">
        <h3>{post.title}</h3>
        {post.body && <RichText text={post.body} />}
      </div>
      <div className="actions">
        <button className={`icon ${liked ? 'liked' : ''} ${pop ? 'pop' : ''}`} onClick={toggleLike}>{liked ? '♥' : '♡'} {post.like_count}</button>
        {!live && <button className="icon" onClick={toggleComments}>💬 {post.comment_count}</button>}
        <span className="muted small">🧠 제출 {post.attempt_count} · 정답 {post.solved_count}</span>
      </div>

      {!mine && !isSolved && (
        <form className="guess" onSubmit={check}>
          <input placeholder={`${kind.answer} 입력`} value={guess} onChange={(e) => setGuess(e.target.value)} />
          <button className="btn primary">채점</button>
        </form>
      )}
      {checkErr && <p className="error guess-err">{checkErr}</p>}
      {result && (
        <div className={result.correct ? 'ok' : 'no'}>
          {result.correct ? <>🎉 정답! <RichText text={result.answer} className="inline" /></> : '❌ 아쉬워요. 다시 도전!'}
        </div>
      )}
      {!live && (mine || (result && !result.correct) || isSolved) && !result?.correct && (
        <div className="reveal">
          {revealed == null
            ? <button className="btn ghost small" onClick={reveal}>정답 보기</button>
            : <span>정답: <RichText text={revealed} className="inline" /></span>}
        </div>
      )}

      {open && !live && (
        <div className="comments">
          {comments?.map((c) => (
            <div key={c.id} className="comment">
              <span className="bold">@{c.profiles?.username}</span> <RichText text={c.body} className="inline" />
            </div>
          ))}
          <form onSubmit={addComment} className="guess">
            <input placeholder="풀이나 힌트를 남겨보세요" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn">등록</button>
          </form>
        </div>
      )}
    </article>
  )
}
