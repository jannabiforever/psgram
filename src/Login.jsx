import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const STEPS = [
  { icon: '📝', title: 'Post a puzzle', text: 'Share a coding problem with hidden test cases.' },
  { icon: '⚡', title: 'Solve in the browser', text: 'Write JS, run it, get graded instantly.' },
  { icon: '🏆', title: 'Race in live contests', text: 'Watch submissions and the scoreboard update in real time.' },
]
const MAX = 20

const MODES = [['guest', 'Guest'], ['signup', 'Create account'], ['login', 'Log in']]

export default function Login({ session, onDone }) {
  const [mode, setMode] = useState(() => {
    const m = localStorage.getItem('psgram:auth-mode'); localStorage.removeItem('psgram:auth-mode'); return m || 'guest'
  })
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const username = name.trim()
  const nameOk = username.length >= 2 && username.length <= MAX
  const [taken, setTaken] = useState(null) // null = unknown/checking, true/false once checked
  useEffect(() => {
    setTaken(null)
    if (username.length < 2) return
    let live = true
    const t = setTimeout(async () => {
      const { data } = await supabase.from('profiles').select('id').ilike('username', username.replace(/[\\%_]/g, '\\$&')).limit(1)
      if (live && data) setTaken(data.length > 0)
    }, 350)
    return () => { live = false; clearTimeout(t) }
  }, [username])
  // Signed in (e.g. after email login) but no profile yet: only the nickname step is left.
  const needsNick = !!session && !session.user.is_anonymous
  const m = needsNick ? 'guest' : mode

  async function saveProfile(s, nick) {
    const { error } = await supabase.from('profiles').upsert({ id: s.user.id, username: nick })
    if (error) throw error
    onDone()
  }

  async function submit(e) {
    e.preventDefault()
    setErr(''); setInfo('')
    if (m !== 'login' && !nameOk) { setErr(`Nickname must be 2–${MAX} characters.`); return }
    if (m === 'signup' && taken) { setErr('That nickname is taken. Try another.'); return }
    if (m !== 'guest' && password.length < 6) { setErr('Password must be at least 6 characters.'); return }
    setBusy(true)
    try {
      if (m === 'guest') {
        let s = session
        if (!s) {
          const { data, error } = await supabase.auth.signInAnonymously()
          if (error) throw error
          s = data.session
        }
        await saveProfile(s, username)
      } else if (m === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username } } })
        if (error) throw error
        if (data.session) await saveProfile(data.session, username)
        else { setInfo('Check your inbox to confirm your email, then log in.'); setMode('login') }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        const { data: prof } = await supabase.from('profiles').select('id').eq('id', data.user.id).maybeSingle()
        const nick = data.user.user_metadata?.username
        if (!prof && nick) await saveProfile(data.session, nick)
        else onDone()
      }
    } catch (e) { setErr(e.message || 'Something went wrong. Please try again.') } finally { setBusy(false) }
  }

  const label = { guest: busy ? 'Setting things up…' : 'Start solving →', signup: busy ? 'Creating account…' : 'Create account →', login: busy ? 'Logging in…' : 'Log in →' }[m]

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

        {!needsNick && (
          <div className="login-modes" role="tablist">
            {MODES.map(([k, l]) => (
              <button type="button" key={k} role="tab" className={mode === k ? 'on' : ''} onClick={() => { setMode(k); setErr(''); setInfo('') }}>{l}</button>
            ))}
          </div>
        )}

        <form onSubmit={submit} className="login-form">
          {m !== 'guest' && (
            <>
              <label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <label htmlFor="pw">Password</label>
              <input id="pw" type="password" autoComplete={m === 'signup' ? 'new-password' : 'current-password'} required minLength={6}
                placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
            </>
          )}
          {m !== 'login' && (
            <>
              <label htmlFor="nick">{needsNick ? 'One last step: choose a nickname' : 'Choose a nickname'}</label>
              <div className="login-input">
                <input id="nick" autoFocus={m === 'guest'} autoComplete="off" placeholder="e.g. byte_wizard" value={name} maxLength={MAX}
                  onChange={(e) => { setName(e.target.value); setErr('') }} />
                <span className="login-count">{username.length}/{MAX}</span>
              </div>
              {m === 'signup' && username.length >= 2 && (
                <div className={`nick-check ${taken ? 'bad' : taken === false ? 'good' : ''}`}>
                  {taken === null ? 'Checking…' : taken ? '✗ Taken. Try another nickname.' : '✓ Available'}
                </div>
              )}
            </>
          )}
          <button className="btn primary wide login-btn" disabled={busy || (m !== 'login' && !nameOk) || (m === 'signup' && taken !== false)}>{label}</button>
        </form>
        {info && <p className="login-info">{info}</p>}
        {err && <p className="error">{err}</p>}
        <p className="login-note">
          {m === 'guest' && !needsNick
            ? 'No email needed. Guests can solve and compete; posting puzzles needs an account.'
            : m === 'signup' ? 'Your account works on any device. Log in anytime with email and password.' : needsNick ? '' : 'Welcome back!'}
        </p>
      </div>
    </div>
  )
}
