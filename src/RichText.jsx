const TOKEN = /```([^\n`]*)\n([\s\S]*?)```|`([^`\n]+)`/g

export default function RichText({ text, className }) {
  const src = text || ''
  const parts = []
  let last = 0, m, i = 0
  TOKEN.lastIndex = 0
  while ((m = TOKEN.exec(src))) {
    if (m.index > last) parts.push(<span key={i++}>{src.slice(last, m.index)}</span>)
    const [, lang, block, inline] = m
    if (block != null) {
      parts.push(
        <pre key={i++} className="code">
          {lang.trim() && <span className="code-lang">{lang.trim()}</span>}
          <code>{block.replace(/\n$/, '')}</code>
        </pre>
      )
    } else parts.push(<code key={i++}>{inline}</code>)
    last = TOKEN.lastIndex
  }
  if (last < src.length) parts.push(<span key={i++}>{src.slice(last)}</span>)
  return <div className={className} style={{ whiteSpace: 'pre-wrap' }}>{parts}</div>
}
