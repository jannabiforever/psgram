import { useState } from 'react'
import { supabase } from './supabase'
import RichText from './RichText.jsx'
import { KINDS } from './kinds.js'

export default function NewPost({ profile, onPosted, contestId = null }) {
  const [kind, setKind] = useState('math')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [answer, setAnswer] = useState('')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const k = KINDS[kind]

  async function submit(e) {
    e.preventDefault()
    if (!title.trim() || !answer.trim()) { setErr(`제목과 ${k.answer}은 필수예요.`); return }
    setBusy(true); setErr('')
    try {
      let image_path = null
      if (file) {
        const ext = file.name.split('.').pop()
        image_path = `${profile.id}/${crypto.randomUUID()}.${ext}`
        const { error } = await supabase.storage.from('post-images').upload(image_path, file)
        if (error) throw error
      }
      const { data: post, error } = await supabase.from('posts')
        .insert({ title: title.trim(), body, image_path, kind, contest_id: contestId }).select().single()
      if (error) throw error
      const { error: aErr } = await supabase.from('post_answers').insert({ post_id: post.id, answer: answer.trim() })
      if (aErr) throw aErr
      onPosted()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <form className="card new-post" onSubmit={submit}>
      <h2>{contestId ? '대회 문제 추가' : '새 문제 올리기'}</h2>
      <div className="chips">
        {Object.entries(KINDS).map(([key, v]) => (
          <button type="button" key={key} className={`chip ${kind === key ? 'on' : ''}`} onClick={() => setKind(key)}>{v.badge}</button>
        ))}
      </div>
      <input placeholder={k.titlePlaceholder} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      <textarea rows={k.mono ? 8 : 5} className={k.mono ? 'mono' : ''} placeholder={k.bodyPlaceholder} value={body} onChange={(e) => setBody(e.target.value)} />
      {body && <div className="preview"><span className="muted small">미리보기</span><RichText text={body} /></div>}
      <label className="file">
        📷 문제 사진 {file ? `· ${file.name}` : '(선택)'}
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} hidden />
      </label>
      {file && <img className="thumb" src={URL.createObjectURL(file)} alt="" />}
      <input className={k.mono ? 'mono' : ''} placeholder={`${k.answer} (다른 사람에겐 숨겨져요. 공백·대소문자 무시)`} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      {err && <p className="error">{err}</p>}
      <button className="btn primary wide" disabled={busy}>{busy ? '올리는 중…' : '올리기'}</button>
    </form>
  )
}
