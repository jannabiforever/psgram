import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { runTests } from './runner.js'
import useDraft from './useDraft.js'
import CodeArea from './CodeArea.jsx'

const LANGS = [['javascript', 'JavaScript'], ['python', 'Python'], ['cpp', 'C++'], ['rust', 'Rust']]

const STARTER = 'function solve(input) {\n  // input is the raw test input string\n  return input\n}\n'

const norm = (t) => String(t ?? '').replace(/\s+/g, '').toLowerCase()

export default function TestRunner({ post, onChange, mine = false }) {
  const [code, setCode, resetCode] = useDraft(`psgram:solve:${post.id}`, STARTER)
  const [inputs, setInputs] = useState(null)
  const [examples, setExamples] = useState([])
  const [runs, setRuns] = useState(null) // local outputs
  const [verdict, setVerdict] = useState(null) // server result
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    supabase.rpc('get_test_inputs', { p_post_id: post.id }).then(({ data, error }) => {
      if (error) setErr(error.message); else setInputs(data || [])
    })
    supabase.rpc('get_test_examples', { p_post_id: post.id }).then(({ data }) => setExamples(data || []))
  }, [post.id])

  async function submit() {
    if (!inputs?.length) return
    setBusy(true); setErr(''); setVerdict(null)
    const outs = await runTests(code, inputs)
    setRuns(outs)
    if (mine) {
      // Authors can read their own expected outputs, so grade locally and record nothing.
      const { data: cases, error: tErr } = await supabase.from('post_tests').select('idx, expected').eq('post_id', post.id).order('idx')
      setBusy(false)
      if (tErr) { setErr(tErr.message); return }
      const results = cases.map((c, i) => norm(c.expected) === norm(outs[i]?.out))
      const passed = results.filter(Boolean).length
      setVerdict({ results, passed, total: results.length, correct: passed === results.length, preview: true })
      return
    }
    const { data, error } = await supabase.rpc('submit_tests', {
      p_post_id: post.id, p_outputs: outs.map((o) => o.out), p_code: code,
    })
    setBusy(false)
    if (error) { setErr(error.message); return }
    setVerdict(data); onChange()
  }

  return (
    <div className="tests">
      {examples.length > 0 && (
        <div className="examples">
          {examples.map((ex, i) => (
            <div key={i} className="example">
              <div><span className="muted small">Example {i + 1} · input</span><pre>{ex.input || ' '}</pre></div>
              <div><span className="muted small">output</span><pre>{ex.expected}</pre></div>
            </div>
          ))}
        </div>
      )}
      <div className="lang-row">
        <select value="javascript" onChange={(e) => {
          if (e.target.value !== 'javascript') alert(`${e.target.selectedOptions[0].text} is not supported yet. Only JavaScript runs for now.`)
        }}>
          {LANGS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </div>
      <div className="muted small">Write <code>solve(input)</code> in JavaScript. It runs in your browser on {inputs?.length ?? '…'} test cases (3 examples above + hidden ones).</div>
      <CodeArea value={code} onChange={setCode} />
      <div className="draft-row"><span className="muted small">Autosaved on this device</span><button type="button" className="btn ghost small" onClick={resetCode}>Reset</button></div>
      <button type="button" className="btn primary wide" onClick={submit} disabled={busy || !inputs?.length}>
        {busy ? 'Running tests…' : mine ? '▶ Try your own tests (not recorded)' : '▶ Run tests & submit'}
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
