// Checks whether every GitHub check run (GitHub Actions) on a solver's fork succeeded,
// and records the attempt server-side so it counts like any other solve.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const parseRepo = (url: string) => {
  const m = String(url || '').trim().match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/)
  return m ? `${m[1]}/${m[2]}` : null
}

async function gh(path: string) {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'psgram-check-actions' }
  const token = Deno.env.get('GITHUB_TOKEN')
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`https://api.github.com${path}`, { headers })
  if (res.status === 403 || res.status === 429) throw new Error('GitHub rate limit hit. Try again in a few minutes.')
  if (res.status === 404 || res.status === 422) throw new Error('Repository or commit not found (is the repo public?).')
  if (!res.ok) throw new Error(`GitHub error ${res.status}`)
  return res.json()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer /, '')
    const { data: { user } } = await admin.auth.getUser(jwt)
    if (!user) return json({ error: 'login required' }, 401)

    const { post_id, repo_url, sha } = await req.json()
    const { data: link } = await admin.from('post_repos').select('skeleton_url').eq('post_id', post_id).maybeSingle()
    if (!link) return json({ error: 'post not found' }, 404)
    const skeleton = parseRepo(link.skeleton_url)!
    const repo = parseRepo(repo_url)
    if (!repo) return json({ error: 'Paste your fork URL like https://github.com/you/repo' }, 400)
    if (repo.toLowerCase() === skeleton.toLowerCase()) return json({ error: 'Submit your own fork, not the skeleton repo.' }, 400)
    const ref = String(sha || '').trim()
    if (ref && !/^[0-9a-f]{7,40}$/i.test(ref)) return json({ error: 'Commit SHA should be 7-40 hex characters.' }, 400)

    const info = await gh(`/repos/${repo}`)
    const parent = (info.parent?.full_name || info.template_repository?.full_name || '').toLowerCase()
    if (parent !== skeleton.toLowerCase()) return json({ error: `That repo is not a fork of ${skeleton}.` }, 400)

    const runs = await gh(`/repos/${repo}/commits/${ref || info.default_branch}/check-runs?per_page=100`)
    const list = (runs.check_runs || []) as any[]
    const headSha = list[0]?.head_sha || ref
    const checks = list.map((r) => ({ name: r.name, status: r.status, conclusion: r.conclusion, url: r.html_url }))
    if (!list.length) return json({ status: 'pending', sha: headSha, checks, note: 'No GitHub Actions runs on this commit yet.' })
    if (list.some((r) => r.status !== 'completed')) return json({ status: 'pending', sha: headSha, checks })
    const passed = list.every((r) => ['success', 'skipped', 'neutral'].includes(r.conclusion))

    const { error } = await admin.rpc('record_actions_attempt', {
      p_user: user.id, p_post_id: post_id, p_ref: `${repo}@${headSha}`, p_correct: passed,
    })
    if (error) return json({ error: error.message }, 400)
    return json({ status: passed ? 'passed' : 'failed', sha: headSha, checks })
  } catch (e) {
    return json({ error: (e as Error).message }, 400)
  }
})
