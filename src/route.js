export function parseRoute(hash) {
  const path = hash.replace(/^#/, '') || '/'
  if (path === '/new') return { name: 'new' }
  if (path === '/contests') return { name: 'contests' }
  const m = path.match(/^\/contest\/(\d+)$/)
  if (m) return { name: 'contest', id: Number(m[1]) }
  const u = path.match(/^\/u\/([0-9a-f-]{36})$/)
  if (u) return { name: 'profile', id: u[1] }
  return { name: 'feed' }
}

export function go(path) {
  location.hash = path
}
