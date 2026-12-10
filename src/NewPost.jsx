import { useState } from 'react'
import { supabase } from './supabase'
import RichText from './RichText.jsx'
import CodeEditor from './CodeEditor.jsx'
import useDraft from './useDraft.js'
import TestCasesEditor from './TestCasesEditor.jsx'

const EMPTY_TESTS = [{ input: '', expected: '' }]
const EMPTY = { title: '', body: '', answer: '' }

const BODY_PLACEHOLDER = 'What does this print?\n```python\nprint(sum(range(5)))\n```'

export default function NewPost({ profile, onPosted, contestId = null }) {
  const [draft, setDraft, clearDraft, savedAt] = useDraft(`psgram:draft:${contestId ?? 'feed'}`, EMPTY)
  const { title, body, answer } = draft
  const set = (field) => (value) => setDraft((d) => ({ ...d, [field]: value }))
  const dirty = Boolean(title || body || answer)
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [mode, setMode] = useDraft(`psgram:mode:${contestId ?? 'feed'}`, 'tests') // 'output' | 'tests'
  const [tests, setTests, clearTests] = useDraft(`psgram:tests:${contestId ?? 'feed'}`, EMPTY_TESTS)
  const useTests = mode === 'tests'

  async function submit(e) {
    e.preventDefault()
    const cases = tests.filter((t) => t.expected.trim())
    if (!title.trim() || (useTests ? !cases.length : !answer.trim())) {
      setErr(useTests ? 'A title and at least one test case are required.' : 'A title and the expected output are required.'); return
    }
    setBusy(true); setErr('')
    try {
      let image_path = null
      if (file) {
        const ext = file.name.split('.').pop()
        image_path = `${profile.id}/${crypto.randomUUID()}.${ext}`
        const { error } = await supabase.storage.from('post-images').upload(image_path, file)
        if (error) throw error
      }
      const { data: post, error } = await supabase.from('posts')
        .insert({ title: title.trim(), body, image_path, kind: useTests ? 'tests' : 'code', contest_id: contestId }).select().single()
      if (error) throw error
      const { error: aErr } = useTests
        ? await supabase.from('post_tests').insert(cases.map((t, idx) => ({ post_id: post.id, idx, input: t.input, expected: t.expected.trim() })))
        : await supabase.from('post_answers').insert({ post_id: post.id, answer: answer.trim() })
      if (aErr) throw aErr
      clearTests()
      clearDraft()
      onPosted()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <form className="card new-post" onSubmit={submit}>
      <h2>{contestId ? 'Add a contest puzzle' : 'New code puzzle'}</h2>
      <input placeholder="Title (e.g. Mutable default argument)" value={title} onChange={(e) => set('title')(e.target.value)} maxLength={120} />
      <CodeEditor value={body} onChange={set('body')} placeholder={BODY_PLACEHOLDER} />
      {body && <div className="preview"><span className="muted small">Preview</span><RichText text={body} /></div>}
      <label className="file">
        📷 Screenshot {file ? `· ${file.name}` : '(optional)'}
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} hidden />
      </label>
      {file && <img className="thumb" src={URL.createObjectURL(file)} alt="" />}
      <div className="mode-toggle">
        <button type="button" className={`chip ${!useTests ? 'on' : ''}`} onClick={() => setMode('output')}>Guess the output</button>
        <button type="button" className={`chip ${useTests ? 'on' : ''}`} onClick={() => setMode('tests')}>Test cases (JS)</button>
      </div>
      {useTests
        ? <TestCasesEditor tests={tests} onChange={setTests} />
        : <input className="mono" placeholder="Expected output (hidden; whitespace and case ignored)" value={answer} onChange={(e) => set('answer')(e.target.value)} />}
      {err && <p className="error">{err}</p>}
      {dirty && (
        <div className="draft-row">
          <span className="muted small">{savedAt ? 'Draft saved on this device' : 'Saving draft…'}</span>
          <button type="button" className="btn ghost small" onClick={clearDraft}>Discard draft</button>
        </div>
      )}
      <button className="btn primary wide" disabled={busy}>{busy ? 'Posting…' : 'Post puzzle'}</button>
    </form>
  )
}
