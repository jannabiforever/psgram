import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { PHASES, contestPhase, formatRemaining } from './contest.js'
import { go } from './route.js'
import useNow from './useNow.js'
import JoinByCode from './JoinByCode.jsx'

import { GuestGate } from './GuestGate.jsx'

export default function Contests({ guest = false }) {
  const [contests, setContests] = useState(null)
  const [title, setTitle] = useState('')
  const [duration, setDuration] = useState(10)
  const [isPrivate, setIsPrivate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const now = useNow(1000)

  const load = useCallback(async () => {
    const { data } = await supabase.from('contests')
      .select('*, profiles!contests_user_id_fkey(username)').order('created_at', { ascending: false }).limit(100)
    setContests(data || [])
  }, [])

  useEffect(() => {
    load()
    const ch = supabase.channel('contests-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contests' }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [load])

  async function create(e) {
    e.preventDefault()
    if (!title.trim()) { setErr('Give the contest a name.'); return }
    setBusy(true); setErr('')
    const { data, error } = await supabase.from('contests')
      .insert({ title: title.trim(), duration_min: Number(duration), ...(isPrivate && { is_private: true }) }).select().single()
    setBusy(false)
    if (error) { setErr(error.message); return }
    go(`/contest/${data.id}`)
  }

  const rows = (contests || [])
    .map((c) => ({ ...c, phase: contestPhase(c, now) }))
    .sort((a, b) => PHASES[a.phase].order - PHASES[b.phase].order)

  return (
    <div>
      {guest ? <GuestGate what="host contests" /> : <form className="card new-post" onSubmit={create}>
        <h2>Host a contest</h2>
        <input placeholder="Contest name (e.g. Friday output golf)" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        <label className="field">
          <span className="muted small">Time limit (minutes)</span>
          <input type="number" min={1} max={180} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
          <span>Private: only people with the invite code can join</span>
        </label>
        {err && <p className="error">{err}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? 'Creating…' : 'Create contest'}</button>
      </form>}
      <JoinByCode onJoined={(cid) => go(`/contest/${cid}`)} />
      {contests == null && <div className="center muted">Loading contests…</div>}
      {contests?.length === 0 && <div className="center muted">No contests yet. Host the first one!</div>}
      {rows.map((c) => (
        <a key={c.id} className="card contest-row" href={`#/contest/${c.id}`}>
          <div className="contest-row-main">
            <div className="bold">{c.is_private && '🔒 '}{c.title}</div>
            <div className="muted small">@{c.profiles?.username} · {c.duration_min} min</div>
          </div>
          {c.phase === 'live' && <span className="countdown small-cd">{formatRemaining(Date.parse(c.ends_at) - now)}</span>}
          <span className={`phase ${c.phase}`}>{PHASES[c.phase].label}</span>
        </a>
      ))}
    </div>
  )
}
