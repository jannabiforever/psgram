// Author-side list of hidden test cases: input given to solve(), expected output.
export default function TestCasesEditor({ tests, onChange }) {
  const update = (i, field, value) => onChange(tests.map((t, j) => (j === i ? { ...t, [field]: value } : t)))
  return (
    <div className="tests-editor">
      <div className="muted small">Hidden test cases · solvers write <code>solve(input)</code> in JavaScript</div>
      {tests.map((t, i) => (
        <div key={i} className="test-row">
          <textarea className="mono" rows={2} placeholder={`Input #${i + 1}`} value={t.input} onChange={(e) => update(i, 'input', e.target.value)} />
          <textarea className="mono" rows={2} placeholder="Expected output" value={t.expected} onChange={(e) => update(i, 'expected', e.target.value)} />
          {tests.length > 1 && <button type="button" className="btn ghost small" onClick={() => onChange(tests.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      <button type="button" className="btn ghost small" onClick={() => onChange([...tests, { input: '', expected: '' }])}>+ Add test case</button>
    </div>
  )
}
