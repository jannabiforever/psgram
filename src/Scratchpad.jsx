import CodeEditor from './CodeEditor.jsx'
import useDraft from './useDraft.js'

export default function Scratchpad({ postId }) {
  const [text, setText, , savedAt] = useDraft(`psgram:scratch:${postId}`, '')
  return (
    <div className="scratch">
      <CodeEditor value={text} onChange={setText} rows={6} toolbar={false}
        placeholder="Trace the code here. Only you can see this." />
      <div className="muted small">{savedAt && text ? 'Saved on this device' : 'Autosaves on this device as you type'}</div>
    </div>
  )
}
