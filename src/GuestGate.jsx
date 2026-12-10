import { supabase } from './supabase'

// Guests (anonymous sign-in) can browse, solve and compete, but posting needs a real account.
export function toSignup() {
  localStorage.setItem('psgram:auth-mode', 'signup')
  supabase.auth.signOut()
}

export function GuestGate({ what }) {
  return (
    <div className="card pad guest-gate">
      <h3>Create an account to {what}</h3>
      <p className="muted">Guests can browse, solve puzzles and join contests. Posting needs an email account so authors stay accountable.</p>
      <button className="btn primary" onClick={toSignup}>Create account</button>
    </div>
  )
}
