import { useState } from 'react'
import { supabase } from './supabase'

export default function Login({ session, onDone }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const username = name.trim()
    if (!username) return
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
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="login">
      <div className="login-card">
        <div className="logo big">{'</>'} psgram</div>
        <p className="muted">Post a code puzzle. Guess the output.<br />Race your friends in live contests.</p>
        <form onSubmit={submit}>
          <input autoFocus placeholder="Pick a nickname" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary wide" disabled={busy}>{busy ? 'Joining…' : 'Jump in'}</button>
        </form>
        {err && <p className="error">{err}</p>}
      </div>
    </div>
  )
}
