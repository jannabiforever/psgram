import { useEffect, useRef, useState } from 'react'
import { highlight } from './highlight.js'

// Monospace editor with a line-number gutter, Tab/Shift+Tab indent and auto-indent on Enter.
export default function CodeArea({ value, onChange, rows = 10, lang = 'javascript' }) {
  const ta = useRef(null)
  const gutter = useRef(null)
  const hl = useRef(null)
  const [html, setHtml] = useState(null)

  useEffect(() => {
    let live = true
    highlight(value + '\n', lang).then((h) => { if (live) setHtml(h) }).catch(() => {})
    return () => { live = false }
  }, [value, lang])
  const lines = value.split('\n').length

  function edit(text, a, b, caret) {
    onChange(value.slice(0, a) + text + value.slice(b))
    requestAnimationFrame(() => ta.current.setSelectionRange(caret, caret))
  }

  function onKeyDown(e) {
    const el = e.target, a = el.selectionStart, b = el.selectionEnd
    const lineStart = value.lastIndexOf('\n', a - 1) + 1
    if (e.key === 'Tab') {
      e.preventDefault()
      if (e.shiftKey) {
        const n = value.slice(lineStart, lineStart + 2) === '  ' ? 2 : value[lineStart] === ' ' ? 1 : 0
        if (n) edit('', lineStart, lineStart + n, Math.max(lineStart, a - n))
      } else edit('  ', a, b, a + 2)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const indent = value.slice(lineStart, a).match(/^\s*/)[0] + (/[{([]\s*$/.test(value.slice(lineStart, a)) ? '  ' : '')
      edit('\n' + indent, a, b, a + 1 + indent.length)
    }
  }

  return (
    <div className="code-area">
      <pre ref={gutter} className="gutter" aria-hidden>{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
      <div className={`code-input${html ? ' hl-on' : ''}`}>
        {html && <div ref={hl} className="code-hl" aria-hidden dangerouslySetInnerHTML={{ __html: html }} />}
        <textarea ref={ta} className="mono" rows={rows} spellCheck={false} wrap="off" value={value}
          onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown}
          onScroll={(e) => {
            gutter.current.scrollTop = e.target.scrollTop
            if (hl.current) { hl.current.scrollTop = e.target.scrollTop; hl.current.scrollLeft = e.target.scrollLeft }
          }} />
      </div>
    </div>
  )
}
