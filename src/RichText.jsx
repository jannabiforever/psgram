import katex from 'katex'

const TOKEN = /```[^\n`]*\n([\s\S]*?)```|`([^`\n]+)`|\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g

function math(tex, displayMode, key) {
  const html = katex.renderToString(tex, { displayMode, throwOnError: false })
  return <span key={key} dangerouslySetInnerHTML={{ __html: html }} />
}

export default function RichText({ text, className }) {
  const src = text || ''
  const parts = []
  let last = 0, m, i = 0
  TOKEN.lastIndex = 0
  while ((m = TOKEN.exec(src))) {
    if (m.index > last) parts.push(<span key={i++}>{src.slice(last, m.index)}</span>)
    const [, block, inline, display, tex] = m
    if (block != null) parts.push(<pre key={i++} className="code"><code>{block.replace(/\n$/, '')}</code></pre>)
    else if (inline != null) parts.push(<code key={i++}>{inline}</code>)
    else parts.push(math(display ?? tex, display != null, i++))
    last = TOKEN.lastIndex
  }
  if (last < src.length) parts.push(<span key={i++}>{src.slice(last)}</span>)
  return <div className={className} style={{ whiteSpace: 'pre-wrap' }}>{parts}</div>
}
