import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { PHASES, contestPhase, formatRemaining, scoreboard } from './contest.js'
import { KINDS } from './kinds.js'
import useNow from './useNow.js'
import Post from './Post.jsx'
import NewPost from './NewPost.jsx'

const clock = (ts) => new Date(ts).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

export default function Contest({ id, me }) {
  const [contest, setContest] = useState(undefined)
  const [problems, setProblems] = useState([])
  const [attempts, setAttempts] = useState([])
  const [baseline, setBaseline] = useState(null)
  const [myLikes, setMyLikes] = useState(new Set())
  const [mySolved, setMySolved] = useState(new Set())
  const [adding, setAdding] = useState(false)
  const [startErr, setStartErr] = useState('')
  const [copied, setCopied] = useState(false)
  const now = useNow(1000)

  const loadContest = useCallback(async () => {
    const [{ data: c }, { data: probs }] = await Promise.all([
      supabase.from('contests').select('*, profiles(username)').eq('id', id).single(),
      supabase.from('feed').select('*').eq('contest_id', id).order('created_at'),
    ])
    setContest(c)
    setProblems(probs || [])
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
    return () => { supabase.removeChannel(ch) }
  }, [id, loadContest, loadAttempts, loadMine])

  const board = useMemo(() => scoreboard(attempts), [attempts])
  const titles = useMemo(() => new Map(problems.map((p) => [p.id, p.title])), [problems])

  if (contest === undefined) return <div className="center muted">대회 불러오는 중…</div>
  if (contest === null) return <div className="center muted">대회를 찾을 수 없어요. <a href="#/contests">대회 목록</a></div>

  const phase = contestPhase(contest, now)
  const isHost = contest.user_id === me.id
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
          <span className="muted small">@{contest.profiles?.username} 주최 · {contest.duration_min}분</span>
        </div>
        <h2>{contest.title}</h2>
        {phase === 'live' && <div className="countdown big-cd">{formatRemaining(Date.parse(contest.ends_at) - now)}</div>}
        {phase === 'ended' && <div className="muted">대회가 끝났어요. 이제 정답을 볼 수 있어요.</div>}
        <div className="share">
          <input readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
          <button className="btn" onClick={copy}>{copied ? '복사됨' : '링크 복사'}</button>
        </div>
      </section>

      {phase === 'draft' && isHost && (
        <section className="card pad">
          <h3>문제 {problems.length}개</h3>
          {problems.map((p, i) => (
            <div key={p.id} className="draft-problem">
              <span className="muted">{i + 1}.</span> {p.title} <span className={`kind-badge ${p.kind}`}>{KINDS[p.kind].badge}</span>
            </div>
          ))}
          <div className="row">
            <button className="btn" onClick={() => setAdding(!adding)}>{adding ? '닫기' : '+ 문제 추가'}</button>
            <button className="btn primary" disabled={!problems.length} onClick={start}>대회 시작</button>
          </div>
          {startErr && <p className="error">{startErr}</p>}
        </section>
      )}
      {phase === 'draft' && isHost && adding && (
        <NewPost profile={me} contestId={id} onPosted={() => { setAdding(false); loadContest() }} />
      )}

      {phase === 'draft' && !isHost && (
        <section className="card pad lobby">
          <div className="lobby-dot" />
          <h3>곧 시작해요</h3>
          <p className="muted">주최자가 대회를 시작하면 문제가 자동으로 나타나요. 이 화면을 켜두세요.</p>
        </section>
      )}

      {phase !== 'draft' && (
        <>
          <section className="card pad">
            <h3>스코어보드</h3>
            {board.length === 0
              ? <p className="muted small">아직 제출이 없어요.</p>
              : (
                <table className="board">
                  <thead><tr><th>#</th><th>참가자</th><th>정답</th><th>오답</th></tr></thead>
                  <tbody>
                    {board.map((r, i) => (
                      <tr key={r.user_id} className={r.user_id === me.id ? 'me-row' : ''}>
                        <td>{i + 1}</td><td>@{r.username}</td><td className="bold">{r.solved}</td><td className="muted">{r.wrong}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </section>
          <section className="card pad">
            <h3>실시간 제출</h3>
            {attempts.length === 0 && <p className="muted small">첫 제출을 기다리는 중…</p>}
            <div className="subs">
              {attempts.slice(0, 30).map((a) => (
                <div key={a.id} className={`sub ${baseline?.has(a.id) ? '' : 'fresh'}`}>
                  <span className="bold">@{a.profiles?.username}</span>
                  <span className="sub-title">{titles.get(a.post_id)}</span>
                  <span className={a.correct ? 'sub-ok' : 'sub-no'}>{a.correct ? '✓ 정답' : '✗ 오답'}</span>
                  <span className="muted small">{clock(a.created_at)}</span>
                </div>
              ))}
            </div>
          </section>
          {problems.map((p) => (
            <Post key={p.id} post={p} me={me} liked={myLikes.has(p.id)} solved={mySolved.has(p.id)} onChange={refresh} contestPhase={phase} />
          ))}
        </>
      )}
    </div>
  )
}
