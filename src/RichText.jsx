import CodeBlock from './CodeBlock.jsx'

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
      parts.push(<CodeBlock key={i++} code={block.replace(/\n$/, '')} lang={lang} />)
    } else parts.push(<code key={i++}>{inline}</code>)
    last = TOKEN.lastIndex
  }
  if (last < src.length) parts.push(<span key={i++}>{src.slice(last)}</span>)
  return <div className={className} style={{ whiteSpace: 'pre-wrap' }}>{parts}</div>
}
