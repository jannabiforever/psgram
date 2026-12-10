export const PHASES = {
  live: { label: 'Live', order: 0 },
  draft: { label: 'Not started', order: 1 },
  ended: { label: 'Ended', order: 2 },
}

export function contestPhase(contest, nowMs) {
  if (!contest.starts_at) return 'draft'
  return nowMs < Date.parse(contest.ends_at) ? 'live' : 'ended'
}

export function scoreboard(attempts) {
  const rows = new Map()
  const solvedKeys = new Set()
  const chronological = [...attempts].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
  for (const a of chronological) {
    if (!rows.has(a.user_id)) {
      rows.set(a.user_id, { user_id: a.user_id, username: a.profiles?.username, solved: 0, wrong: 0, lastSolvedAt: null })
    }
    const row = rows.get(a.user_id)
    const key = `${a.user_id}:${a.post_id}`
    if (!a.correct) row.wrong++
    else if (!solvedKeys.has(key)) {
      solvedKeys.add(key)
      row.solved++
      row.lastSolvedAt = a.created_at
    }
  }
  const solvedAt = (r) => (r.lastSolvedAt ? Date.parse(r.lastSolvedAt) : Infinity)
  return [...rows.values()].sort((a, b) => b.solved - a.solved || solvedAt(a) - solvedAt(b))
}

export function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}
