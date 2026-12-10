// Runs untrusted JS in a throwaway Web Worker so a bad loop can't freeze the page.
// The solver defines solve(input); its return value (or console.log output) is the answer.
const WORKER_SRC = `
onmessage = (e) => {
  const { code, inputs } = e.data
  const outputs = []
  for (const input of inputs) {
    const logs = []
    const console = { log: (...a) => logs.push(a.map(String).join(' ')) }
    try {
      const solve = new Function('console', code + '\\n;return typeof solve === "function" ? solve : null')(console)
      if (!solve) throw new Error('Define a function named solve(input)')
      const ret = solve(input)
      outputs.push({ out: ret === undefined ? logs.join('\\n') : (typeof ret === 'object' ? JSON.stringify(ret) : String(ret)) })
    } catch (err) {
      outputs.push({ out: '', error: String(err && err.message || err) })
    }
  }
  postMessage(outputs)
}`

export function runTests(code, inputs, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }))
    const worker = new Worker(url)
    const done = (result) => { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(url); resolve(result) }
    const timer = setTimeout(() => done(inputs.map(() => ({ out: '', error: `Time limit exceeded (${timeoutMs / 1000}s)` }))), timeoutMs)
    worker.onmessage = (e) => done(e.data)
    worker.onerror = (e) => { e.preventDefault(); done(inputs.map(() => ({ out: '', error: e.message }))) }
    worker.postMessage({ code, inputs })
  })
}
