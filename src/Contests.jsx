import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { PHASES, contestPhase, formatRemaining } from './contest.js'
import { go } from './route.js'
import useNow from './useNow.js'

export default function Contests() {
  const [contests, setContests] = useState(null)
  const [title, setTitle] = useState('')
  const [duration, setDuration] = useState(10)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const now = useNow(1000)

  const load = useCallback(async () => {
    const { data } = await supabase.from('contests')
      .select('*, profiles(username)').order('created_at', { ascending: false }).limit(100)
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
    if (!title.trim()) { setErr('대회 이름을 적어주세요.'); return }
    setBusy(true); setErr('')
    const { data, error } = await supabase.from('contests')
      .insert({ title: title.trim(), duration_min: Number(duration) }).select().single()
    setBusy(false)
    if (error) { setErr(error.message); return }
    go(`/contest/${data.id}`)
  }

  const rows = (contests || [])
    .map((c) => ({ ...c, phase: contestPhase(c, now) }))
    .sort((a, b) => PHASES[a.phase].order - PHASES[b.phase].order)

  return (
    <div>
      <form className="card new-post" onSubmit={create}>
        <h2>대회 열기</h2>
        <input placeholder="대회 이름 (예: 점심시간 코딩 배틀)" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        <label className="field">
          <span className="muted small">제한 시간 (분)</span>
          <input type="number" min={1} max={180} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
        {err && <p className="error">{err}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? '만드는 중…' : '대회 만들기'}</button>
      </form>
      {contests == null && <div className="center muted">대회 불러오는 중…</div>}
      {contests?.length === 0 && <div className="center muted">아직 대회가 없어요. 첫 대회를 열어보세요!</div>}
      {rows.map((c) => (
        <a key={c.id} className="card contest-row" href={`#/contest/${c.id}`}>
          <div className="contest-row-main">
            <div className="bold">{c.title}</div>
            <div className="muted small">@{c.profiles?.username} · {c.duration_min}분</div>
          </div>
          {c.phase === 'live' && <span className="countdown small-cd">{formatRemaining(Date.parse(c.ends_at) - now)}</span>}
          <span className={`phase ${c.phase}`}>{PHASES[c.phase].label}</span>
        </a>
      ))}
    </div>
  )
}
