import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { PHASES, contestPhase, formatRemaining, scoreboard } from './contest.js'
import useNow from './useNow.js'
import Post from './Post.jsx'
import NewPost from './NewPost.jsx'
import JoinByCode from './JoinByCode.jsx'
import { go } from './route.js'

const clock = (ts) => new Date(ts).toLocaleTimeString('en-GB')

export default function Contest({ id, me }) {
  const [contest, setContest] = useState(undefined)
  const [problems, setProblems] = useState([])
  const [members, setMembers] = useState([])
  const [inviteCode, setInviteCode] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [baseline, setBaseline] = useState(null)
  const [myLikes, setMyLikes] = useState(new Set())
  const [mySolved, setMySolved] = useState(new Set())
  const [adding, setAdding] = useState(false)
  const [startErr, setStartErr] = useState('')
  const [copied, setCopied] = useState(false)
  const now = useNow(1000)

  const loadContest = useCallback(async () => {
    const [{ data: c }, { data: probs }, { data: mem }, { data: invite }] = await Promise.all([
      supabase.from('contests').select('*, profiles!contests_user_id_fkey(username)').eq('id', id).single(),
      supabase.from('feed').select('*').eq('contest_id', id).order('created_at'),
      supabase.from('contest_members').select('user_id').eq('contest_id', id),
      supabase.from('contest_invites').select('code').eq('contest_id', id).maybeSingle(),
    ])
    setContest(c)
    setProblems(probs || [])
    setMembers(mem || [])
    setInviteCode(invite?.code ?? null)
  }, [id])

  const loadAttempts = useCallback(async () => {
    const { data } = await supabase.from('attempts')
      .select('id, post_id, user_id, correct, created_at, profiles(username)')
      .eq('contest_id', id).order('created_at', { ascending: false }).limit(500)
    const rows = data || []
    setAttempts(rows)
    setBaseline((b) => b ?? new Set(rows.map((a) => a.id)))
  }, [id])

  const loadMine = useCallback(async () => {
    const [{ data: likes }, { data: att }] = await Promise.all([
      supabase.from('likes').select('post_id').eq('user_id', me.id),
      supabase.from('attempts').select('post_id').eq('user_id', me.id).eq('correct', true),
    ])
    setMyLikes(new Set((likes || []).map((l) => l.post_id)))
    setMySolved(new Set((att || []).map((a) => a.post_id)))
  }, [me.id])

  useEffect(() => {
    loadContest(); loadAttempts(); loadMine()
    const ch = supabase.channel(`contest-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'contests', filter: `id=eq.${id}` }, loadContest)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attempts', filter: `contest_id=eq.${id}` }, () => { loadAttempts(); loadContest() })
      .subscribe()
    const membersCh = supabase.channel(`contest-members-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'contest_members', filter: `contest_id=eq.${id}` }, loadContest)
      .subscribe()
    return () => { supabase.removeChannel(ch); supabase.removeChannel(membersCh) }
  }, [id, loadContest, loadAttempts, loadMine])

  const board = useMemo(() => scoreboard(attempts), [attempts])
  const titles = useMemo(() => new Map(problems.map((p) => [p.id, p.title])), [problems])

  if (contest === undefined) return <div className="center muted">Loading contest…</div>
  if (contest === null) return <div className="center muted">Contest not found. <a href="#/contests">All contests</a></div>

  const phase = contestPhase(contest, now)
  const isHost = contest.user_id === me.id
  const isMember = !contest.is_private || isHost || members.some((m) => m.user_id === me.id)
  const shareUrl = `${location.origin}${location.pathname}#/contest/${id}`
  const refresh = () => { loadContest(); loadMine() }

  async function start() {
    const { error } = await supabase.rpc('start_contest', { p_contest_id: id })
    setStartErr(error ? error.message : '')
    loadContest()
  }

  async function copy() {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true); setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div>
      <section className="card contest-head">
        <div className="contest-head-top">
          <span className={`phase ${phase}`}>{PHASES[phase].label}</span>
          {contest.is_private && <span className="phase private">🔒 Private · {members.length} joined</span>}
          <span className="muted small">hosted by <a className="user-link" href={`#/u/${contest.user_id}`}>@{contest.profiles?.username}</a> · {contest.duration_min} min</span>
        </div>
        <h2>{contest.title}</h2>
        {phase === 'live' && <div className="countdown big-cd">{formatRemaining(Date.parse(contest.ends_at) - now)}</div>}
        {phase === 'ended' && <div className="muted">The contest is over. Answers are unlocked.</div>}
        {inviteCode && (
          <div className="invite">
            <span className="muted small">Invite code</span>
            <span className="invite-code">{inviteCode}</span>
          </div>
        )}
        <div className="share">
          <input readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
          <button className="btn" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      </section>

      {phase === 'draft' && isHost && (
        <section className="card pad">
          <h3>Puzzles ({problems.length})</h3>
          {problems.map((p, i) => (
            <div key={p.id} className="draft-problem">
              <span className="muted">{i + 1}.</span> {p.title}
            </div>
          ))}
          <div className="row">
            <button className="btn" onClick={() => setAdding(!adding)}>{adding ? 'Close' : '+ Add puzzle'}</button>
            <button className="btn primary" disabled={!problems.length} onClick={start}>Start contest</button>
          </div>
          {startErr && <p className="error">{startErr}</p>}
        </section>
      )}
      {phase === 'draft' && isHost && adding && (
        <NewPost profile={me} contestId={id} onPosted={() => { setAdding(false); loadContest() }} />
      )}

      {!isMember && (
        <JoinByCode title="This contest is private. Enter the invite code to join."
          onJoined={(joinedId) => (joinedId === id ? loadContest() : go(`/contest/${joinedId}`))} />
      )}

      {phase === 'draft' && !isHost && isMember && (
        <section className="card pad lobby">
          <div className="lobby-dot" />
          <h3>Starting soon</h3>
          <p className="muted">Puzzles appear here the moment the host starts. Keep this page open.</p>
        </section>
      )}

      {phase !== 'draft' && isMember && (
        <div className="contest-live">
          <aside className="contest-side">
          <section className="card pad">
            <h3>Scoreboard</h3>
            {board.length === 0
              ? <p className="muted small">No submissions yet.</p>
              : (
                <table className="board">
                  <thead><tr><th>#</th><th>Player</th><th>Solved</th><th>Wrong</th></tr></thead>
                  <tbody>
                    {board.map((r, i) => (
                      <tr key={r.user_id} className={r.user_id === me.id ? 'me-row' : ''}>
                        <td>{i + 1}</td><td><a className="user-link" href={`#/u/${r.user_id}`}>@{r.username}</a></td><td className="bold">{r.solved}</td><td className="muted">{r.wrong}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </section>
          <section className="card pad">
            <h3>Live submissions</h3>
            {attempts.length === 0 && <p className="muted small">Waiting for the first submission…</p>}
            <div className="subs">
              {attempts.slice(0, 30).map((a) => (
                <div key={a.id} className={`sub ${baseline?.has(a.id) ? '' : 'fresh'}`}>
                  <a className="bold user-link" href={`#/u/${a.user_id}`}>@{a.profiles?.username}</a>
                  <span className="sub-title">{titles.get(a.post_id)}</span>
                  <span className={a.correct ? 'sub-ok' : 'sub-no'}>{a.correct ? '✓ Correct' : '✗ Wrong'}</span>
                  <span className="muted small">{clock(a.created_at)}</span>
                </div>
              ))}
            </div>
          </section>
          </aside>
          <div className="contest-main">
          {problems.map((p) => (
            <Post key={p.id} post={p} me={me} liked={myLikes.has(p.id)} solved={mySolved.has(p.id)} onChange={refresh} contestPhase={phase} />
          ))}
          </div>
        </div>
      )}
    </div>
  )
}
