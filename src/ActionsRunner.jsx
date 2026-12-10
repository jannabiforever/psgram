import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import useDraft from './useDraft.js'

const ICON = { passed: '🎉', failed: '❌', pending: '⏳' }

export default function ActionsRunner({ post, onChange, mine = false }) {
  const [skeleton, setSkeleton] = useState(null)
  const [form, setForm] = useDraft(`psgram:actions:${post.id}`, { repo: '', sha: '' })
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    // The feed can render a brand-new post before its repo row lands, so retry briefly.
    let stop = false
    const load = (tries) => supabase.from('post_repos').select('skeleton_url').eq('post_id', post.id).maybeSingle()
      .then(({ data }) => {
        if (stop) return
        if (data?.skeleton_url) setSkeleton(data.skeleton_url)
        else if (tries > 0) setTimeout(() => load(tries - 1), 1000)
      })
    load(5)
    return () => { stop = true }
  }, [post.id])

  async function check() {
    if (!form.repo.trim()) { setErr('Paste the URL of your fork first.'); return }
    setBusy(true); setErr('')
    const { data, error } = await supabase.functions.invoke('check-actions', {
      body: { post_id: post.id, repo_url: form.repo.trim(), sha: form.sha.trim() },
    })
    setBusy(false)
    if (error) {
      let msg = error.message
      try { msg = (await error.context.json()).error || msg } catch { /* keep generic */ }
      setErr(msg); return
    }
    setRes(data)
    if (data.status !== 'pending') onChange()
  }

  return (
    <div className="tests actions-box">
      <div className="muted small">
        ⚙️ GitHub Actions challenge: fork the skeleton, make its workflows pass, then submit your fork. (Forks need Actions enabled once in their Actions tab.)
        Every check run on the commit must succeed.
      </div>
      {skeleton && (
        <div className="draft-row">
          <a className="btn small" href={skeleton} target="_blank" rel="noreferrer">📦 Skeleton repo</a>
          <a className="btn primary small" href={`${skeleton.replace(/\/$/, '')}/fork`} target="_blank" rel="noreferrer">🍴 Fork on GitHub</a>
          <a className="btn small" href={`${skeleton.replace(/\/$/, '')}/generate`} target="_blank" rel="noreferrer">📋 Use as template</a>
        </div>
      )}
      {!mine && <>
        <input className="mono" placeholder="https://github.com/you/your-fork" value={form.repo}
          onChange={(e) => setForm((f) => ({ ...f, repo: e.target.value }))} />
        <input className="mono" placeholder="Commit SHA (optional, defaults to latest on the default branch)" value={form.sha}
          onChange={(e) => setForm((f) => ({ ...f, sha: e.target.value }))} />
        <button type="button" className="btn primary wide" onClick={check} disabled={busy}>
          {busy ? 'Asking GitHub…' : res?.status === 'pending' ? '🔄 Re-check' : '✅ Check my Actions & submit'}
        </button>
      </>}
      {err && <p className="error">{err}</p>}
      {res && (
        <div className="test-results">
          <div className={res.status === 'passed' ? 'ok' : 'no'}>
            {ICON[res.status]} {res.status === 'passed' ? 'All checks passed!' : res.status === 'failed' ? 'Some checks failed.' : (res.note || 'Checks still running. Re-check in a moment.')}
            {res.sha && <> <code>{res.sha.slice(0, 7)}</code></>}
          </div>
          <div className="test-dots">
            {res.checks?.map((c, i) => (
              <a key={i} href={c.url} target="_blank" rel="noreferrer"
                className={`test-dot ${c.conclusion === 'success' || c.conclusion === 'skipped' || c.conclusion === 'neutral' ? 'pass' : c.status === 'completed' ? 'fail' : ''}`}>
                {c.status !== 'completed' ? '⏳' : c.conclusion === 'success' ? '✓' : c.conclusion === 'skipped' ? '↷' : '✗'} {c.name}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
