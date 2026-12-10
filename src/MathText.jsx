import katex from 'katex'

// Renders text with $inline$ and $$display$$ LaTeX.
export default function MathText({ text, className }) {
  const parts = []
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g
  let last = 0, m, i = 0
  while ((m = re.exec(text || ''))) {
    if (m.index > last) parts.push(<span key={i++}>{text.slice(last, m.index)}</span>)
    const tex = m[1] ?? m[2]
    const html = katex.renderToString(tex, { displayMode: !!m[1], throwOnError: false })
    parts.push(<span key={i++} dangerouslySetInnerHTML={{ __html: html }} />)
    last = re.lastIndex
  }
  if (last < (text || '').length) parts.push(<span key={i++}>{text.slice(last)}</span>)
  return <div className={className} style={{ whiteSpace: 'pre-wrap' }}>{parts}</div>
}
