import { useState } from 'react'
import { supabase } from './supabase'

const STEPS = [
  { icon: '📝', title: 'Post a puzzle', text: 'Share a coding problem with hidden test cases.' },
  { icon: '⚡', title: 'Solve in the browser', text: 'Write JS, run it, get graded instantly.' },
  { icon: '🏆', title: 'Race in live contests', text: 'Watch submissions and the scoreboard update in real time.' },
]
const MAX = 20

export default function Login({ session, onDone }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const username = name.trim()
  const valid = username.length >= 2 && username.length <= MAX

  async function submit(e) {
    e.preventDefault()
    if (!valid) { setErr(`Nickname must be 2–${MAX} characters.`); return }
    setBusy(true); setErr('')
    try {
      let s = session
      if (!s) {
        const { data, error } = await supabase.auth.signInAnonymously()
        if (error) throw error
        s = data.session
      }
      const { error } = await supabase.from('profiles').upsert({ id: s.user.id, username })
      if (error) throw error
      onDone()
    } catch (e) { setErr(e.message || 'Something went wrong. Please try again.') } finally { setBusy(false) }
  }

  return (
    <div className="login">
      <div className="login-card">
        <div className="logo big">{'</>'} psgram</div>
        <p className="login-tag">The feed for coding puzzles.</p>

        <ol className="login-steps">
          {STEPS.map((s) => (
            <li key={s.title}>
              <span className="login-icon" aria-hidden>{s.icon}</span>
              <div><b>{s.title}</b><span>{s.text}</span></div>
            </li>
          ))}
        </ol>

        <form onSubmit={submit} className="login-form">
          <label htmlFor="nick">Choose a nickname</label>
          <div className="login-input">
            <input id="nick" autoFocus autoComplete="off" placeholder="e.g. byte_wizard" value={name} maxLength={MAX}
              onChange={(e) => { setName(e.target.value); setErr('') }} />
            <span className="login-count">{username.length}/{MAX}</span>
          </div>
          <button className="btn primary wide login-btn" disabled={busy || !valid}>{busy ? 'Setting things up…' : 'Start solving →'}</button>
        </form>
        {err && <p className="error">{err}</p>}
        <p className="login-note">No email or password. You get a guest account instantly, saved in this browser.</p>
      </div>
    </div>
  )
}
