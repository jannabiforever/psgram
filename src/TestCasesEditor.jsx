import { useState } from 'react'

// Bulk format: cases separated by a line "===", input and expected output split by a line "---".
// A JSON array of {input, expected} also works.
export function parseSuite(text) {
  const t = text.trim()
  if (!t) return []
  if (t.startsWith('[')) {
    return JSON.parse(t).map((c) => ({ input: String(c.input ?? ''), expected: String(c.expected ?? c.output ?? '') }))
  }
  return t.split(/^\s*===\s*$/m).map((block) => {
    const [input, ...rest] = block.split(/^\s*---\s*$/m)
    return { input: input.replace(/^\n+|\n+$/g, ''), expected: rest.join('\n').replace(/^\n+|\n+$/g, '') }
  }).filter((c) => c.expected)
}

const SAMPLE = '1 2\n---\n3\n===\n10 20\n---\n30'

export default function TestCasesEditor({ tests, onChange }) {
  const [bulk, setBulk] = useState(null) // null = closed, string = textarea contents
  const [err, setErr] = useState('')
  const update = (i, field, value) => onChange(tests.map((t, j) => (j === i ? { ...t, [field]: value } : t)))
  const filled = tests.filter((t) => t.input || t.expected)

  function importText(text, replace) {
    try {
      const cases = parseSuite(text)
      if (!cases.length) throw new Error('No test cases found')
      onChange(replace || !filled.length ? cases : [...filled, ...cases])
      setBulk(null); setErr('')
    } catch (e) { setErr(e.message) }
  }

  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) importText(await file.text(), false)
  }

  return (
    <div className="tests-editor">
      <div className="tests-head">
        <span className="muted small">Test suite · {filled.length}/10+ cases · #1–3 are shown as public examples, the rest stay hidden</span>
        <button type="button" className="btn ghost small" onClick={() => setBulk(bulk == null ? '' : null)}>{bulk == null ? 'Paste suite' : 'Cancel'}</button>
        <label className="btn ghost small">Upload file<input type="file" accept=".txt,.json,.in" hidden onChange={onFile} /></label>
      </div>
      {bulk != null && (
        <div className="bulk">
          <textarea className="mono" rows={6} placeholder={SAMPLE} value={bulk} onChange={(e) => setBulk(e.target.value)} />
          <div className="muted small">Separate input and output with <code>---</code>, cases with <code>===</code>. A JSON array of {'{input, expected}'} works too.</div>
          <div className="row">
            <button type="button" className="btn small" onClick={() => importText(bulk, false)}>Append</button>
            <button type="button" className="btn primary small" onClick={() => importText(bulk, true)}>Replace all</button>
          </div>
        </div>
      )}
      {err && <p className="error small">{err}</p>}
      {tests.map((t, i) => (
        <div key={i} className="test-row">
          <span className="test-num" title={i < 3 ? 'Public example' : 'Hidden'}>#{i + 1}{i < 3 ? ' 👁' : ''}</span>
          <textarea className="mono" rows={2} placeholder="Input" value={t.input} onChange={(e) => update(i, 'input', e.target.value)} />
          <textarea className="mono" rows={2} placeholder="Expected output" value={t.expected} onChange={(e) => update(i, 'expected', e.target.value)} />
          {tests.length > 1 && <button type="button" className="btn ghost small" onClick={() => onChange(tests.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      <button type="button" className="btn ghost small" onClick={() => onChange([...tests, { input: '', expected: '' }])}>+ Add test case</button>
    </div>
  )
}
