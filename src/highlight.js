import { createHighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'

export const THEME = 'github-dark'
const ALIAS = { js: 'javascript', javascript: 'javascript', jsx: 'javascript', ts: 'typescript', typescript: 'typescript',
  py: 'python', python: 'python', 'c++': 'cpp', cpp: 'cpp', cc: 'cpp', c: 'c', go: 'go', golang: 'go',
  rs: 'rust', rust: 'rust', java: 'java', kotlin: 'kotlin', kt: 'kotlin' }

let ready = null
function load() {
  ready ??= createHighlighterCore({
    themes: [import('@shikijs/themes/github-dark')],
    langs: [
      import('@shikijs/langs/javascript'), import('@shikijs/langs/typescript'), import('@shikijs/langs/python'),
      import('@shikijs/langs/cpp'), import('@shikijs/langs/c'), import('@shikijs/langs/go'),
      import('@shikijs/langs/rust'), import('@shikijs/langs/java'), import('@shikijs/langs/kotlin'),
    ],
    engine: createJavaScriptRegexEngine(),
  })
  return ready
}

export const normLang = (lang) => ALIAS[(lang || '').trim().toLowerCase()] || null

// Resolves to Shiki HTML (<pre class="shiki">…), or null when the language is unknown.
export async function highlight(code, lang) {
  const l = normLang(lang)
  if (!l) return null
  const h = await load()
  return h.codeToHtml(code, { lang: l, theme: THEME })
}
