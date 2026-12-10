import { useRef } from 'react'

const LANGS = ['python', 'javascript', 'c++', 'go', 'rust']

export default function CodeEditor({ value, onChange, rows = 8, placeholder, toolbar = true }) {
  const ref = useRef(null)

  function replaceSelection(build) {
    const el = ref.current
    const { selectionStart: a, selectionEnd: b } = el
    const { text, caret } = build(value.slice(a, b))
    onChange(value.slice(0, a) + text + value.slice(b))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + caret, a + caret) })
  }

  function onKeyDown(e) {
    if (e.key !== 'Tab' || e.shiftKey) return
    e.preventDefault()
    replaceSelection(() => ({ text: '  ', caret: 2 }))
  }

  const fence = (lang) => replaceSelection((selected) => {
    const open = '```' + lang + '\n'
    return { text: open + selected + '\n```\n', caret: open.length + selected.length }
  })

  return (
    <div className="editor">
      {toolbar && (
        <div className="editor-bar">
          <span className="muted small">Insert code block</span>
          {LANGS.map((l) => <button type="button" key={l} className="chip" onClick={() => fence(l)}>{l}</button>)}
        </div>
      )}
      <textarea ref={ref} rows={rows} className="mono" spellCheck={false} placeholder={placeholder}
        value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />
    </div>
  )
}
