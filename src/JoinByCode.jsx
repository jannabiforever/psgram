import { useState } from 'react'
import { supabase } from './supabase'

export default function JoinByCode({ onJoined, title = 'Join a private contest' }) {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!code.trim()) return
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('join_contest', { p_code: code })
    setBusy(false)
    if (error) {
      setErr(error.message === 'invalid invite code' ? 'That code does not match any contest.' : error.message)
      return
    }
    setCode('')
    onJoined(data)
  }

  return (
    <form className="card pad" onSubmit={submit}>
      <h3>🔒 {title}</h3>
      <div className="join-row">
        <input className="mono" placeholder="Invite code" value={code} maxLength={12}
          onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <button className="btn primary" disabled={busy}>{busy ? 'Joining…' : 'Join'}</button>
      </div>
      {err && <p className="error">{err}</p>}
    </form>
  )
}
