import { useEffect, useState } from 'react'
import { highlight } from './highlight.js'

// Fenced code block with Shiki highlighting; plain text until the highlighter loads.
export default function CodeBlock({ code, lang }) {
  const [html, setHtml] = useState(null)
  useEffect(() => {
    let live = true
    highlight(code, lang).then((h) => { if (live) setHtml(h) }).catch(() => {})
    return () => { live = false }
  }, [code, lang])
  const label = (lang || '').trim()
  return (
    <div className="code-block">
      {label && <span className="code-lang">{label}</span>}
      {html
        ? <div className="code-shiki" dangerouslySetInnerHTML={{ __html: html }} />
        : <pre className="code"><code>{code}</code></pre>}
    </div>
  )
}
