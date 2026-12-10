import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { runTests } from './runner.js'
import useDraft from './useDraft.js'

const LANGS = [['javascript', 'JavaScript'], ['python', 'Python'], ['cpp', 'C++'], ['rust', 'Rust']]

const STARTER = 'function solve(input) {\n  // input is the raw test input string\n  return input\n}\n'

export default function TestRunner({ post, onChange }) {
  const [code, setCode] = useDraft(`psgram:solve:${post.id}`, STARTER)
  const [inputs, setInputs] = useState(null)
  const [runs, setRuns] = useState(null) // local outputs
  const [verdict, setVerdict] = useState(null) // server result
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    supabase.rpc('get_test_inputs', { p_post_id: post.id }).then(({ data, error }) => {
      if (error) setErr(error.message); else setInputs(data || [])
    })
  }, [post.id])

  async function submit() {
    if (!inputs?.length) return
    setBusy(true); setErr(''); setVerdict(null)
    const outs = await runTests(code, inputs)
    setRuns(outs)
    const { data, error } = await supabase.rpc('submit_tests', {
      p_post_id: post.id, p_outputs: outs.map((o) => o.out), p_code: code,
    })
    setBusy(false)
    if (error) { setErr(error.message); return }
    setVerdict(data); onChange()
  }

  return (
    <div className="tests">
      <div className="lang-row">
        <select value="javascript" onChange={(e) => {
          if (e.target.value !== 'javascript') alert(`${e.target.selectedOptions[0].text} is not supported yet. Only JavaScript runs for now.`)
        }}>
          {LANGS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </div>
      <div className="muted small">Write <code>solve(input)</code> in JavaScript. It runs in your browser on {inputs?.length ?? '…'} hidden test cases.</div>
      <textarea className="mono" rows={7} spellCheck={false} value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return
          e.preventDefault()
          const el = e.target, a = el.selectionStart
          setCode(code.slice(0, a) + '  ' + code.slice(el.selectionEnd))
          requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
        }} />
      <button type="button" className="btn primary wide" onClick={submit} disabled={busy || !inputs?.length}>
        {busy ? 'Running tests…' : '▶ Run tests & submit'}
      </button>
      {err && <p className="error">{err}</p>}
      {verdict && (
        <div className="test-results">
          <div className={verdict.correct ? 'ok' : 'no'}>
            {verdict.correct ? '🎉 All tests passed!' : `❌ ${verdict.passed}/${verdict.total} tests passed`}
          </div>
          <div className="test-dots">
            {verdict.results.map((ok, i) => (
              <span key={i} className={`test-dot ${ok ? 'pass' : 'fail'}`} title={runs?.[i]?.error || ''}>
                #{i + 1} {ok ? '✓' : runs?.[i]?.error ? '⚠' : '✗'}
              </span>
            ))}
          </div>
          {runs?.find((r) => r.error) && <p className="error small">{runs.find((r) => r.error).error}</p>}
        </div>
      )}
    </div>
  )
}
